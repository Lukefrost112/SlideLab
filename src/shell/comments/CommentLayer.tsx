import { MessageSquarePlus, MessagesSquare, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CommentBox, DesignComment } from '../comment-types.ts'
import { useNearBottom } from '../idle.ts'
import { navigate } from '../router.ts'
import { clearDraft, getAuthor, loadDraft, loadText, saveDraft, saveText, setAuthor as rememberAuthor } from './draft.ts'
import type { Draft } from './draft.ts'
import { addComment, editComment, isReview, pictureUrl, reply, useComments, watchDeck } from './store.ts'
import { chainAt, describeElement, slideRoot, STAGE_W } from './trace.ts'
import type { Hit } from './trace.ts'
import './comments.css'

// Design comments (dev server only; the shell loads this file only when import.meta.env.DEV).
// c: comment mode. Hover outlines what is under the pointer, click picks it, click again (or Alt+wheel) picks its parent,
// drag draws a free area. Type, Ctrl+Enter saves. Shift+C opens the side list.

const store = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      sessionStorage.setItem(k, v)
    } catch {
      /* ignore */
    }
  },
}

export const isEditable = (t: EventTarget | null): boolean => {
  const e = t as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable)
}

interface Props { deck: string; slideId: string; slideFile: string; step: string; still: boolean }

interface Frame { left: number; top: number; k: number }

/** Where the slide is on screen right now: stage pixel (x, y) is at (left + x*k, top + y*k). */
function frame(): Frame | null {
  const r = slideRoot()?.getBoundingClientRect()
  return r && r.width > 0 ? { left: r.left, top: r.top, k: r.width / STAGE_W } : null
}

const toScreen = (f: Frame, b: CommentBox) => ({ left: f.left + b.x * f.k, top: f.top + b.y * f.k, width: b.w * f.k, height: b.h * f.k })

