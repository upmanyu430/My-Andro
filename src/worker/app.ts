import { Hono } from 'hono'

export type Env = {
  ASSETS: Fetcher
}

const REPO_URL = 'https://dl.google.com/android/repository/repository2-3.xml'
const USB_DRIVER_PAGE = 'https://developer.android.com/studio/run/win-usb'

type DriverUpdate = {
  checkedAt: string
  platformTools: { version: string; url: string } | null
  googleUsb: { url: string; updated: string | null } | null
}

function tag(block: string, name: string): string {
  return block.match(new RegExp(`<${name}>([^<]+)</${name}>`))?.[1] ?? ''
}

/** Latest Android platform-tools build, read from Google's SDK repository. */
async function readPlatformTools() {
  const response = await fetch(REPO_URL, { cf: { cacheTtl: 3600 } })
  if (!response.ok) return null
  const xml = await response.text()
  const block = xml.match(
    /<remotePackage path="platform-tools">([\s\S]*?)<\/remotePackage>/,
  )?.[1]
  if (!block) return null
  const version = [tag(block, 'major'), tag(block, 'minor'), tag(block, 'micro')]
    .filter(Boolean)
    .join('.')
  const file = block.match(/<url>([^<]*-win\.zip)<\/url>/)?.[1]
  if (!version || !file) return null
  return {
    version,
    url: `https://dl.google.com/android/repository/${file}`,
  }
}

/** Google USB driver: find the current Windows package and its file date. */
async function readGoogleUsbDriver() {
  const page = await fetch(USB_DRIVER_PAGE)
  if (!page.ok) return null
  const html = await page.text()
  const url = html.match(
    /https:\/\/dl\.google\.com\/android\/repository\/usb_driver_r\d+-windows\.zip/,
  )?.[0]
  if (!url) return null
  let updated: string | null = null
  try {
    const head = await fetch(url, { method: 'HEAD' })
    updated = head.headers.get('last-modified')
  } catch {
    updated = null
  }
  return { url, updated }
}

/**
 * The app keeps no data on the server. ADB runs in the browser over WebUSB.
 * The worker only answers a health check, serves the built page, and checks
 * the two Google packages that publish machine-readable versions.
 */
export function createApp() {
  const app = new Hono<{ Bindings: Env }>()
  app.get('/api/health', (c) => c.json({ ok: true, device: 'webusb' }))

  app.get('/api/drivers/latest', async (c) => {
    const [platformTools, googleUsb] = await Promise.all([
      readPlatformTools().catch(() => null),
      readGoogleUsbDriver().catch(() => null),
    ])
    const body: DriverUpdate = {
      checkedAt: new Date().toISOString(),
      platformTools,
      googleUsb,
    }
    return c.json(body, 200, { 'cache-control': 'public, max-age=1800' })
  })

  app.notFound((c) =>
    c.req.path === '/api' || c.req.path.startsWith('/api/')
      ? c.json({ error: 'Endpoint not found.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  app.onError((_error, c) => c.json({ error: 'Something went wrong.' }, 500))
  return app
}
