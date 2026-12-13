import { expect, test } from 'bun:test'
import { createApp } from '../src/worker/app'

test('health endpoint answers', async () => {
  const response = await createApp().request('/api/health')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true, device: 'webusb' })
})

test('unknown api endpoint returns json 404', async () => {
  const response = await createApp().request('/api/missing')
  expect(response.status).toBe(404)
})