function when(iso: string): string {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export default function CommentLayer(props: Props) {
  const { deck, slideId, slideFile, step } = props
  const { comments, error, broken } = useComments(deck)
  const [mode, setMode] = useState(() => store.get('slidelab.cm.mode') === '1' || loadDraft(deck) !== null)
  const [panel, setPanel] = useState(() => store.get('slidelab.cm.panel') === '1')
  const [draft, setDraft] = useState<Draft | null>(() => loadDraft(deck))
  const [chain, setChain] = useState<{ hits: Hit[]; idx: number; at: { x: number; y: number } } | null>(null)
  const [hover, setHover] = useState<{ hits: Hit[]; idx: number } | null>(null)
  const [drag, setDrag] = useState<CommentBox | null>(null)
  const [author, setAuthorRaw] = useState(getAuthor)
  // Kept as it is typed, so a reload in the middle of writing does not ask again.
  const setAuthorState = useCallback((name: string) => {
    setAuthorRaw(name)
    rememberAuthor(name)
  }, [])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const near = useNearBottom()

  useEffect(() => watchDeck(deck), [deck])
  useEffect(() => store.set('slidelab.cm.mode', mode ? '1' : '0'), [mode])
  useEffect(() => {
    document.documentElement.classList.toggle('lab-commenting', mode) // the pointer tools and the hidden cursor stand aside
    return () => document.documentElement.classList.remove('lab-commenting')
  }, [mode])
  useEffect(() => store.set('slidelab.cm.panel', panel ? '1' : '0'), [panel])

  // The slide moves on screen (window resize, a new slide mounting, a transition ending): redraw outlines and pins.
  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    addEventListener('resize', bump)
    const timers = [60, 400, 1200].map((ms) => setTimeout(bump, ms))
    return () => {
      removeEventListener('resize', bump)
      timers.forEach(clearTimeout)
    }
  }, [slideId, step])

  // Hit tests must see through the slide's click-through layers while we pick.
  useEffect(() => {
    if (!mode) return
    const s = document.createElement('style')
    s.textContent = '[data-lab-slide] * { pointer-events: auto !important }'
    document.head.append(s)
    return () => s.remove()
  }, [mode])

  const mine = useMemo(() => comments.filter((c) => c.slide === slideId), [comments, slideId])
  const numbers = useMemo(() => new Map(mine.map((c, i) => [c.id, i + 1])), [mine])
  const openCount = comments.filter((c) => c.status === 'open').length

  const here = !draft || (draft.slide === slideId && draft.step === step)

  const update = useCallback((next: Draft | null) => {
    setDraft(next)
    if (next && next.text) saveDraft(next)
    else clearDraft(deck)
  }, [deck])

  // ---- keys ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isEditable(e.target)) return
      if (e.key === 'c') {
        setMode((m) => !m)
        setHover(null)
      } else if (e.key === 'C') setPanel((p) => !p)
      else if (e.key === 'Escape' && mode) {
        // An empty box closes; a box with words in it stays safe in the draft store, and Esc leaves the mode instead.
        if (chain || (draft && !draft.text)) {
          setChain(null)
          setDraft((d) => (d && !d.text ? null : d))
        } else setMode(false)
      } else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [mode, draft, chain])

  // ---- picking ----
  const capture = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)

  const hitsAt = (x: number, y: number) => chainAt(x, y, slideFile)

  const onMove = (e: React.PointerEvent) => {
    const s = start.current
    const f = frame()
    if (s && f && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6) {
      const x0 = (Math.min(s.x, e.clientX) - f.left) / f.k
      const y0 = (Math.min(s.y, e.clientY) - f.top) / f.k
      setDrag({ x: x0, y: y0, w: Math.abs(e.clientX - s.x) / f.k, h: Math.abs(e.clientY - s.y) / f.k })
      return
    }
    const hits = hitsAt(e.clientX, e.clientY)
    setHover((h) => (h && h.hits[0]?.el === hits[0]?.el && h.hits.length === hits.length && h.hits[0]?.target.part === hits[0]?.target.part ? h : hits.length ? { hits, idx: 0 } : null))
  }

  const pick = (hits: Hit[], idx: number, at: { x: number; y: number }, point: { x: number; y: number }) => {
    const hit = hits[Math.min(idx, hits.length - 1)]
    if (!hit) return
    setChain({ hits, idx, at })
    setProblem(null)
    // The pin sits on the element's corner so it does not hide what was pointed at; a big element keeps it where it was clicked.
    const b = hit.target.box
    const small = b.w * b.h < 1920 * 1080 * 0.3
    update({
      deck, slide: slideId, step, text: draft?.text ?? '', target: hit.target, point: small && !hit.target.area ? { x: Math.round(b.x), y: Math.round(b.y) } : point, savedAt: Date.now(),
    })
  }

  const stagePoint = (x: number, y: number) => {
    const f = frame()
    return f ? { x: Math.round((x - f.left) / f.k), y: Math.round((y - f.top) / f.k) } : { x: 0, y: 0 }
  }

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    capture.current?.setPointerCapture(e.pointerId)
  }

  const onUp = (e: React.PointerEvent) => {
    const s = start.current
    start.current = null
    capture.current?.releasePointerCapture(e.pointerId)
    const point = stagePoint(e.clientX, e.clientY)
    if (drag && s) {
      const root = slideRoot()
      const centre = frame() ? hitsAt(frame()!.left + (drag.x + drag.w / 2) * frame()!.k, frame()!.top + (drag.y + drag.h / 2) * frame()!.k)[0] : undefined
      const base = centre?.target ?? (root ? { ...describeElement(root, root, slideFile), src: `${slideFile}:1:1` } : null)
      setDrag(null)
      if (!base) return
      const box = { x: Math.round(drag.x), y: Math.round(drag.y), w: Math.round(drag.w), h: Math.round(drag.h) }
      const target = { ...base, box, area: true, part: undefined, label: `Area in ${(slideFile.split('/').pop() ?? '').replace(/\.tsx$/, '')}` }
      const hit: Hit = { el: null, box, target }
      pick([hit], 0, { x: e.clientX, y: e.clientY }, { x: box.x + box.w / 2, y: box.y })
      return
    }
    if (!s) return
    const near = chain && Math.hypot(chain.at.x - e.clientX, chain.at.y - e.clientY) < 8
    if (near && chain) {
      pick(chain.hits, Math.min(chain.idx + 1, chain.hits.length - 1), chain.at, draft?.point ?? point)
      return
    }
    const hits = hover?.hits.length ? hover.hits : hitsAt(e.clientX, e.clientY)
    if (hits.length) pick(hits, hover?.idx ?? 0, { x: e.clientX, y: e.clientY }, point)
  }

  // Alt + wheel: one level up or down in what is under the pointer. Needs a listener that may cancel the page's own scrolling.
  useEffect(() => {
    const el = capture.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.altKey) return
      e.preventDefault()
      const d = (e.deltaY || e.deltaX) > 0 ? 1 : -1
      if (chain) pick(chain.hits, Math.max(0, Math.min(chain.hits.length - 1, chain.idx + d)), chain.at, draft?.point ?? stagePoint(e.clientX, e.clientY))
      else if (hover) setHover({ hits: hover.hits, idx: Math.max(0, Math.min(hover.hits.length - 1, hover.idx + d)) })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  // ---- saving ----
  const submit = async () => {
    if (!draft || busy) return
    const name = author.trim()
    if (!name) return setProblem('Say who you are first (it is asked only once).')
    if (!draft.text.trim()) return setProblem('Write something first.')
    setBusy(true)
    setProblem(null)
    try {
      rememberAuthor(name)
      await addComment({ deck, slide: draft.slide, step: draft.step, text: draft.text, author: name, target: draft.target, point: draft.point })
      clearDraft(deck)
      setDraft(null)
      setChain(null)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const f = frame()
  const shown = f ? hover?.hits[hover.idx] : undefined
  const picked = f && draft && here ? draft.target.box : null
  const pins = f && (mode || panel) ? mine.filter((c) => c.step === step) : []

  return (
    <div className="lab-cm" data-lab-ui="comments">
      <div className="lab-cm-bar" data-lab-dock data-idle={!near && !mode && !panel}>
        <button type="button" className="lab-cm-btn" aria-pressed={mode} title="Comment mode (c)" onClick={() => setMode((m) => !m)}>
          <MessageSquarePlus size={18} /> Comment <kbd>c</kbd>
        </button>
        <button type="button" className="lab-cm-btn" aria-pressed={panel} title="All comments (Shift+C)" onClick={() => setPanel((p) => !p)}>
          <MessagesSquare size={18} /> {openCount > 0 && <span className="lab-cm-badge">{openCount}</span>}
        </button>
      </div>

      {mode && (
        <div ref={capture} className="lab-cm-capture" onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={() => setHover(null)} />
      )}
      {mode && f && shown && !drag && !(picked && draft && same(draft.target.box, shown.box)) && <Outline f={f} box={shown.box} cls="lab-cm-hover" tag={shown.target.label + (hover!.hits.length > 1 ? `  · Alt+wheel: ${hover!.idx + 1}/${hover!.hits.length}` : '')} />}
      {mode && f && drag && <Outline f={f} box={drag} cls="lab-cm-drag" />}
      {mode && f && picked && <Outline f={f} box={picked} cls="lab-cm-picked" tag={draft!.target.label} />}

      {pins.map((c) => {
        const s = toScreen(f!, { x: c.point.x, y: c.point.y, w: 0, h: 0 })
        return (
          <button key={c.id} type="button" className="lab-cm-pin" data-status={c.status} data-on={focused === c.id} data-id={c.id} style={{ left: s.left, top: s.top }}
            title={`${c.author}: ${c.text}`} onClick={() => { setPanel(true); setFocused(c.id) }}>
            {numbers.get(c.id)}
          </button>
        )
      })}

      {mode && draft && <Composer draft={draft} f={f} here={here} author={author} setAuthor={setAuthorState} busy={busy} problem={problem} onText={(t) => update({ ...draft, text: t, savedAt: Date.now() })}
        onSave={submit} onCancel={() => { update(null); setChain(null); setProblem(null) }} onClose={() => { setChain(null); setDraft(null) }} />}

      {panel && (
        <Panel deck={deck} slideId={slideId} step={step} comments={comments} error={error} broken={broken} author={author} setAuthor={setAuthorState} focused={focused} setFocused={setFocused}
          numbers={numbers} onClose={() => setPanel(false)} />
      )}
    </div>
  )
}

const same = (a: CommentBox, b: CommentBox) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1

function Outline(props: { f: Frame; box: CommentBox; cls: string; tag?: string }) {
  const s = toScreen(props.f, props.box)
  const big = props.box.w * props.box.h > 1920 * 1080 * 0.45 // a box over half the slide is outlined but not tinted
  return (
    <div className={`lab-cm-box ${props.cls}${big ? ' lab-cm-faint' : ''}`} style={s}>
      {props.tag && <span className="lab-cm-tag lab-cm-mono" data-below={s.top < 40}>{props.tag}</span>}
    </div>
  )
}

function Composer(props: {
  draft: Draft; f: Frame | null; here: boolean; author: string; setAuthor: (s: string) => void; busy: boolean; problem: string | null
  onText: (t: string) => void; onSave: () => void; onCancel: () => void; onClose: () => void
}) {
  const { draft, f, here } = props
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => ref.current?.focus(), [draft.target.src, draft.target.box.x, draft.target.box.y])
  const W = 340
  const H = 340
  let pos: { left: number; top: number }
  if (f && here) {
    const b = toScreen(f, draft.target.box)
    const room = innerWidth - 380
    const left = b.left + b.width + 14 + W <= room ? b.left + b.width + 14 : b.left - W - 14 >= 8 ? b.left - W - 14 : Math.min(Math.max(8, b.left), room - W)
    pos = { left, top: Math.min(Math.max(8, b.top), innerHeight - H - 8) }
  } else pos = { left: Math.max(8, innerWidth - W - 380), top: Math.max(8, innerHeight - H - 70) }
  return (
    <div className="lab-cm-card" style={pos} role="dialog" aria-label="New comment">
      <h3>{here ? draft.target.label : `Unsent comment on ${draft.slide}`}</h3>
      <p className="lab-cm-src lab-cm-mono">{here ? draft.target.src : `step ${draft.step}: it is kept until you save it or cancel`}</p>
      {!here && <button type="button" className="lab-cm-ghost" onClick={() => navigate({ kind: 'slide', deck: draft.deck, slide: draft.slide, step: draft.step })}>Go to that slide</button>}
      {!props.author.trim() && <input className="lab-cm-input" placeholder="Your name (asked once)" value={props.author} onChange={(e) => props.setAuthor(e.target.value)} aria-label="Your name" />}
      <textarea
        ref={ref}
        value={draft.text}
        placeholder="What should change?"
        aria-label="Comment"
        onChange={(e) => props.onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            props.onSave()
          } else if (e.key === 'Escape' && !draft.text) props.onClose()
          e.stopPropagation()
        }}
      />
      {props.problem && <p className="lab-cm-error" role="alert">{props.problem}</p>}
      <div className="lab-cm-row">
        <span className="lab-cm-hint lab-cm-mono">Ctrl+Enter</span>
        <button type="button" className="lab-cm-ghost" onClick={props.onCancel}>Discard</button>
        <button type="button" className="lab-cm-go" disabled={props.busy || !draft.text.trim()} onClick={props.onSave}>{props.busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  )
}

