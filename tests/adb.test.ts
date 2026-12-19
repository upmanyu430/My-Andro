import { expect, test } from 'bun:test'
import { assertPackageName, quoteShellArg } from '../src/client/lib/adb'

test('quoteShellArg wraps simple and special strings safely', () => {
  expect(quoteShellArg('/sdcard/Download/photo.jpg')).toBe(
    "'/sdcard/Download/photo.jpg'",
  )
  expect(quoteShellArg('file with spaces.png')).toBe("'file with spaces.png'")
  expect(quoteShellArg("don't $(rm -rf /)")).toBe("'don'\\''t $(rm -rf /)'")
  expect(quoteShellArg('a`id`b')).toBe("'a`id`b'")
})

test('assertPackageName accepts valid names and rejects shell characters', () => {
  expect(assertPackageName('com.example.app_1')).toBe('com.example.app_1')
  expect(() => assertPackageName('com.example; id')).toThrow()
  expect(() => assertPackageName('')).toThrow()
})
