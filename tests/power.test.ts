import { expect, test } from 'bun:test'
import { normalizeCurrentMa, parseBattery } from '../src/client/lib/power'
import { safetyOf } from '../src/client/lib/packages'

test('normalizeCurrentMa converts microamps to milliamps', () => {
  expect(normalizeCurrentMa(null)).toBeNull()
  expect(normalizeCurrentMa(450)).toBe(450)
  expect(normalizeCurrentMa(-1200)).toBe(-1200)
  expect(normalizeCurrentMa(1_850_000)).toBe(1850)
  expect(normalizeCurrentMa(-2_400_000)).toBe(-2400)
})

test('parseBattery extracts telemetry fields accurately', () => {
  const sample = `
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  status: 2
  health: 2
  level: 82
  voltage: 4215
  temperature: 312
  current now: 1500000
  charge counter: 4100000
`
  expect(parseBattery(sample)).toEqual({
    level: 82,
    status: 'Charging',
    health: 'Good',
    temperatureC: 31.2,
    voltageMv: 4215,
    currentMa: 1500,
    chargeMah: 4100,
    plugged: 'USB',
  })
})

test('safetyOf always protects Pixel Launcher as core', () => {
  expect(safetyOf('com.google.android.apps.nexuslauncher', true)).toBe('core')
  expect(safetyOf('com.google.android.apps.nexuslauncher', false)).toBe('core')
  expect(safetyOf('com.facebook.katana', true)).toBe('bloat')
})
