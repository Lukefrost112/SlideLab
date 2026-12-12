import type { CSSProperties, ReactElement } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { trackAsset } from '../core/assets.ts'
import { usePreview } from '../core/preview.ts'
import type { MotionRef } from '../core/steps.ts'
import { loc } from './gl.ts'
import type { Painter } from './gl.ts'
import { oneOf, useReached, useTween } from './motion.ts'
import { FragmentPainter, useSurface } from './ShaderFill.tsx'

// An image (or two) with a shader effect that follows the step. Images are loaded and decoded before the slide counts as ready.

const EFFECTS = ['reveal', 'ripple', 'displace', 'duotone', 'haze'] as const

export interface ImageFxProps {
  /** The image. Import it (`import photo from './assets/photo.jpg'`) or give a path that is served. */
  src: string
  /** The second image, for `ripple` and `displace`: the one that takes over. */
  to?: string
  /**
   * `reveal`: the image is uncovered by a noisy front.
   * `ripple`: rings spread from the centre; inside them is the second image.
   * `displace`: one image melts into the other along noise.
   * `duotone`: a two-colour print of the image (shadows and highlights from the theme).
   * `haze`: the picture shimmers as if seen over hot air; settles when finished.
   */
  effect?: (typeof EFFECTS)[number]
  /** Step id at which the effect goes from 0 to 1. Leave out to play when the slide appears. */
  at?: string
  until?: string
  duration?: number
  delay?: number
  /** `duotone` only: shadow and highlight colours. Default: the theme's background and accent 2. */
  colors?: [string, string]
  seed?: number
  className?: string
  style?: CSSProperties
  /** Describes the image for assistive technology. Leave out if it is decoration. */
  label?: string
}

const SHADERS: Record<(typeof EFFECTS)[number], string> = {
  reveal: `
vec4 shade(vec2 uv, vec2 px) {
  float p = uP;
  vec2 q = uv; q = (q - .5) / mix(1.12, 1., p) + .5;
  float front = uv.x * .8 + (1. - uv.y) * .2 + (fbm(uv * 4. + uSeed) - .5) * .35;
  float m = smoothstep(0., .08, p * 1.5 - front);
  vec4 c = texture(uTexA, cover(q, uSizeA));
  return vec4(c.rgb, c.a * m);
}`,
  ripple: `
vec4 shade(vec2 uv, vec2 px) {
  float p = uP;
  vec2 c = (uv - .5) * vec2(uRes.x / uRes.y, 1.);
  float d = length(c);
  float R = mix(-.05, 1.4, p);
  float ring = exp(-pow((d - R) * 9., 2.));
  vec2 dir = c / (d + .08);
  vec2 off = dir * sin(d * 46. - uTime * 3.) * .012 * ring * smoothstep(0., .05, p);
  vec3 a = texture(uTexA, cover(uv + off, uSizeA)).rgb;
  vec3 b = texture(uTexB, cover(uv + off, uSizeB)).rgb;
  float m = smoothstep(R + .02, R - .02, d);
  return vec4(mix(a, b, m) + ring * .06 * smoothstep(0., .05, p), 1.);
}`,
  displace: `
vec4 shade(vec2 uv, vec2 px) {
  float p = uP;
  float n = fbm(uv * 3. + uSeed);
  float bump = sin(3.14159 * p);
  vec2 o = (vec2(n, fbm(uv * 3. + 7.)) - .5) * .35 * bump;
  vec3 a = texture(uTexA, cover(uv + o * p, uSizeA)).rgb;
  vec3 b = texture(uTexB, cover(uv - o * (1. - p), uSizeB)).rgb;
  float m = smoothstep(n - .12, n + .12, p * 1.24 - .12);
  return vec4(mix(a, b, m), 1.);
}`,
  duotone: `
vec4 shade(vec2 uv, vec2 px) {
  vec3 c = texture(uTexA, cover(uv, uSizeA)).rgb;
  float l = dot(toLinear(c), vec3(.2126, .7152, .0722));
  l = smoothstep(.02, .85, l);
  vec3 d = mixLin(uShadow, uLight, l);
  return vec4(mix(c, d, uP), 1.);
}`,
  haze: `
vec4 shade(vec2 uv, vec2 px) {
  float p = uP;
  float amt = (1. - p) * .04;
  vec2 o = vec2(fbm(vec2(uv.x * 7., uv.y * 3. - uTime * .9)) - .5, fbm(vec2(uv.x * 5. + 9., uv.y * 4. - uTime * 1.3)) - .5) * amt;
  o.x += sin(uv.y * 90. - uTime * 6.) * amt * .15;
  vec4 c = texture(uTexA, cover(uv + o, uSizeA));
  return vec4(mix(c.rgb, mix(c.rgb, uFg, .08), 1. - p), c.a);
}`,
}

