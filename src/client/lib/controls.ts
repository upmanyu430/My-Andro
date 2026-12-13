import type { Adb } from '@yume-chan/adb'
import { shell } from './adb'

export type ScreenSize = { width: number; height: number }

/** Native screen size of the phone, in its current orientation. */
export async function readScreenSize(adb: Adb): Promise<ScreenSize | null> {
  const text = await shell(adb, 'wm size').catch(() => '')
  const match =
    text.match(/Override size:\s*(\d+)x(\d+)/) ??
    text.match(/Physical size:\s*(\d+)x(\d+)/)
  if (!match) return null
  return { width: Number(match[1]), height: Number(match[2]) }
}

/**
 * Turn a point on the video frame into phone pixels. The frame can be smaller
 * than the screen, and it turns with the phone, so the axes may swap.
 */
export function toDevicePoint(
  screen: ScreenSize,
  video: ScreenSize,
  x: number,
  y: number,
): { x: number; y: number } {
  const turned = video.width > video.height !== screen.width > screen.height
  const width = turned ? screen.height : screen.width
  const height = turned ? screen.width : screen.height
  return {
    x: Math.round(Math.min(1, Math.max(0, x)) * width),
    y: Math.round(Math.min(1, Math.max(0, y)) * height),
  }
}

export async function tap(adb: Adb, x: number, y: number): Promise<void> {
  await shell(adb, `input tap ${Math.round(x)} ${Math.round(y)}`)
}

export async function swipe(
  adb: Adb,
  from: { x: number; y: number },
  to: { x: number; y: number },
  durationMs: number,
): Promise<void> {
  const ms = Math.round(Math.min(1000, Math.max(100, durationMs)))
  await shell(
    adb,
    `input swipe ${Math.round(from.x)} ${Math.round(from.y)} ${Math.round(to.x)} ${Math.round(to.y)} ${ms}`,
  )
}

export type TouchAction = 'DOWN' | 'MOVE' | 'UP'

/**
 * One finger motion event. A down, some moves and an up draw a live drag on
 * the phone. This needs Android 10 or later.
 */
export async function touch(
  adb: Adb,
  action: TouchAction,
  point: { x: number; y: number },
): Promise<void> {
  await shell(
    adb,
    `input motionevent ${action} ${Math.round(point.x)} ${Math.round(point.y)}`,
  )
}

export async function pressKey(adb: Adb, code: number): Promise<void> {
  await shell(adb, `input keyevent ${code}`)
}

export const KEY_ENTER = 66
export const KEY_DELETE = 67

/** The phone keyboard accepts plain English text only. */
export function typeableText(text: string): boolean {
  return /^[\x20-\x7E]*$/.test(text)
}

/** Quote one argument for `input text`. A space becomes %s. */
export function quoteInputText(text: string): string {
  return `'${text.replace(/ /g, '%s').replace(/'/g, `'\\''`)}'`
}

export async function typeText(adb: Adb, text: string): Promise<void> {
  await shell(adb, `input text ${quoteInputText(text)}`)
}

export const KEYS: { code: number; label: string }[] = [
  { code: 4, label: 'Back' },
  { code: 3, label: 'Home' },
  { code: 187, label: 'Recents' },
  { code: 26, label: 'Power' },
  { code: 25, label: 'Volume -' },
  { code: 24, label: 'Volume +' },
]
