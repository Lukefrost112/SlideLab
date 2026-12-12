import { PDFArray, PDFDocument, StandardFonts } from 'pdf-lib'
import type { MathBox } from './export-page.ts'

const PT = 0.75 // CSS px to PDF points

/**
 * Put one page together.
 * Layered: picture under the text. Fallback: text first, the opaque picture over it (still selectable).
 * `maths` are described as invisible text (rendering mode 3, like an OCR layer) where the picture shows the formula,
 * so search, copy and text checkers read the TeX instead of KaTeX's scattered glyphs.
 */
export async function assemblePage(textPdf: Uint8Array, jpeg: Uint8Array, mode: 'layered' | 'fallback', maths: MathBox[] = []): Promise<Uint8Array> {
  const doc = await PDFDocument.load(textPdf)
  const page = doc.getPage(0)
  const { width, height } = page.getSize()
  const image = await doc.embedJpg(jpeg)
  const key = page.node.newXObject('SlideImage', image.ref)
  const stream = (ops: string) => doc.context.register(doc.context.stream(ops))
  page.node.normalize()
  const contents = page.node.Contents() as PDFArray
  contents.insert(0, stream('q')) // wrap what Chromium wrote so its transforms cannot leak into ours
  contents.push(stream('Q'))
  const picture = stream(`q ${width} 0 0 ${height} 0 0 cm /${key} Do Q`)
  if (mode === 'layered') contents.insert(0, picture)
  else contents.push(picture)
  if (maths.length > 0) {
    const font = await doc.embedFont(StandardFonts.Helvetica)
    const fontKey = page.node.newFontDictionary('LabMath', font.ref)
    const ok = new Set(font.getCharacterSet())
    const ops = maths.map((m) => {
      const text = [...m.tex.replace(/\s+/g, ' ')].map((c) => (ok.has(c.codePointAt(0)!) ? c : '?')).join('')
      const size = Math.max(4, Math.min(m.h * PT * 0.8, 72))
      const natural = font.widthOfTextAtSize(text, size)
      const hscale = Math.max(10, Math.min(400, ((m.w * PT) / (natural || 1)) * 100)) // stretch the text over the formula's width, for selection
      const x = m.x * PT
      const y = height - (m.y + m.h * 0.75) * PT
      return `q BT /${fontKey} ${size.toFixed(2)} Tf 3 Tr ${hscale.toFixed(1)} Tz ${x.toFixed(2)} ${y.toFixed(2)} Td ${font.encodeText(text).toString()} Tj ET Q`
    })
    contents.push(stream(ops.join('\n')))
  }
  return doc.save()
}
