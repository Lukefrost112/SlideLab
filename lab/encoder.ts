import type { Browser, Page } from 'playwright'

// Re-encoding a page's picture at another JPEG quality or scale without rendering the slide again.
// The browser does it (a canvas), so there is no image library to install.

const ORIGIN = 'http://encoder.invalid'

export class Encoder {
  loaded: Buffer | null = null
  current: Buffer | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private page: Page
  private constructor(page: Page) {
    this.page = page
  }

  static async create(browser: Browser): Promise<Encoder> {
    const context = await browser.newContext()
    const page = await context.newPage()
    const enc = new Encoder(page)
    // The picture reaches the page as a file served from here: the browser decodes it natively, with no base64 string in between.
    await context.route(`${ORIGIN}/**`, (route) =>
      route.fulfill({ body: enc.current ?? Buffer.alloc(0), contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }),
    )
    await page.goto('about:blank')
    return enc
  }

  /**
   * JPEG of a lossless 2x picture. `scale` is relative to the stage (2 = as given, 1 = one pixel per stage pixel).
   * The picture stays decoded in the page until another one is asked for, so trying several settings on one page is cheap.
   * Calls are queued: one encoder serves several pages at once.
   */
  encode(png: Buffer, scale: number, quality: number): Promise<Buffer> {
    const job = this.queue.then(async () => {
      if (this.loaded !== png) {
        this.current = png
        await this.page.evaluate(async (url) => {
          const w = window as unknown as { __bitmap?: ImageBitmap }
          w.__bitmap?.close()
          w.__bitmap = await createImageBitmap(await (await fetch(url, { cache: 'no-store' })).blob())
        }, `${ORIGIN}/picture`)
        this.loaded = png
      }
      const b64 = await this.page.evaluate(
        async ({ scale, quality }) => {
          const bmp = (window as unknown as { __bitmap: ImageBitmap }).__bitmap
          const canvas = new OffscreenCanvas(Math.round((bmp.width * scale) / 2), Math.round((bmp.height * scale) / 2))
          const g = canvas.getContext('2d')!
          g.imageSmoothingEnabled = true
          g.imageSmoothingQuality = 'high'
          g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
          const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality / 100 })
          return await new Promise<string>((done) => {
            const reader = new FileReader()
            reader.onload = () => done((reader.result as string).split(',')[1]!)
            reader.readAsDataURL(blob)
          })
        },
        { scale, quality },
      )
      return Buffer.from(b64, 'base64')
    })
    this.queue = job.catch(() => undefined)
    return job
  }

  async close(): Promise<void> {
    await this.page.context().close()
  }
}
