import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { LabError } from './errors.ts'

// ffmpeg is not a dependency: find the one the person has. On WSL the Windows build (ffmpeg.exe) works too;
// it cannot read Linux paths, so every file name is handed over through `wslpath -w`.

export interface Ffmpeg {
  path: string
  /** A Windows program started from WSL: file names have to be translated for it. */
  windows: boolean
}

export const INSTALL_HELP = `ffmpeg was not found. lab video needs it to make the MP4. Install it once:
  Arch / CachyOS:  sudo pacman -S ffmpeg
  Debian / Ubuntu: sudo apt install ffmpeg
  macOS:           brew install ffmpeg
  Windows:         winget install Gyan.FFmpeg      (on WSL the Windows one is found by itself)
Or point at a copy you already have: SLIDELAB_FFMPEG=/path/to/ffmpeg npx lab video <deck>`

function onPath(name: string, env: NodeJS.ProcessEnv): string | null {
  for (const dir of (env.PATH ?? '').split(delimiter)) {
    if (!dir) continue
    const file = join(dir, name)
    if (existsSync(file)) return file
  }
  return null
}

/** The Windows winget folder of the person running WSL: Packages/Gyan.FFmpeg*, then any folder down to bin/ffmpeg.exe */
function wingetCopy(): string | null {
  const users = '/mnt/c/Users'
  if (!existsSync(users)) return null
  for (const user of readdirSync(users)) {
    const packages = join(users, user, 'AppData/Local/Microsoft/WinGet/Packages')
    if (!existsSync(packages)) continue
    for (const pkg of readdirSync(packages).filter((n) => n.startsWith('Gyan.FFmpeg'))) {
      const stack = [join(packages, pkg)]
      for (let depth = 0; stack.length && depth < 400; depth++) {
        const dir = stack.pop()!
        const exe = join(dir, 'bin/ffmpeg.exe')
        if (existsSync(exe)) return exe
        try {
          for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'bin') stack.push(join(dir, e.name))
        } catch {
          /* unreadable folder: skip */
        }
      }
    }
  }
  return null
}

/** `SLIDELAB_FFMPEG`, then `ffmpeg` on the PATH, then `ffmpeg.exe` on the PATH (WSL), then the winget copy. */
export function findFfmpeg(env: NodeJS.ProcessEnv = process.env): Ffmpeg {
  const wanted = env.SLIDELAB_FFMPEG
  if (wanted) {
    if (!existsSync(wanted)) throw new LabError(`SLIDELAB_FFMPEG points at "${wanted}", which does not exist.\n${INSTALL_HELP}`)
    return { path: wanted, windows: /\.exe$/i.test(wanted) && process.platform === 'linux' }
  }
  const plain = onPath('ffmpeg', env)
  if (plain) return { path: plain, windows: false }
  if (process.platform === 'win32') {
    const exe = onPath('ffmpeg.exe', env)
    if (exe) return { path: exe, windows: false }
  } else {
    const exe = onPath('ffmpeg.exe', env) ?? wingetCopy()
    if (exe) return { path: exe, windows: true }
  }
  throw new LabError(INSTALL_HELP)
}

/** The name of a file as this ffmpeg wants it. */
export function pathFor(ff: Ffmpeg, file: string): string {
  if (!ff.windows) return file
  try {
    return execFileSync('wslpath', ['-w', file], { encoding: 'utf8' }).trim()
  } catch {
    throw new LabError(`ffmpeg.exe cannot reach ${file} (wslpath failed). Set SLIDELAB_FFMPEG to a Linux ffmpeg, or use an --out folder on a Windows drive.`)
  }
}

/** Length of a sound file in seconds, from what `ffmpeg -i` says about it. */
export function audioSeconds(ff: Ffmpeg, file: string): number {
  const r = spawnSync(ff.path, ['-hide_banner', '-i', pathFor(ff, file)], { encoding: 'utf8' })
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`
  const m = /Duration:\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(text)
  if (!m) throw new LabError(`Cannot read the length of ${file}: ${text.split('\n').find((l) => /error|invalid|no such/i.test(l)) ?? 'ffmpeg does not know this file'}`)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}
