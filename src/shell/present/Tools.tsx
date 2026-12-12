import { CircleHelp, Eraser, Focus, Highlighter, MonitorOff, Pen, Pointer, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNearBottom, useIdle } from '../idle.ts'
import { isRecording, isPresenterWindow } from '../mode.ts'
import { JumpBox } from './Jump.tsx'
import { COLORS, TOOL_KEYS } from './ink.ts'
import type { ToolName } from './ink.ts'
import { ToolSurface } from './ToolSurface.tsx'
import { clearInk, getToolState, inkKey, installRemote, setColor, setHelp, setJump, setTool, toggleBlack, toggleTool, undoInk, useToolState } from './toolState.ts'
import './present.css'

const typing = (t: EventTarget | null): boolean => {
  const e = t as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable)
}

/** The keys of the pointer tools, for the audience window and the presenter window alike. */
export function useToolKeys(deck: string, keyOf: () => string): void {
  const k = useRef(keyOf)
  k.current = keyOf
  useEffect(() => {
    installRemote(deck)
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || document.documentElement.classList.contains('lab-commenting')) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        undoInk(deck)
        e.preventDefault()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const s = getToolState()
      const key = e.key
      const tool = TOOL_KEYS[key]
      if (tool) toggleTool(tool)
      else if (/^[1-5]$/.test(key)) setColor(Number(key) - 1)
      else if (key === 'x') clearInk(deck, k.current())
      else if (key === 'b' || key === '.') toggleBlack()
      else if (key === '?') setHelp(!s.help)
      else if (key === 'g') setJump(true)
      else if (key === 'Escape') {
        if (s.help) setHelp(false)
        else if (s.jump) setJump(false)
        else if (s.black) toggleBlack()
        else if (s.tool) setTool(null)
        else return
      } else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [deck])
}

const BUTTONS: { tool: ToolName; label: string; key: string; Icon: typeof Pen }[] = [
  { tool: 'laser', label: 'Laser pointer', key: 'l', Icon: Pointer },
  { tool: 'spotlight', label: 'Spotlight', key: 's', Icon: Focus },
  { tool: 'pen', label: 'Pen', key: 'd', Icon: Pen },
  { tool: 'highlighter', label: 'Highlighter', key: 'h', Icon: Highlighter },
  { tool: 'eraser', label: 'Eraser', key: 'e', Icon: Eraser },
]

/** The tool buttons. Quiet: dark glass with a hairline, the active one lit; every button is 44 px. */
export function ToolButtons(props: { deck: string; keyOf: () => string }) {
  const t = useToolState()
  return (
    <>
      {BUTTONS.map(({ tool, label, key, Icon }) => (
        <button key={tool} type="button" className="pt-btn" aria-pressed={t.tool === tool} title={`${label} (${key})`} aria-label={label} onClick={() => toggleTool(tool)}>
          <Icon size={20} />
        </button>
      ))}
      <span className="pt-sep" />
      {COLORS.map((c, i) => (
        <button key={c} type="button" className="pt-btn pt-dot" aria-pressed={t.color === i} title={`Colour ${i + 1} (${i + 1})`} aria-label={`Colour ${i + 1}`} onClick={() => setColor(i)}>
          <span style={{ background: c }} />
        </button>
      ))}
      <span className="pt-sep" />
      <button type="button" className="pt-btn" title="Undo (Ctrl+Z)" aria-label="Undo" onClick={() => undoInk(props.deck)}><Undo2 size={20} /></button>
      <button type="button" className="pt-btn" title="Clear this step (x)" aria-label="Clear" onClick={() => clearInk(props.deck, props.keyOf())}><Trash2 size={20} /></button>
      <button type="button" className="pt-btn" aria-pressed={t.black} title="Black screen (b)" aria-label="Black screen" onClick={toggleBlack}><MonitorOff size={20} /></button>
      <button type="button" className="pt-btn" aria-pressed={t.help} title="Shortcuts (?)" aria-label="Shortcuts" onClick={() => setHelp(!t.help)}><CircleHelp size={20} /></button>
    </>
  )
}

