import { Adb, AdbDaemonTransport } from '@yume-chan/adb'
import AdbWebCredentialStore from '@yume-chan/adb-credential-web'
import { AdbDaemonWebUsbDeviceManager } from '@yume-chan/adb-daemon-webusb'

export type ConnectedDevice = {
  adb: Adb
  serial: string
  name: string
}

export function webUsbAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'usb' in navigator &&
    Boolean(AdbDaemonWebUsbDeviceManager.BROWSER)
  )
}

/** Ask the browser for a USB device, then open an ADB session on it. */
export async function connectDevice(): Promise<ConnectedDevice> {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER
  if (!manager) {
    throw new Error(
      'This browser has no WebUSB. Use Chrome or Edge on a computer.',
    )
  }
  const device = await manager.requestDevice()
  if (!device) throw new Error('No phone was selected.')

  const connection = await device.connect()
  const transport = await AdbDaemonTransport.authenticate({
    serial: device.serial,
    connection,
    credentialStore: new AdbWebCredentialStore('My Andro'),
  })
  const adb = new Adb(transport)
  // Read the product name straight from the phone, not the USB descriptor.
  const model = await shell(adb, 'getprop ro.product.model').catch(() => '')
  return {
    adb,
    serial: device.serial,
    name: model.trim() || device.name || device.serial,
  }
}

/** Run one command on the phone and return its text output. */
export function shell(adb: Adb, command: string): Promise<string> {
  return adb.subprocess.noneProtocol.spawnWaitText(command)
}

/** Same as shell, but refuses package names with shell characters. */
export function assertPackageName(name: string): string {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.]*$/.test(name)) {
    throw new Error(`"${name}" is not a valid package name.`)
  }
  return name
}
