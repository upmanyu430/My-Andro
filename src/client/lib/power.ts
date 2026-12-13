import type { Adb } from '@yume-chan/adb'
import { shell } from './adb'

export type BatteryTelemetry = {
  level: number | null
  status: string
  health: string
  temperatureC: number | null
  voltageMv: number | null
  currentMa: number | null
  chargeMah: number | null
  plugged: string
}

export type SocTelemetry = {
  model: string
  platform: string
  hardware: string
  cpuFreqKhz: number | null
  maxCpuFreqKhz: number | null
  thermalC: number | null
}

export type PowerTelemetry = {
  battery: BatteryTelemetry
  soc: SocTelemetry
  checkedAt: string
}

function batteryStatusName(code: string): string {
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

function batteryHealthName(code: string): string {
  switch (code.trim()) {
    case '1':
      return 'Unknown'
    case '2':
      return 'Good'
    case '3':
      return 'Overheat'
    case '4':
      return 'Dead'
    case '5':
      return 'Over voltage'
    case '6':
      return 'Unspecified failure'
    case '7':
      return 'Cold'
    default:
      return code.trim() || 'Unknown'
  }
}

function numberOrNull(value: string | undefined): number | null {
  if (!value) return null
  const number = Number.parseInt(value, 10)
  return Number.isFinite(number) ? number : null
}

function parseBattery(text: string): BatteryTelemetry {
  const fields: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*([A-Za-z][A-Za-z _-]*?):\s*(.+)$/)
    if (match) fields[match[1].trim().toLowerCase()] = match[2].trim()
  }

  const level = numberOrNull(fields.level)
  const temp = numberOrNull(fields.temperature)
  const voltage = numberOrNull(fields.voltage)
  const current = numberOrNull(fields['current now'])
  const charge = numberOrNull(fields['charge counter'])
  const ac = fields['ac powered'] === 'true'
  const usb = fields['usb powered'] === 'true'
  const wireless = fields['wireless powered'] === 'true'
  const plugged =
    ac || usb || wireless
      ? [ac && 'AC', usb && 'USB', wireless && 'Wireless'].filter(Boolean).join(', ')
      : 'Not plugged'

  return {
    level,
    status: batteryStatusName(fields.status ?? ''),
    health: batteryHealthName(fields.health ?? ''),
    temperatureC: temp === null ? null : temp / 10,
    voltageMv: voltage,
    currentMa: current,
    chargeMah: charge === null ? null : Math.round(charge / 1000),
    plugged,
  }
}

function parseProps(text: string): Record<string, string> {
  const props: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const match = line.match(/^\[([^\]]+)\]: \[(.*)\]$/)
    if (match) props[match[1]] = match[2]
  }
  return props
}

function firstNumber(text: string): number | null {
  const match = text.match(/(\d+)/)
  if (!match) return null
  const number = Number.parseInt(match[1], 10)
  return Number.isFinite(number) ? number : null
}

export async function readPowerTelemetry(adb: Adb): Promise<PowerTelemetry> {
  const [batteryText, propsText, cpuText, maxCpuText, thermalText] = await Promise.all([
    shell(adb, 'dumpsys battery').catch(() => ''),
    shell(adb, 'getprop').catch(() => ''),
    shell(adb, 'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq').catch(() => ''),
    shell(adb, 'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_max_freq').catch(() => ''),
    shell(adb, 'cat /sys/class/thermal/thermal_zone0/temp').catch(() => ''),
  ])

  const props = parseProps(propsText)
  const cpuFreq = firstNumber(cpuText)
  const maxCpuFreq = firstNumber(maxCpuText)
  const thermal = firstNumber(thermalText)

  return {
    battery: parseBattery(batteryText),
    soc: {
      model:
        props['ro.soc.model'] ||
        props['ro.board.platform'] ||
        props['ro.hardware'] ||
        'Unknown',
      platform: props['ro.board.platform'] || 'Unknown',
      hardware: props['ro.hardware'] || 'Unknown',
      cpuFreqKhz: cpuFreq,
      maxCpuFreqKhz: maxCpuFreq,
      thermalC: thermal === null ? null : thermal / 1000,
    },
    checkedAt: new Date().toISOString(),
  }
}