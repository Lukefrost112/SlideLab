import { Fragment } from 'react'
import type { ReactNode } from 'react'

export type NoteBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'hr' }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; start: number; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'paragraph'; lines: string[] }

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'italic'; children: InlineToken[] }
  | { type: 'strike'; children: InlineToken[] }

const HEADING_RE = /^(#{1,3})\s+(.+)$/
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/
const UL_RE = /^\s*(?:[-*]|\u2022)\s+(.+)$/
const OL_RE = /^\s*(\d+)\.\s+(.+)$/
const QUOTE_RE = /^\s*>\s?(.*)$/

const startsBlock = (line: string): boolean =>
  HEADING_RE.test(line) || HR_RE.test(line) || UL_RE.test(line) || OL_RE.test(line) || QUOTE_RE.test(line)

/** Parse presenter notes into block elements for safe React rendering. */
export function parseNotes(text: string): NoteBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: NoteBlock[] = []
  let i = 0

  while (i < lines.length) {
    const raw = lines[i]!
    if (!raw.trim()) {
      i++
      continue
    }

    const h = HEADING_RE.exec(raw.trimStart())
    if (h) {
      blocks.push({ type: 'heading', level: h[1]!.length as 1 | 2 | 3, text: h[2]!.trim() })
      i++
      continue
    }

    if (HR_RE.test(raw)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }

    if (UL_RE.test(raw)) {
      const items: string[] = []
      while (i < lines.length) {
        const m = UL_RE.exec(lines[i]!)
        if (!m) break
        items.push(m[1]!.trim())
        i++
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    const olStart = OL_RE.exec(raw)
    if (olStart) {
      const items: string[] = []
      const start = Number(olStart[1])
      while (i < lines.length) {
        const m = OL_RE.exec(lines[i]!)
        if (!m) break
        items.push(m[2]!.trim())
        i++
      }
      blocks.push({ type: 'ol', start, items })
      continue
    }

    if (QUOTE_RE.test(raw)) {
      const qLines: string[] = []
      while (i < lines.length) {
        const m = QUOTE_RE.exec(lines[i]!)
        if (!m) break
        qLines.push(m[1]!)
        i++
      }
      blocks.push({ type: 'blockquote', lines: qLines })
      continue
    }

    const pLines: string[] = []
    while (i < lines.length && lines[i]!.trim() && !startsBlock(lines[i]!)) {
      pLines.push(lines[i]!)
      i++
    }
    if (pLines.length > 0) blocks.push({ type: 'paragraph', lines: pLines })
  }

  return blocks
}

/** Parse inline **bold**, *italic*, `code`, and ~~strikethrough~~ with literal fallback on unmatched delimiters. */
export function parseInline(text: string): InlineToken[] {
  const out: InlineToken[] = []
  let buf = ''
  let i = 0

  const flush = () => {
    if (buf) {
      out.push({ type: 'text', value: buf })
      buf = ''
    }
  }

  while (i < text.length) {
    // 1. Inline code (`...`) takes precedence and does not parse nested markers
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1) {
        flush()
        out.push({ type: 'code', value: text.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }

    // 2. Bold (**...**)
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2)
      if (end > i + 2) {
        flush()
        out.push({ type: 'bold', children: parseInline(text.slice(i + 2, end)) })
        i = end + 2
        continue
      }
    }

    // 3. Strikethrough (~~...~~)
    if (text.startsWith('~~', i)) {
      const end = text.indexOf('~~', i + 2)
      if (end > i + 2) {
        flush()
        out.push({ type: 'strike', children: parseInline(text.slice(i + 2, end)) })
        i = end + 2
        continue
      }
    }

    // 4. Italic (*...*) — avoid matching lone "* " bullets or doubled "**"
    if (text[i] === '*' && text[i + 1] !== '*' && text[i + 1] !== ' ') {
      const end = findClosingItalic(text, i + 1)
      if (end > i + 1) {
        flush()
        out.push({ type: 'italic', children: parseInline(text.slice(i + 1, end)) })
        i = end + 1
        continue
      }
    }

    buf += text[i]
    i++
  }

  flush()
  return out
}

function findClosingItalic(text: string, from: number): number {
  let idx = from
  while (idx < text.length) {
    if (text[idx] === '`') {
      const closeCode = text.indexOf('`', idx + 1)
      if (closeCode > idx) {
        idx = closeCode + 1
        continue
      }
    }
    if (text[idx] === '*' && text[idx - 1] !== ' ' && text[idx + 1] !== '*') return idx
    idx++
  }
  return -1
}

function renderInline(tokens: InlineToken[], prefix: string): ReactNode {
  return tokens.map((tok, idx) => {
    const key = `${prefix}-${idx}`
    switch (tok.type) {
      case 'text':
        return <Fragment key={key}>{tok.value}</Fragment>
      case 'code':
        return <code key={key}>{tok.value}</code>
      case 'bold':
        return <strong key={key}>{renderInline(tok.children, key)}</strong>
      case 'italic':
        return <em key={key}>{renderInline(tok.children, key)}</em>
      case 'strike':
        return <del key={key}>{renderInline(tok.children, key)}</del>
    }
  })
}

function renderLines(lines: string[], prefix: string): ReactNode {
  return lines.map((line, idx) => (
    <Fragment key={`${prefix}-l${idx}`}>
      {idx > 0 && <br />}
      {renderInline(parseInline(line), `${prefix}-l${idx}`)}
    </Fragment>
  ))
}

/** Render presenter notes supporting headings, lists, blockquotes, rules, and inline emphasis. */
export function NotesMarkdown({ text }: { text: string }) {
  const blocks = parseNotes(text)
  return (
    <div className="pr-md">
      {blocks.map((block, idx) => {
        const key = `b-${idx}`
        switch (block.type) {
          case 'heading': {
            const cls = `pr-md-h${block.level}`
            const content = renderInline(parseInline(block.text), key)
            if (block.level === 1) return <h4 key={key} className={cls}>{content}</h4>
            if (block.level === 2) return <h5 key={key} className={cls}>{content}</h5>
            return <h6 key={key} className={cls}>{content}</h6>
          }
          case 'hr':
            return <hr key={key} className="pr-md-hr" />
          case 'ul':
            return (
              <ul key={key}>
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`}>{renderInline(parseInline(item), `${key}-${j}`)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={key} start={block.start}>
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`}>{renderInline(parseInline(item), `${key}-${j}`)}</li>
                ))}
              </ol>
            )
          case 'blockquote':
            return (
              <blockquote key={key} className="pr-md-quote">
                {renderLines(block.lines, key)}
              </blockquote>
            )
          case 'paragraph':
            return <p key={key}>{renderLines(block.lines, key)}</p>
        }
      })}
    </div>
  )
}