function Panel(props: {
  deck: string; slideId: string; step: string; comments: DesignComment[]; error: string | null; broken: number; author: string; setAuthor: (s: string) => void
  focused: string | null; setFocused: (id: string | null) => void; numbers: Map<string, number>; onClose: () => void
}) {
  const [scope, setScope] = useState<'slide' | 'all'>('slide')
  const [showDone, setShowDone] = useState(true)
  const list = props.comments.filter((c) => (scope === 'all' || c.slide === props.slideId) && (showDone || c.status === 'open'))
  const refs = useRef(new Map<string, HTMLLIElement>())
  useEffect(() => {
    if (props.focused) refs.current.get(props.focused)?.scrollIntoView({ block: 'nearest' })
  }, [props.focused])
  const num = (c: DesignComment) => (c.slide === props.slideId ? props.numbers.get(c.id) : undefined)
  return (
    <aside className="lab-cm-panel" aria-label="Comments">
      <div className="lab-cm-head">
        <h2>Comments</h2>
        <button type="button" className="lab-cm-btn" onClick={props.onClose} aria-label="Close the list" title="Close"><X size={18} /></button>
      </div>
      <div className="lab-cm-tabs">
        <button type="button" className="lab-cm-tab" aria-pressed={scope === 'slide'} onClick={() => setScope('slide')}>This slide</button>
        <button type="button" className="lab-cm-tab" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Whole deck</button>
        <button type="button" className="lab-cm-tab" style={{ marginLeft: 'auto' }} aria-pressed={showDone} onClick={() => setShowDone((s) => !s)}>Show done</button>
      </div>
      {props.error && <p className="lab-cm-warn" role="alert">{props.error}</p>}
      {props.broken > 0 && <p className="lab-cm-warn">{props.broken} comment file(s) cannot be read. They are untouched; see npx lab comments.</p>}
      <ul className="lab-cm-list">
        {list.length === 0 && <li className="lab-cm-empty">{scope === 'slide' ? 'No comments on this slide. Press c, then click what you want changed.' : 'No comments yet.'}</li>}
        {list.map((c) => (
          <li key={c.id} ref={(el) => { if (el) refs.current.set(c.id, el) }} className="lab-cm-item" data-status={c.status} data-on={props.focused === c.id} data-id={c.id}>
            <Item c={c} n={num(c)} open={props.focused === c.id} onToggle={() => props.setFocused(props.focused === c.id ? null : c.id)} author={props.author} setAuthor={props.setAuthor} deck={props.deck} />
          </li>
        ))}
      </ul>
    </aside>
  )
}

