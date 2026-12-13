// Many pictures on one sheet, to look at all steps or frames at once.   node tools/contact-sheet.mjs out.png <columns> a.png b.png ...
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
const [out, cols, ...files] = process.argv.slice(2)
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1800, height: 100 } })
await p.setContent(`<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:8px;font:14px sans-serif">` + files.map(f => `<div><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}"><b>${f.split('/').pop()}</b></div>`).join(''))
await p.screenshot({ path: out, fullPage: true }); await b.close()
