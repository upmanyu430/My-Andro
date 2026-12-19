import type { Adb } from '@yume-chan/adb'
import { shell } from './adb'

export type DeviceInfo = {
  model: string
  brand: string
  codename: string
  android: string
  sdk: string
  build: string
  abi: string
  soc: string
  ramGb: number
  storageTotalGb: number
  storageFreeGb: number
  batteryLevel: number | null
  batteryStatus: string
  batteryTempC: number | null
  display: string
  density: string
  refreshRates: number[]
  minRefresh: string
  peakRefresh: string
  uptime: string
}

export function parseProps(text: string): Record<string, string> {
  const props: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const match = line.match(/^\[([^\]]+)\]: \[(.*)\]$/)
    if (match) props[match[1]] = match[2]
  }
  return props
}

export function batteryStatusName(code: string): string {
  switch (code.trim()) {
    case '1':
      return 'Unknown'
    case '2':
      return 'Charging'
    case '3':
      return 'Discharging'
    case '4':
      return 'Not charging'
    case '5':
      return 'Full'
    default:
      return code.trim() || 'Unknown'
  }
}

function gbFromKb(kb: number): number {
  return Math.round((kb / 1024 / 1024) * 10) / 10
}

export async function readDeviceInfo(adb: Adb): Promise<DeviceInfo> {
  const [propsText, batteryText, memText, dfText, sizeText, densityText, uptimeText, refreshText] =
    await Promise.all([
      shell(adb, 'getprop').catch(() => ''),
      shell(adb, 'dumpsys battery').catch(() => ''),
      shell(adb, 'cat /proc/meminfo').catch(() => ''),
      shell(adb, 'df /data').catch(() => ''),
      shell(adb, 'wm size').catch(() => ''),
      shell(adb, 'wm density').catch(() => ''),
      shell(adb, 'cat /proc/uptime').catch(() => ''),
      shell(adb, 'dumpsys display').catch(() => ''),
    ])

  const props = parseProps(propsText)

  const battery: Record<string, string> = {}
  for (const line of batteryText.split('\n')) {
    const match = line.match(/^\s*([a-z_]+):\s*(.+)$/i)
    if (match) battery[match[1]] = match[2]
  }
  const level = Number.parseInt(battery.level ?? '', 10)
  const temp = Number.parseInt(battery.temperature ?? '', 10)

  const memKb = Number.parseInt(
    memText.match(/MemTotal:\s*(\d+)/)?.[1] ?? '',
    10,
  )

  const dfLine = dfText
    .trim()
    .split('\n')
    .filter((line) => /\d/.test(line))
    .pop()
  const dfParts = (dfLine ?? '').trim().split(/\s+/)
  const totalKb = Number.parseInt(dfParts[1] ?? '', 10)
  const freeKb = Number.parseInt(dfParts[3] ?? '', 10)

  const physical = sizeText.match(/Physical size:\s*(\d+x\d+)/)?.[1]
  const override = sizeText.match(/Override size:\s*(\d+x\d+)/)?.[1]
  const display = override
    ? `${override} (native ${physical ?? '?'})`
    : (physical ?? 'Unknown')

  const density = densityText.match(/Physical density:\s*(\d+)/)?.[1]

  const rates = new Set<number>()
  for (const match of refreshText.matchAll(/(\d+(?:\.\d+)?)fps/g)) {
    const value = Math.round(Number.parseFloat(match[1]) * 10) / 10
    if (value >= 20 && value <= 240) rates.add(value)
  }

  const [minRefresh, peakRefresh] = await Promise.all([
    shell(adb, 'settings get system min_refresh_rate').catch(() => 'null'),
    shell(adb, 'settings get system peak_refresh_rate').catch(() => 'null'),
  ])

  const uptimeSeconds = Number.parseFloat(uptimeText.trim().split(/\s+/)[0] ?? '')
  const uptime = Number.isFinite(uptimeSeconds)
    ? `${Math.floor(uptimeSeconds / 3600)} h ${Math.floor((uptimeSeconds % 3600) / 60)} min`
    : 'Unknown'

  return {
    model: props['ro.product.model'] || 'Unknown',
    brand: [props['ro.product.brand'], props['ro.product.manufacturer']]
      .filter(Boolean)
      .join(' / ') || 'Unknown',
    codename: props['ro.product.device'] || 'Unknown',
    android: props['ro.build.version.release'] || 'Unknown',
    sdk: props['ro.build.version.sdk'] || 'Unknown',
    build: props['ro.build.display.id'] || 'Unknown',
    abi: props['ro.product.cpu.abi'] || 'Unknown',
    soc:
      props['ro.soc.model'] ||
      props['ro.board.platform'] ||
      props['ro.hardware'] ||
      'Unknown',
    ramGb: Number.isFinite(memKb) ? gbFromKb(memKb) : 0,
    storageTotalGb: Number.isFinite(totalKb) ? gbFromKb(totalKb) : 0,
    storageFreeGb: Number.isFinite(freeKb) ? gbFromKb(freeKb) : 0,
    batteryLevel: Number.isFinite(level) ? level : null,
    batteryStatus: batteryStatusName(battery.status ?? ''),
    batteryTempC: Number.isFinite(temp) ? temp / 10 : null,
    display,
    density: density ?? 'Unknown',
    refreshRates: [...rates].sort((a, b) => a - b),
    minRefresh: minRefresh.trim(),
    peakRefresh: peakRefresh.trim(),
    uptime,
  }
}

/** Set the phone refresh rate. `null` returns the phone to automatic. */
export async function setRefreshRate(
  adb: Adb,
  hz: number | null,
): Promise<void> {
  const commands =
    hz === null
      ? [
          'settings delete system min_refresh_rate',
          'settings delete system peak_refresh_rate',
        ]
      : [
          `settings put system min_refresh_rate ${hz}`,
          `settings put system peak_refresh_rate ${hz}`,
        ]
  for (const command of commands) await shell(adb, command)
}
