import { expect, test } from 'bun:test'
import { quoteInputText, typeableText } from '../src/client/lib/controls'
import { formatBytes, remotePathFor } from '../src/client/lib/files'

test('file sizes read the way people expect', () => {
  expect(formatBytes(0)).toBe('0 B')
  expect(formatBytes(900)).toBe('900 B')
  expect(formatBytes(2048)).toBe('2.0 KB')
  expect(formatBytes(15 * 1024 * 1024)).toBe('15 MB')
})

test('a remote path stays in one folder and drops odd characters', () => {
  expect(remotePathFor('/sdcard/Download/', 'holiday photo.jpg')).toBe(
    '/sdcard/Download/holiday photo.jpg',
  )
  expect(remotePathFor('/sdcard/Download', '../evil.sh')).toBe(
    '/sdcard/Download/.._evil.sh',
  )
})

test('typed text keeps spaces and quotes safe for the phone shell', () => {
  expect(quoteInputText('hello world')).toBe("'hello%sworld'")
  expect(quoteInputText("don't")).toBe("'don'\\''t'")
})

test('only plain English text is marked as typeable', () => {
  expect(typeableText('Hello 123!')).toBe(true)
  expect(typeableText('café')).toBe(false)
})
