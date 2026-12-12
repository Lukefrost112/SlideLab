import qrcode from 'qrcode-generator'

/** A QR code as one SVG path in module units, plus its side length including the 4-module quiet zone. */
export function qrPath(text: string, level: 'L' | 'M' | 'Q' | 'H' = 'M'): { size: number; d: string } {
  const qr = qrcode(0, level)
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  const quiet = 4
  let d = ''
  for (let r = 0; r < n; r++) {
    let c = 0
    while (c < n) {
      if (!qr.isDark(r, c)) { c++; continue }
      const start = c
      while (c < n && qr.isDark(r, c)) c++
      d += `M${start + quiet} ${r + quiet}h${c - start}v1h${start - c}z`
    }
  }
  return { size: n + quiet * 2, d }
}