const SHORTCUTS: [string, string][] = [
  ['Right, Down, Space, PageDown', 'next step'],
  ['Left, Up, Backspace, PageUp', 'previous step'],
  ['g', 'go to a slide by number or title'],
  ['o', 'overview'],
  ['p', 'presenter window (notes, next step, timer)'],
  ['f', 'full screen'],
  ['m', 'less motion / full motion'],
  ['l', 'laser pointer'],
  ['s', 'spotlight'],
  ['d', 'pen'],
  ['h', 'highlighter'],
  ['e', 'eraser: wipes a stroke you touch'],
  ['1 to 5', 'colour'],
  ['Ctrl+Z', 'undo the last stroke or clear'],
  ['x', 'clear the pen strokes of this step'],
  ['b or .', 'black screen'],
  ['Esc', 'close this, black screen, then the tool'],
  ['?', 'this list'],
]

function Help() {
  return (
    <div className="pt-help" role="dialog" aria-label="Shortcuts" onClick={() => setHelp(false)}>
      <div className="pt-help-card" onClick={(e) => e.stopPropagation()}>
        <h2>Shortcuts</h2>
        <dl>
          {SHORTCUTS.map(([k, d]) => (
            <div key={k}>
              <dt className="pt-mono">{k}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <p className="pt-note">Drawing stays with its slide and step. A tool that is on takes the clicks; turn it off (Esc) and the slide, and its 3D parts, get the mouse again.</p>
      </div>
    </div>
  )
}

/** Keeps the screen awake while presenting (where the browser allows it). */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null
    const take = async () => {
      try {
        const w = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }
        lock = (await w.wakeLock?.request('screen')) ?? null
      } catch {
        lock = null // refused (low battery, hidden tab): not worth a message
      }
    }
    const on = () => document.visibilityState === 'visible' && void take()
    void take()
    document.addEventListener('visibilitychange', on)
    return () => {
      document.removeEventListener('visibilitychange', on)
      void lock?.release().catch(() => undefined)
    }
  }, [])
}

/** The pointer goes away after 2 s without moving, and always in a recording. */
function useCursorHiding(): void {
  const idle = useIdle(2000, false)
  useEffect(() => {
    document.documentElement.classList.toggle('lab-idle', idle)
    document.documentElement.classList.toggle('lab-rec', isRecording)
  }, [idle])
}

function useRecent(dep: unknown, ms: number): boolean {
  const [on, setOn] = useState(false)
  const last = useRef(dep)
  useEffect(() => {
    if (last.current === dep) return // a deck that has just opened shows no tools
    last.current = dep
    setOn(true)
    const t = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(t)
  }, [dep, ms])
  return on
}

export function openPresenter(): void {
  const url = `${location.pathname}?presenter${location.hash}`
  const w = window.open(url, 'slidelab-presenter', 'popup,width=1360,height=800')
  w?.focus()
}

/** Everything the audience window adds for presenting: tools, black screen, help, jump, the presenter window key. */
export function Tools(props: { deck: string; slide: string; step: string }) {
  const { deck } = props
  const key = inkKey(deck, props.slide, props.step)
  const keyRef = useRef(key)
  keyRef.current = key
  const t = useToolState()
  const near = useNearBottom()
  const recent = useRecent(`${t.tool}${t.color}${t.black}`, 1800)
  useToolKeys(deck, () => keyRef.current)
  useWakeLock()
  useCursorHiding()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'p' && !typing(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey && !isPresenterWindow) {
        openPresenter()
        e.preventDefault()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  return (
    <>
      <ToolSurface deck={deck} keyOf={() => keyRef.current} slideKey={key} frame="viewport" interactive />
      {t.black && <div className="pt-black" aria-hidden="true" />}
      {!isRecording && (
        <div className="pt-dock" data-lab-dock data-idle={!(near || recent)} role="toolbar" aria-label="Pointer tools">
          <ToolButtons deck={deck} keyOf={() => keyRef.current} />
        </div>
      )}
      {t.help && !isRecording && <Help />}
      {t.jump && (
        <div className="pt-jump-wrap" onClick={() => setJump(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <JumpBox deck={deck} autoFocus onDone={() => setJump(false)} />
          </div>
        </div>
      )}
    </>
  )
}

export { Help }