const DECLS = `
uniform sampler2D uTexA, uTexB;
uniform vec2 uSizeA, uSizeB;
vec2 cover(vec2 uv, vec2 size) {
  float ra = uRes.x / uRes.y, rb = size.x / size.y;
  vec2 s = ra > rb ? vec2(1., rb / ra) : vec2(ra / rb, 1.);
  return (uv - .5) * s + .5;
}
`

/** A FragmentPainter that also owns up to two textures and tells the shader their sizes. */
function imagePainter(shader: string, uniforms: Record<string, MotionRef<number> | string>, el: HTMLElement, imgs: HTMLImageElement[]): Painter {
  let tex: WebGLTexture[] = []
  const sizes = [imgs[0]!, imgs[1] ?? imgs[0]!].map((i) => [i.naturalWidth, i.naturalHeight] as const)
  const inner = new FragmentPainter(
    shader,
    uniforms,
    el,
    (gl, prog) => {
      for (let i = 0; i < 2; i++) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, tex[i] ?? tex[0]!)
      }
      gl.uniform1i(loc(gl, prog, 'uTexA'), 0)
      gl.uniform1i(loc(gl, prog, 'uTexB'), 1)
      gl.uniform2f(loc(gl, prog, 'uSizeA'), sizes[0]![0], sizes[0]![1])
      gl.uniform2f(loc(gl, prog, 'uSizeB'), sizes[1]![0], sizes[1]![1])
    },
    DECLS,
  )
  return {
    init(gl) {
      inner.init(gl)
      tex = imgs.map((img) => {
        const t = gl.createTexture()!
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        return t
      })
    },
    paint: (gl, info) => inner.paint(gl, info),
    dispose(gl) {
      for (const t of tex) gl.deleteTexture(t)
      tex = []
      inner.dispose(gl)
    },
  }
}

function load(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  return img.decode().then(() => img)
}

export function ImageFx(props: ImageFxProps): ReactElement {
  const preview = usePreview()
  const { src, to, effect = 'reveal', at, until, duration = 1.4, delay = 0, colors, seed = 1, className, style, label } = props
  oneOf('<ImageFx effect>', effect, EFFECTS)
  if ((effect === 'ripple' || effect === 'displace') && !to) throw new Error(`<ImageFx effect="${effect}"> needs a second image in \`to\``)
  const [imgs, setImgs] = useState<HTMLImageElement[] | null>(null)
  const shown = useRef<() => void>(() => {})
  const target = useReached(at, until)
  const p = useTween(target, { duration, delay, from: at === undefined ? 0 : undefined, ease: effect === 'haze' || effect === 'duotone' ? 'power2.inOut' : 'power2.inOut' })

  useLayoutEffect(() => {
    if (preview) return
    let live = true
    // The slide is not ready until the images are decoded AND the surface that shows them has drawn (see below).
    const all = Promise.all([load(src), ...(to ? [load(to)] : [])]).then((list) => {
      if (!live) return
      setImgs(list)
      return new Promise<void>((r) => (shown.current = r))
    })
    trackAsset(`image ${src}`, all)
    return () => {
      live = false
    }
  }, [src, to, preview])

  const uniforms: Record<string, MotionRef<number> | string> = { uP: p, uShadow: colors?.[0] ?? 'var(--color-bg)', uLight: colors?.[1] ?? 'var(--color-accent-2)' }
  const ref = useSurface(
    (c) => (imgs ? imagePainter(SHADERS[effect], uniforms, c, imgs) : { init() {}, paint() {}, dispose() {} }),
    [imgs, effect, preview],
    { seed },
  )
  useLayoutEffect(() => {
    if (imgs) shown.current()
  }, [imgs])
  const box: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }
  if (preview || !imgs) return <canvas ref={ref} className={className} style={{ ...box, ...style }} aria-hidden="true" />
  return <canvas ref={ref} className={className} style={{ ...box, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

