import type { Adb } from '@yume-chan/adb'
import { shell } from './adb'

export type CheckState = 'pass' | 'fail' | 'skip'

export type Check = {
  id: string
  label: string
  state: CheckState
  detail: string
}

const DRIVER_HINTS: [RegExp, string][] = [
  [/google|pixel/i, 'install the Google USB driver for the ADB and bootloader interfaces.'],
  [/samsung/i, 'install the Samsung Mobile USB driver.'],
  [/xiaomi|redmi|poco/i, 'install the Xiaomi USB driver, or use WinUSB with Zadig.'],
  [/oneplus|oppo|realme/i, 'install the maker USB driver, or use WinUSB with Zadig.'],
  [/huawei|honor/i, 'install the HiSuite USB driver.'],
  [/motorola/i, 'install the Motorola USB driver.'],
  [/sony/i, 'install the Sony USB driver.'],
  [/vivo|iqoo/i, 'install the vivo USB driver.'],
  [/mediatek|tecno|infinix|itel/i, 'install the MediaTek VCOM driver if the phone has no ADB interface.'],
  [/nothing/i, 'the Google USB driver usually works for Nothing phones.'],
]

export function driverHintFor(brand: string): string {
  const match = DRIVER_HINTS.find(([pattern]) => pattern.test(brand))
  return match ? match[1] : 'use the Google USB driver first. It covers many makers.'
}

type UsbLike = { getDevices(): Promise<{ vendorId: number }[]> }

/**
 * The six checks that matter, in the order they usually fail. Nothing here
 * changes the phone. The checks only read values.
 */
export async function runConnectionChecks(
  adb: Adb | null,
  webUsb: boolean,
  embedded: boolean,
): Promise<Check[]> {
  const checks: Check[] = [
    {
      id: 'browser',
      label: 'WebUSB in this browser',
      state: webUsb ? 'pass' : 'fail',
      detail: webUsb
        ? 'Chrome or Edge can give the page USB access.'
        : 'Open this page in Chrome or Edge on a computer.',
    },
    {
      id: 'frame',
      label: 'Page is not inside a frame',
      state: embedded ? 'fail' : 'pass',
      detail: embedded
        ? 'A frame blocks the USB prompt. Open the app in its own tab.'
        : 'The page runs in its own tab, so the USB prompt can show.',
    },
  ]

  let allowed = 0
  try {
    const usb = (navigator as unknown as { usb?: UsbLike }).usb
    allowed = usb ? (await usb.getDevices()).length : 0
  } catch {
    allowed = 0
  }
  checks.push({
    id: 'allowed',
    label: 'Phone allowed in this browser',
    state: allowed > 0 ? 'pass' : 'fail',
    detail:
      allowed > 0
        ? `This browser can see ${allowed} USB device${allowed === 1 ? '' : 's'}.`
        : 'No device yet. Press Connect and choose the phone one time.',
  })

  if (!adb) {
    const skipped = [
      ['adb', 'ADB answers on the phone', 'Connect a phone to run this check.'],
      ['debugging', 'USB debugging is on', 'Connect a phone to run this check.'],
      [
        'driver',
        'Driver for this maker',
        'Connect a phone to see the right driver for its maker.',
      ],
    ] as const
    for (const [id, label, detail] of skipped) {
      checks.push({ id, label, state: 'skip', detail })
    }
    return checks
  }

  const echo = await shell(adb, 'echo my-andro-ok').catch(() => '')
  const answered = /my-andro-ok/.test(echo)
  checks.push({
    id: 'adb',
    label: 'ADB answers on the phone',
    state: answered ? 'pass' : 'fail',
    detail: answered
      ? 'The phone answered a shell command.'
      : 'The cable or the phone stopped the session. Unplug and connect again.',
  })

  const debugging = (
    await shell(adb, 'settings get global adb_enabled').catch(() => '')
  ).trim()
  checks.push({
    id: 'debugging',
    label: 'USB debugging is on',
    state: debugging === '1' ? 'pass' : 'fail',
    detail:
      debugging === '1'
        ? 'Developer options still allow ADB.'
        : 'Turn on USB debugging in Developer options.',
  })

  const brand = (
    await shell(adb, 'getprop ro.product.manufacturer').catch(() => '')
  ).trim()
  checks.push({
    id: 'driver',
    label: 'Driver for this maker',
    state: 'skip',
    detail: `${brand || 'This maker'}: ${driverHintFor(brand)}`,
  })

  return checks
}
