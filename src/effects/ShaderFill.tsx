import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import type { MotionRef } from '../core/steps.ts'
import { usePreview } from '../core/preview.ts'
import { trackAsset } from '../core/assets.ts'
import { MAIN, PRELUDE, FULLSCREEN_VS, attachSurface, compile, cssColor, loc, themeUniforms } from './gl.ts'
import type { Painter, PaintInfo } from './gl.ts'

// A canvas that fills its parent with a fragment shader. The shortest use is one function:
//
//   <ShaderFill shader={`vec4 shade(vec2 uv, vec2 px) { return vec4(mix(uBg, uAccent, uv.x), 1.0); }`} />
//
// uv runs 0..1 (origin bottom left), px is the pixel. Available: uTime (s), uRes (px), uSeed, the theme colours
// uBg uSurface uFg uMuted uAccent uAccent2 (vec3), and hash12 hash22 noise fbm rot mixLin (see PRELUDE in gl.ts).
// Your own uniforms come from the `uniforms` prop and are declared for you.

export type UniformValue = number | boolean | number[] | string | MotionRef<number> | MotionRef<number[]>
export type Uniforms = Record<string, UniformValue>

export interface ShaderFillProps {
  /** GLSL ES 3.00 source that defines `vec4 shade(vec2 uv, vec2 px)`: straight (not premultiplied) RGBA. */
  shader: string
  /** Extra uniforms by name (start with `u`). Numbers, number arrays (2 to 4), CSS colours as strings, or step values from useStepValue. */
  uniforms?: Uniforms
  /** Seed for the noise in the shader. Default 1. */
  seed?: number
  /** Share of real resolution to draw at, 0.25 to 1. Default 1. */
  scale?: number
  className?: string
  style?: CSSProperties
  /** Shown to assistive technology; the default is decorative. */
  label?: string
}

type Kind = 'float' | 'vec2' | 'vec3' | 'vec4' | 'color'

function kindOf(name: string, v: UniformValue): Kind {
  const x = typeof v === 'object' && !Array.isArray(v) ? (v as MotionRef<number | number[]>).current : v
  if (typeof x === 'number' || typeof x === 'boolean') return 'float'
  if (typeof x === 'string') return 'color'
  if (Array.isArray(x) && x.length >= 2 && x.length <= 4) return (['vec2', 'vec3', 'vec4'] as const)[x.length - 2]!
  throw new Error(`ShaderFill uniform "${name}": use a number, an array of 2 to 4 numbers, or a CSS colour string`)
}

export class FragmentPainter implements Painter {
  private prog: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private kinds: [string, Kind][]
  private colorCache = new Map<string, [number, number, number]>()
  private lineOffset: number
  private src: string
  private uniforms: Uniforms
  private el: HTMLElement
  private extra?: (gl: WebGL2RenderingContext, prog: WebGLProgram, info: PaintInfo) => void
  constructor(
    shader: string,
    uniforms: Uniforms,
    el: HTMLElement,
    extra?: (gl: WebGL2RenderingContext, prog: WebGLProgram, info: PaintInfo) => void,
    decls = '',
  ) {
    this.uniforms = uniforms
    this.el = el
    this.extra = extra
    this.kinds = Object.entries(uniforms).map(([n, v]) => {
      if (!/^u[A-Z_a-z]\w*$/.test(n)) throw new Error(`ShaderFill uniform "${n}": names start with "u", for example uAmount`)
      return [n, kindOf(n, v)]
    })
    const declared = this.kinds.map(([n, k]) => `uniform ${k === 'color' ? 'vec3' : k} ${n};`).join('\n')
    const head = `${PRELUDE}${declared}\n${decls}\n`
    this.lineOffset = head.split('\n').length - 1
    this.src = `${head}${shader}\n${MAIN}`
  }
  init(gl: WebGL2RenderingContext): void {
    this.prog = compile(gl, FULLSCREEN_VS, this.src, this.lineOffset)
    this.vao = gl.createVertexArray()
  }
  paint(gl: WebGL2RenderingContext, info: PaintInfo): void {
    if (!this.prog) return
    gl.useProgram(this.prog)
    themeUniforms(gl, this.prog, info)
    for (const [name, kind] of this.kinds) {
      const raw = this.uniforms[name]!
      const v = typeof raw === 'object' && !Array.isArray(raw) ? (raw as MotionRef<number | number[]>).current : raw
      const l = loc(gl, this.prog, name)
      if (kind === 'float') gl.uniform1f(l, Number(v))
      else if (kind === 'color') {
        let c = this.colorCache.get(v as string)
        if (!c) this.colorCache.set(v as string, (c = cssColor(v as string, this.el)))
        gl.uniform3f(l, c[0], c[1], c[2])
      } else {
        const a = v as number[]
        if (kind === 'vec2') gl.uniform2f(l, a[0]!, a[1]!)
        else if (kind === 'vec3') gl.uniform3f(l, a[0]!, a[1]!, a[2]!)
        else gl.uniform4f(l, a[0]!, a[1]!, a[2]!, a[3]!)
      }
    }
    this.extra?.(gl, this.prog, info)
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose(gl: WebGL2RenderingContext): void {
    if (this.prog) gl.deleteProgram(this.prog)
    if (this.vao) gl.deleteVertexArray(this.vao)
    this.prog = null
    this.vao = null
  }
}

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }

/** Shared by every surface component: a canvas that attaches a painter to the clock while mounted. */
export function useSurface(make: (canvas: HTMLCanvasElement) => Painter, deps: readonly unknown[], opts: { seed?: number; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let detach: (() => void) | null = null
    let done: () => void = () => {}
    trackAsset('webgl surface', new Promise<void>((r) => (done = r)))
    try {
      detach = attachSurface(canvas, make(canvas), opts)
    } finally {
      done()
    }
    return () => detach?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.seed, opts.scale, ...deps])
  return ref
}

export function ShaderFill(props: ShaderFillProps): ReactElement {
  const preview = usePreview()
  const { shader, uniforms = {}, seed, scale, className, style, label } = props
  if (typeof shader !== 'string' || !/vec4\s+shade\s*\(/.test(shader)) {
    throw new Error('<ShaderFill shader> must define `vec4 shade(vec2 uv, vec2 px)`')
  }
  const ref = useSurface((c) => new FragmentPainter(shader, uniforms, c), [shader, preview, Object.keys(uniforms).join()], { seed, scale })
  if (preview) return <div className={className} style={{ ...FILL, background: 'var(--color-surface)', ...style }} />
  return <canvas ref={ref} className={className} style={{ ...FILL, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}
