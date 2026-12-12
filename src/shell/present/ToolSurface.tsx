import { useEffect, useLayoutEffect, useRef } from 'react'
import { slideRoot } from '../comments/trace.ts'
import { ToolEngine } from './engine.ts'
import type { PtrEvent, Xf } from './engine.ts'
import { COLORS } from './ink.ts'
import { WINDOW_ID, listen, send } from './sync.ts'
import { inkLocal, inkOf, onInkChange, useToolState } from './toolState.ts'

// The pen, laser, spotlight and eraser on top of a slide: in the audience window over the whole window, in the presenter window
// over the picture of the current slide. Both draw the same strokes, the one the pointer is in captures them.
// Nothing here is drawn in still mode, so inspect, export and thumbnails never contain it.

export function ToolSurface(props: { deck: string; keyOf: () => string; slideKey: string; frame: 'viewport' | 'box'; interactive: boolean }) {
  const { deck, frame } = props
  const tools = useToolState()
  const box = useRef<HTMLDivElement>(null)
  const refs = { hl: useRef<HTMLCanvasElement>(null), pen: useRef<HTMLCanvasElement>(null), live: useRef<HTMLCanvasElement>(null), fx: useRef<HTMLCanvasElement>(null) }
  const keyOf = useRef(props.keyOf)
  keyOf.current = props.keyOf
  const engine = useRef<ToolEngine | null>(null)
  const counter = useRef(0)
  const down = useRef<string | null>(null)

  const xf = (): Xf | null => {
    const r = box.current?.getBoundingClientRect()
    if (!r || r.width === 0) return null
    if (frame === 'box') return { ox: 0, oy: 0, k: r.width / 1920 }
    const s = slideRoot()?.getBoundingClientRect()
    return s && s.width > 0 ? { ox: s.left - r.left, oy: s.top - r.top, k: s.width / 1920 } : null
  }
  const xfRef = useRef(xf)
  xfRef.current = xf

  engine.current ??= new ToolEngine({
    ink: () => inkOf(deck),
    key: () => keyOf.current(),
    xf: () => xfRef.current(),
    commit: (m) => inkLocal(deck, m),
  })
  const eng = engine.current

  useLayoutEffect(() => {
    const hl = refs.hl.current
    const pen = refs.pen.current
    if (!hl || !pen) return
    eng.attach({ hl, pen, live: refs.live.current, fx: refs.fx.current })
    const r = box.current!.getBoundingClientRect()
    eng.resize(r.width, r.height)
    eng.setTool(tools.tool, tools.color)
  }, [eng, tools.tool, tools.color]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      eng.resize(r.width, r.height)
    })
    ro.observe(el)
    const off = [onInkChange(() => eng.redraw()), listen((m) => m.t === 'ptr' && m.deck === deck && eng.handle(m, false))]
    return () => {
      ro.disconnect()
      off.forEach((f) => f())
      eng.stop()
    }
  }, [eng, deck])

  // A new slide or step: its own strokes. In the audience window they come back once the slide has arrived, not while it slides in.
  useEffect(() => {
    eng.blank()
    if (frame === 'box') return void eng.redraw()
    const timers = [60, 480, 1300].map((ms) => setTimeout(() => eng.redraw(), ms))
    const on = () => eng.redraw()
    addEventListener('resize', on)
    return () => {
      timers.forEach(clearTimeout)
      removeEventListener('resize', on)
    }
  }, [eng, props.slideKey, frame])

  const emit = (phase: PtrEvent['phase'], ev: PointerEvent, sid: string) => {
    const r = box.current!.getBoundingClientRect()
    const t = xf()
    if (!t) return
    const p = ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.55
    const m: PtrEvent = { phase, x: (ev.clientX - r.left - t.ox) / t.k, y: (ev.clientY - r.top - t.oy) / t.k, p, sid }
    eng.handle(m, true)
    send({ t: 'ptr', deck, ...m })
  }

  const active = tools.tool !== null
  const cursor = tools.tool === 'pen' || tools.tool === 'highlighter' ? 'crosshair' : 'none'
  return (
    <div ref={box} className="pt-surface" data-frame={frame} data-lab-ui="tools" aria-hidden="true">
      <canvas ref={refs.hl} className="pt-cv pt-hl" />
      <canvas ref={refs.pen} className="pt-cv pt-pen" />
      {active && <canvas ref={refs.live} className="pt-cv pt-live" data-tool={tools.tool} />}
      {active && <canvas ref={refs.fx} className="pt-cv" />}
      {active && props.interactive && (
        <div
          className="pt-capture"
          style={{ cursor, ['--pt-color' as string]: COLORS[tools.color] }}
          data-tool={tools.tool}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return
            e.currentTarget.setPointerCapture(e.pointerId)
            down.current = `${WINDOW_ID}-${Date.now().toString(36)}-${counter.current++}`
            emit('down', e.nativeEvent, down.current)
          }}
          onPointerMove={(e) => {
            const sid = down.current
            const list = sid ? (e.nativeEvent.getCoalescedEvents?.() ?? []) : []
            if (sid) for (const c of list.length ? list : [e.nativeEvent]) emit('move', c, sid)
            else emit('hover', e.nativeEvent, '')
          }}
          onPointerUp={(e) => {
            if (down.current) emit('up', e.nativeEvent, down.current)
            down.current = null
          }}
          onPointerCancel={(e) => {
            if (down.current) emit('up', e.nativeEvent, down.current)
            down.current = null
          }}
          onPointerLeave={(e) => {
            if (!down.current) emit('leave', e.nativeEvent, '')
          }}
        />
      )}
    </div>
  )
}
