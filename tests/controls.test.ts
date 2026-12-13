import { expect, test } from 'bun:test'
import { toDevicePoint } from '../src/client/lib/controls'

const portrait = { width: 1440, height: 3120 }
const portraitVideo = { width: 360, height: 780 }
const landscapeVideo = { width: 780, height: 360 }

test('a tap in the middle lands in the middle of the phone', () => {
  expect(toDevicePoint(portrait, portraitVideo, 0.5, 0.5)).toEqual({
    x: 720,
    y: 1560,
  })
})

test('a tap scales from the video size to the full screen', () => {
  expect(toDevicePoint(portrait, portraitVideo, 0.25, 0.75)).toEqual({
    x: 360,
    y: 2340,
  })
})

test('a turned phone swaps the axes', () => {
  expect(toDevicePoint(portrait, landscapeVideo, 0.5, 0.5)).toEqual({
    x: 1560,
    y: 720,
  })
  expect(toDevicePoint(portrait, landscapeVideo, 1, 0)).toEqual({
    x: 3120,
    y: 0,
  })
})

test('a point outside the picture is clamped to the screen', () => {
  expect(toDevicePoint(portrait, portraitVideo, -0.5, 1.4)).toEqual({
    x: 0,
    y: 3120,
  })
})
