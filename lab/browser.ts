import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import type { Browser } from 'playwright'
import { LabError } from './errors.ts'

const INSTALL = `Install the browser and its libraries once:
  npx playwright install chromium
  Arch:           sudo pacman -S --needed at-spi2-core libxcomposite libxdamage poppler
  Debian/Ubuntu:  npx playwright install-deps chromium && sudo apt install poppler-utils`

export interface Launched { browser: Browser; renderer: string }

interface Attempt { name: string; args: string[]; env: Record<string, string>; software: boolean }

// Same fonts and text metrics on screen and in print, so the PDF self-check compares like with like.
const COMMON = ['--font-render-hinting=none']
const SOFTWARE: Attempt = { name: 'software', args: [...COMMON, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], env: {}, software: true }

function attempts(gpu: 'auto' | 'off'): Attempt[] {
  if (gpu === 'off') return [SOFTWARE]
  const list: Attempt[] = []
  if (existsSync('/dev/dxg')) {
    // WSL2: reach the Windows GPU through Mesa's d3d12 driver. Prefer the discrete card, then whatever is default.
    const wsl = [...COMMON, '--use-angle=gl-egl', '--ignore-gpu-blocklist']
    list.push({ name: 'wsl-discrete', args: wsl, env: { GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA' }, software: false })
    list.push({ name: 'wsl-default', args: wsl, env: { GALLIUM_DRIVER: 'd3d12' }, software: false })
  }
  list.push({ name: 'default', args: [...COMMON, '--ignore-gpu-blocklist'], env: {}, software: false }, SOFTWARE)
  return list
}

/** GPU first, SwiftShader as the fallback. The renderer string says which one we got. */
export async function launchBrowser(gpu: 'auto' | 'off' = 'auto'): Promise<Launched> {
  for (const a of attempts(gpu)) {
    let browser: Browser
    try {
      browser = await chromium.launch({ args: a.args, env: { ...process.env, ...a.env } })
    } catch (e) {
      throw explain(e)
    }
    const renderer = await webglRenderer(browser)
    if (a.software || (renderer && !/swiftshader|llvmpipe|software/i.test(renderer))) {
      return { browser, renderer: renderer ? `${a.software ? 'software' : 'GPU'}: ${renderer}` : 'no WebGL' }
    }
    await browser.close()
  }
  throw new LabError('No browser configuration worked.')
}

async function webglRenderer(browser: Browser): Promise<string> {
  const page = await browser.newPage()
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      if (!gl) return ''
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1')
    })
  } finally {
    await page.close()
  }
}

export function explain(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e)
  if (/shared libraries|missing dependencies|Executable doesn't exist/i.test(msg)) {
    const first = msg.split('\n').find((l) => /shared libraries|missing dependencies|Executable doesn't exist/i.test(l)) ?? ''
    return new LabError(`The browser cannot start (${first.trim().slice(0, 140)}).\n${INSTALL}`)
  }
  return e instanceof Error ? e : new Error(msg)
}
