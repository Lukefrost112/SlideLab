import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import qrcode from 'qrcode-generator'
import { numberFlag } from './args.ts'
import type { Args } from './args.ts'
import { buildDecks } from './build.ts'
import { LabError } from './errors.ts'
import { startPresentServer } from './present-server.ts'

/** A QR code for a terminal: two rows of modules in one line of text, with a quiet border of 4 modules. Made for a dark terminal (light modules are drawn as blocks); on a light terminal the code is inverted, which many phones read anyway, and the address and the code are printed too. */
export function terminalQr(text: string): string {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  const dark = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && qr.isDark(r, c)
  const lines: string[] = []
  for (let r = -4; r < n + 4; r += 2) {
    let line = ''
    for (let c = -4; c < n + 4; c++) {
      const top = dark(r, c)
      const bottom = dark(r + 1, c)
      // light modules are drawn as filled blocks (the quiet zone is light too), dark ones as empty space
      line += !top && !bottom ? '█' : !top && bottom ? '▀' : top && !bottom ? '▄' : ' '
    }
    lines.push(line)
  }
  return lines.join('\n')
}

const inWsl = () => existsSync('/proc/version') && /microsoft/i.test(readFileSync('/proc/version', 'utf8'))

export async function presentCmd(args: Args): Promise<number> {
  const deck = args.positional[1]
  if (!deck) throw new LabError('Usage: npx lab present <deck> [--lan] [--port n]')
  const lan = args.flags.has('lan')
  const port = numberFlag(args, 'port', { min: 1, max: 65535, integer: true })
  const out = mkdtempSync(join(tmpdir(), 'slidelab-present-'))
  const cleanup = () => rmSync(out, { recursive: true, force: true })
  console.log(`Building a copy of "${deck}" (the dev server and your files stay out of it)...`)
  try {
    await buildDecks([deck], out, { withPrivate: true }) // the copy is deleted again and only the audience and paired devices see it
  } catch (e) {
    cleanup()
    throw e
  }
  const server = await startPresentServer({
    dist: out,
    deck,
    lan,
    port,
    log: (l) => console.log(`  ${new Date().toLocaleTimeString()}  ${l}`),
    onPaired: () => show(),
  })
  const local = `http://127.0.0.1:${server.port}`
  const address = lan && server.lanAddresses[0] ? `http://${server.lanAddresses[0]}:${server.port}` : local
  function show() {
    const url = `${address}/pair?code=${server.pairing.code}`
    console.log(`\nPair a device: open ${address}/pair and type  ${server.pairing.code}   (or scan; the code works once)`)
    if (lan) console.log(terminalQr(url))
    else console.log('  (not on the network: a tablet cannot reach this. Start again with --lan.)')
  }
  console.log(`\nPresenting "${deck}" ${lan ? 'on the network' : 'on this computer only'}.`)
  console.log(`  Audience window (this laptop; OBS captures it):  ${local}/?record#/${deck}`)
  console.log(`  Same, with the pointer tools for the laptop:      ${local}/#/${deck}`)
  console.log(`  Presenter window on this laptop:                  ${local}/?presenter#/${deck}`)
  if (lan) {
    if (server.lanAddresses.length === 0) console.log('  No network address found: connect to a network or hotspot first.')
    else console.log(`  Addresses of this computer: ${server.lanAddresses.map((a) => `${a}:${server.port}`).join(', ')}`)
    if (inWsl()) console.log('  This is WSL: its network address is usually not reachable from other devices. Run this command in Windows itself (see docs/presenting.md).')
    console.log('  Devices can pair and then control the show. Only use a network you trust (a hotspot of your own laptop is best).')
  }
  show()
  console.log('\nCtrl-C stops it.')
  await new Promise<void>((resolve) => {
    const stop = () => resolve()
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
  })
  await server.stop()
  cleanup()
  console.log('stopped.')
  return 0
}