function Item(props: { c: DesignComment; n: number | undefined; open: boolean; onToggle: () => void; author: string; setAuthor: (s: string) => void; deck: string }) {
  const { c } = props
  const draftKey = `${props.deck}.${c.id}`
  const [text, setTextState] = useState(() => loadText(draftKey))
  const setText = (t: string) => {
    setTextState(t)
    saveText(draftKey, t) // a reload does not cost the reply
  }
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const mine = props.author.trim() !== '' && props.author.trim() === c.author
  const pic = pictureUrl(c)
  const act = async (status?: 'open' | 'done' | 'wontfix') => {
    const name = props.author.trim()
    if (!name) return setErr('Your name is needed (write a comment once to set it).')
    if (!status && !text.trim()) return
    try {
      await reply(props.deck, c.id, name, text, status)
      setText('')
      setErr(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }
  const go = () => {
    props.onToggle()
    navigate({ kind: 'slide', deck: c.deck, slide: c.slide, step: c.step })
  }
  return (
    <>
      <button type="button" className="lab-cm-meta" style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center', width: '100%' }} onClick={go} aria-expanded={props.open}>
        <span className="lab-cm-num">{props.n ?? '·'}</span>
        <span className="lab-cm-mono">{c.slide} · {c.step}</span>
        <span style={{ marginLeft: 'auto' }}>{c.status === 'open' ? c.author : `${c.status} · ${c.author}`}, {when(c.createdAt)}</span>
      </button>
      {editing !== null ? (
        <>
          <textarea className="lab-cm-input" style={{ height: 80, marginTop: 6 }} value={editing} aria-label="Edit the comment" onChange={(e) => setEditing(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <div className="lab-cm-row">
            <button type="button" className="lab-cm-ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="button" className="lab-cm-go" disabled={!editing.trim()} onClick={() => editComment(props.deck, c.id, props.author.trim(), editing).then(() => setEditing(null), (e: unknown) => setErr(e instanceof Error ? e.message : String(e)))}>Save</button>
          </div>
        </>
      ) : (
      <p className="lab-cm-text" style={props.open ? undefined : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{c.text}{c.editedAt && <span className="lab-cm-mono" style={{ opacity: 0.6 }}> (edited)</span>}</p>
      )}
      {props.open && (
        <>
          <p className="lab-cm-src lab-cm-mono" title={c.target.src}>{c.target.label} · {c.target.src}</p>
          {pic && <img className="lab-cm-pic" src={pic} alt={`Cropped picture around: ${c.target.label}`} />}
          {c.replies.length > 0 && (
            <ul className="lab-cm-thread">
              {c.replies.map((r) => (
                <li key={r.id} data-kind={r.kind}><b>{r.author}</b> {r.kind === 'done' ? 'marked it done' : r.kind === 'reopen' ? 'reopened it' : r.kind === 'wontfix' ? 'will not fix it' : ''}{r.text ? `: ${r.text}` : ''} <span className="lab-cm-mono">{when(r.at)}</span></li>
              ))}
            </ul>
          )}
          <textarea className="lab-cm-input" style={{ height: 64, marginTop: 8 }} value={text} placeholder="Reply" aria-label="Reply" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void act()
            e.stopPropagation()
          }} />
          {err && <p className="lab-cm-error">{err}</p>}
          <div className="lab-cm-row" style={{ flexWrap: 'wrap' }}>
            {mine && !isReview && editing === null && <button type="button" className="lab-cm-ghost" onClick={() => setEditing(c.text)}>Edit</button>}
            <button type="button" className="lab-cm-ghost" disabled={!text.trim()} onClick={() => void act()}>Reply</button>
            {c.status === 'open' ? <button type="button" className="lab-cm-go" onClick={() => void act('done')}>Mark done</button> : <button type="button" className="lab-cm-go" onClick={() => void act('open')}>Reopen</button>}
          </div>
        </>
      )}
    </>
  )
}
