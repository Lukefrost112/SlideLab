import { PDFDocument } from 'pdf-lib'
import type { Page } from 'playwright'
import { LabError } from './errors.ts'

// What export asks of the browser page: "can the text be a separate layer here?", the maths to describe, and the text print.

export interface MathBox { tex: string; x: number; y: number; w: number; h: number } // stage pixels

export interface Rect { x: number; y: number; w: number; h: number }

export interface PageInfo {
  /** Where the live text is, one rect per line, in stage pixels: the self-check looks for halos around it. */
  textRects: Rect[]
  /** Why this page cannot have a live text layer over a text-free picture. Empty: layering is worth trying. */
  reasons: string[]
  maths: MathBox[]
}

/**
 * Effects that act on the text itself or on what is under it, and that the text layer cannot reproduce: it is plain text
 * drawn on top of the picture, with no filter, blend mode, mask or backdrop of its own. Such a page is a plain picture
 * with the text beneath it. Everything else is left to the self-check.
 */
export function analysePage(page: Page): Promise<PageInfo> {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-lab-slide]')
    if (!root) throw new Error('analysePage(): no slide is mounted')
    const bounds = root.getBoundingClientRect()
    const k = 1920 / bounds.width
    const reasons: string[] = []
    const add = (r: string) => {
      if (!reasons.includes(r) && reasons.length < 10) reasons.push(r)
    }
    const baked = (el: Element) => !!el.closest('[data-pdf="picture"]')
    const quote = (el: Element) => `"${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`
    const place = (el: Element) => {
      for (let a: Element | null = el; a && a !== root; a = a.parentElement) {
        const at = a.getAttribute('labsrc')
        if (at) return ` (${at})`
      }
      return ''
    }

    // Elements that own text: HTML elements with a text node, SVG <text>.
    const owners = new Set<Element>()
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      if (!el || !(n.textContent ?? '').trim() || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/i.test(el.tagName)) continue
      if (el.closest('.katex') || baked(el)) continue
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      owners.add(el)
    }

    const backdrops = [...root.querySelectorAll<HTMLElement>('*')].filter((el) => {
      const cs = getComputedStyle(el)
      return (cs.getPropertyValue('backdrop-filter') || cs.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
    })
    const affine = (m: string) => {
      if (!m.startsWith('matrix3d')) return true
      const v = m.slice(9, -1).split(',').map(Number)
      return [2, 3, 6, 7, 8, 9, 11, 14].every((i) => Math.abs(v[i]!) < 1e-9) && Math.abs(v[10]! - 1) < 1e-9 && Math.abs(v[15]! - 1) < 1e-9
    }

    const textRects: { x: number; y: number; w: number; h: number }[] = []
    const range = document.createRange()
    for (const el of owners) {
      for (const n of el.childNodes) {
        if (n.nodeType !== Node.TEXT_NODE || !(n.textContent ?? '').trim()) continue
        range.selectNodeContents(n)
        for (const r of range.getClientRects()) {
          if (r.width > 0.5 && r.height > 0.5) textRects.push({ x: (r.left - bounds.left) * k, y: (r.top - bounds.top) * k, w: r.width * k, h: r.height * k })
        }
      }
    }

    for (const el of owners) {
      for (let a: Element | null = el; a && a !== root.parentElement; a = a.parentElement) {
        const cs = getComputedStyle(a)
        if (cs.filter !== 'none') add(`filter ${cs.filter} on text ${quote(el)}${place(el)}`)
        if (cs.mixBlendMode !== 'normal') add(`mix-blend-mode ${cs.mixBlendMode} on text ${quote(el)}${place(el)}`)
        const mask = cs.getPropertyValue('mask-image') || cs.getPropertyValue('-webkit-mask-image')
        if (mask && mask !== 'none') add(`mask on text ${quote(el)}${place(el)}`)
        if (cs.clipPath !== 'none') add(`clip-path on text ${quote(el)}${place(el)}`)
        if (!affine(cs.transform)) add(`3D transform on text ${quote(el)}${place(el)}`)
        if (a === el && cs.getPropertyValue('-webkit-background-clip') === 'text') add(`gradient text (background-clip: text) ${quote(el)}${place(el)}`)
      }
      const mine = [...el.getClientRects()]
      for (const b of backdrops) {
        if (b === el || b.contains(el) || el.contains(b)) continue
        const later = !!(el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) || Number(getComputedStyle(b).zIndex) > 0
        if (!later) continue
        const r = b.getBoundingClientRect()
        if (mine.some((t) => Math.min(t.right, r.right) - Math.max(t.left, r.left) > 1 && Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top) > 1)) {
          add(`backdrop-filter over text ${quote(el)}${place(el)}`)
        }
      }
    }

    const maths = [...root.querySelectorAll<HTMLElement>('.katex')]
      .filter((el) => !el.parentElement?.closest('.katex') && !baked(el))
      .flatMap((el) => {
        const html = el.querySelector('.katex-html')
        if (!html) return []
        const r = html.getBoundingClientRect()
        const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? el.querySelector('.katex-mathml')?.textContent ?? ''
        if (r.width < 1 || r.height < 1 || !tex.trim()) return []
        return [{ tex: tex.trim(), x: (r.left - bounds.left) * k, y: (r.top - bounds.top) * k, w: r.width * k, h: r.height * k }]
      })
    return { reasons, maths, textRects }
  })
}

/**
 * Chromium's PDF of the slide with everything but text hidden: real fonts, selectable, links kept.
 * SVG text stays (it is real text too); maths is hidden here because KaTeX's positioned spans copy out as noise:
 * the picture carries the maths glyphs and the PDF gets the TeX as invisible text instead (see pdfpage.ts).
 */
export async function printText(page: Page): Promise<Uint8Array> {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('.slide *')) {
      if (getComputedStyle(el).getPropertyValue('-webkit-background-clip') === 'text') el.setAttribute('data-lab-cliptext', '')
    }
  })
  const style = await page.addStyleTag({
    content: `*, *::before, *::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: none !important; box-shadow: none !important; border-color: transparent !important; outline: none !important; filter: none !important; text-shadow: none !important; }
      .slide img, .slide canvas, .slide video, .slide svg, .slide [data-pdf="picture"], .slide [data-pdf="picture"] *, .slide .katex, .slide .katex * { visibility: hidden !important; }
      .slide svg text:not([data-pdf="picture"] *), .slide svg foreignObject:not([data-pdf="picture"] *), .slide svg foreignObject *:not(img, canvas, video, svg, svg *, [data-pdf="picture"] *) { visibility: visible !important; }
      .slide [data-lab-cliptext] { -webkit-text-fill-color: #000 !important; color: #000 !important; }`,
  })
  await page.emulateMedia({ media: 'screen' }) // print as the screen looks: same layout, no print stylesheet surprises
  const pdf = await page.pdf({ width: '1920px', height: '1080px', margin: { top: '0', right: '0', bottom: '0', left: '0' }, printBackground: false })
  await style.evaluate((el) => (el as Element).remove())
  await page.evaluate(() => document.querySelectorAll('[data-lab-cliptext]').forEach((e) => e.removeAttribute('data-lab-cliptext')))
  const count = (await PDFDocument.load(pdf)).getPageCount()
  if (count !== 1) throw new LabError(`Printing a slide made ${count} pages; the slide must fit in 1920x1080.`)
  return pdf
}
