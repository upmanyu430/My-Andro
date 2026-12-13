import { afterEach, expect, test } from 'bun:test'
import { createApp } from '../src/worker/app'

const REPO = 'https://dl.google.com/android/repository/repository2-3.xml'
const USB_PAGE = 'https://developer.android.com/studio/run/win-usb'
const USB_ZIP =
  'https://dl.google.com/android/repository/usb_driver_r13-windows.zip'

const repoXml = `<?xml version="1.0" encoding="UTF-8"?>
<remotePackages>
  <remotePackage path="platform-tools">
    <revision><major>37</major><minor>0</minor><micro>4</micro></revision>
    <archives>
      <archive>
        <complete><url>platform-tools_r37.0.4-linux.zip</url></complete>
        <host-os>linux</host-os>
      </archive>
      <archive>
        <complete><url>platform-tools_r37.0.4-win.zip</url></complete>
        <host-os>windows</host-os>
      </archive>
    </archives>
  </remotePackage>
  <remotePackage path="platform-tools">
    <revision><major>37</major><minor>0</minor><micro>3</micro></revision>
    <archives>
      <archive>
        <complete><url>platform-tools_r37.0.3-win.zip</url></complete>
      </archive>
    </archives>
  </remotePackage>
</remotePackages>`

const usbPage = `<h2>Download</h2>
<p><a href="https://dl.google.com/android/repository/usb_driver_r13-windows.zip">Download the Google USB Driver ZIP file</a></p>`

type Body = {
  checkedAt: string
  platformTools: { version: string; url: string } | null
  googleUsb: { url: string; updated: string | null } | null
}

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function stubFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init)) as typeof fetch
}

function readBody(response: Response): Promise<Body> {
  return response.json() as Promise<Body>
}

test('driver check reads the platform-tools version and the USB driver date', async () => {
  const calls: string[] = []
  stubFetch((url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    if (url === REPO) return new Response(repoXml)
    if (url === USB_PAGE) return new Response(usbPage)
    if (url === USB_ZIP) {
      return new Response(null, {
        headers: { 'last-modified': 'Fri, 07 Aug 2020 23:54:50 GMT' },
      })
    }
    return new Response('not found', { status: 404 })
  })

  const body = await readBody(await createApp().request('/api/drivers/latest'))

  expect(body.platformTools?.version).toBe('37.0.4')
  expect(body.platformTools?.url).toBe(
    'https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip',
  )
  expect(body.googleUsb?.url).toBe(USB_ZIP)
  expect(body.googleUsb?.updated).toBe('Fri, 07 Aug 2020 23:54:50 GMT')
  expect(calls).toContain(`HEAD ${USB_ZIP}`)
  expect(Number.isNaN(Date.parse(body.checkedAt))).toBe(false)
})

test('driver check returns empty values when Google is offline', async () => {
  stubFetch(() => new Response('down', { status: 500 }))

  const response = await createApp().request('/api/drivers/latest')
  const body = await readBody(response)

  expect(response.status).toBe(200)
  expect(body.platformTools).toBeNull()
  expect(body.googleUsb).toBeNull()
})

test('a missing USB driver link does not hide the platform-tools version', async () => {
  stubFetch((url) => {
    if (url === REPO) return new Response(repoXml)
    if (url === USB_PAGE) return new Response('<p>Page moved.</p>')
    return new Response('not found', { status: 404 })
  })

  const body = await readBody(await createApp().request('/api/drivers/latest'))

  expect(body.platformTools?.version).toBe('37.0.4')
  expect(body.googleUsb).toBeNull()
})

test('a repository without a Windows build returns no platform-tools entry', async () => {
  const noWindows = repoXml.replace(
    '<url>platform-tools_r37.0.4-win.zip</url>',
    '<url>platform-tools_r37.0.4-linux.zip</url>',
  )
  stubFetch((url) => {
    if (url === REPO) return new Response(noWindows)
    return new Response('not found', { status: 404 })
  })

  const body = await readBody(await createApp().request('/api/drivers/latest'))

  expect(body.platformTools).toBeNull()
})
