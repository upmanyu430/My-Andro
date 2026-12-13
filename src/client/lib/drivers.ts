/** Driver catalog and the small bits of state this browser can keep. */

export type DriverKind = 'tool' | 'driver'

export type Driver = {
  id: string
  name: string
  vendor: string
  purpose: string
  kind: DriverKind
  /** USB vendor IDs that belong to this maker, used for the "on USB" tag. */
  vendorIds: number[]
  url: string
  steps: string[]
  /** Command the user runs in Windows to confirm the driver answers. */
  verify: string
  /** Which update source the worker can report. */
  source?: 'platformTools' | 'googleUsb'
}

export const DRIVERS: Driver[] = [
  {
    id: 'platform-tools',
    name: 'ADB platform tools',
    vendor: 'Google',
    purpose: 'adb and fastboot commands. Needed for this app and for manual work.',
    kind: 'tool',
    vendorIds: [0x18d1, 0x04e8, 0x05c6, 0x0e8d, 0x2717, 0x2a70, 0x22d9],
    url: 'https://developer.android.com/tools/releases/platform-tools',
    source: 'platformTools',
    steps: [
      'Download the Windows package and unzip it. Keep the folder, for example C:\\platform-tools.',
      'Add that folder to your user PATH, so the commands work in any terminal.',
      'Open PowerShell and run the check command below. You should see a version number.',
      'To reinstall, replace the folder with the new one. Nothing else is needed.',
    ],
    verify: 'adb version',
  },
  {
    id: 'google-usb',
    name: 'Google USB driver (ADB, many makers)',
    vendor: 'Google',
    purpose:
      'ADB interface for Pixel and Nexus, and a fallback for many other phones on Windows.',
    kind: 'driver',
    vendorIds: [0x18d1],
    url: 'https://developer.android.com/studio/run/win-usb',
    source: 'googleUsb',
    steps: [
      'Download the driver package and unzip it to a folder you can find.',
      'Open Device Manager and find the phone. It may sit under “Other devices” with a warning mark.',
      'Right-click the phone → Update driver → Browse my computer → choose the unzipped folder.',
      'Unplug the cable and plug it again. The phone asks for permission; tap Allow.',
      'To reinstall, repeat the same steps. Windows keeps no old copy.',
    ],
    verify: 'pnputil /enum-drivers | findstr /i "winusb android"',
  },
  {
    id: 'google-bootloader',
    name: 'Google bootloader interface',
    vendor: 'Google',
    purpose: 'Fastboot access in bootloader mode. It ships inside the Google USB driver.',
    kind: 'driver',
    vendorIds: [0x18d1],
    url: 'https://developer.android.com/studio/run/win-usb',
    steps: [
      'Install the Google USB driver first. The bootloader interface is part of it.',
      'Turn the phone off, then hold the bootloader keys for your model.',
      'Plug in the cable. Device Manager shows “Android Bootloader Interface”.',
      'Run the check command. The phone serial must appear next to “fastboot”.',
      'To reinstall, update the driver from Device Manager while the phone is in bootloader mode.',
    ],
    verify: 'fastboot devices',
  },
  {
    id: 'samsung',
    name: 'Samsung Mobile USB driver',
    vendor: 'Samsung',
    purpose: 'ADB and file transfer for Galaxy phones. Also covers some older models.',
    kind: 'driver',
    vendorIds: [0x04e8],
    url: 'https://developer.samsung.com/android-usb-driver',
    steps: [
      'Download the Samsung USB driver for Windows and run the installer.',
      'Keep the default settings and let it finish. It may ask to restart.',
      'Plug in the Galaxy phone and set the USB mode to File transfer.',
      'Run the check command. “Samsung” must appear in the list.',
      'To reinstall, run the same installer again. It repairs the current install.',
    ],
    verify: 'pnputil /enum-drivers | findstr /i samsung',
  },
  {
    id: 'qualcomm',
    name: 'Qualcomm HS-USB QDLoader 9008',
    vendor: 'Qualcomm',
    purpose: 'Emergency download mode, used to repair a phone that will not start.',
    kind: 'driver',
    vendorIds: [0x05c6],
    url: 'https://developer.android.com/studio/run/win-usb',
    steps: [
      'Only use this for EDL repair. Normal ADB work does not need it.',
      'Install a Qualcomm USB driver package from your phone maker’s support page.',
      'Put the phone in EDL mode. Device Manager shows a COM port with “QDLoader 9008”.',
      'Run the check command after the port appears.',
      'To reinstall, remove the device in Device Manager, then plug it in again.',
    ],
    verify: 'pnputil /enum-devices /connected | findstr /i "qdloader 9008"',
  },
  {
    id: 'mediatek',
    name: 'MediaTek USB VCOM',
    vendor: 'MediaTek',
    purpose: 'Preloader and VCOM ports for flashing tools on MediaTek phones.',
    kind: 'driver',
    vendorIds: [0x0e8d],
    url: 'https://developer.android.com/studio/run/win-usb',
    steps: [
      'Get the MediaTek VCOM driver from your phone maker or the flashing tool you use.',
      'Disable driver signature enforcement only if the package asks for it. Turn it back on after.',
      'Install the driver, then connect the phone with the battery out or in preloader mode.',
      'Run the check command. “VCOM” or “Preloader” must appear.',
      'To reinstall, use Device Manager → Update driver → browse to the driver folder.',
    ],
    verify: 'pnputil /enum-devices /connected | findstr /i "vcom preloader"',
  },
  {
    id: 'winusb',
    name: 'WinUSB (Zadig, open source)',
    vendor: 'Open source',
    purpose: 'Replaces a broken driver with WinUSB when no maker driver works.',
    kind: 'driver',
    vendorIds: [0x2717, 0x2a70, 0x22d9, 0x0e8d],
    url: 'https://zadig.akeo.ie/',
    steps: [
      'Download Zadig and open it. It needs administrator rights.',
      'Turn on Options → List all devices, then pick the phone’s ADB interface.',
      'Choose WinUSB as the target driver and press “Replace Driver”.',
      'Unplug and plug the cable again, then run the check command.',
      'To reinstall the maker driver later, use Device Manager → Update driver.',
    ],
    verify: 'pnputil /enum-drivers | findstr /i winusb',
  },
]

type UsbManager = {
  getDevices(): Promise<{ vendorId: number }[]>
}

/**
 * Vendor IDs of the phones this browser can see. This is only a count for the
 * "Devices on USB" box; it is not a driver check.
 */
export async function usbVendorIds(): Promise<number[]> {
  const usb = (navigator as unknown as { usb?: UsbManager }).usb
  if (!usb) return []
  try {
    const devices = await usb.getDevices()
    return devices.map((device) => device.vendorId)
  } catch {
    return []
  }
}

/**
 * A PowerShell script the user runs on their computer. It reads the installed
 * driver packages and prints, for each driver in the list above, whether it is
 * installed or not. No administrator rights are needed for the check.
 */
export const DRIVER_CHECK_SCRIPT = `# My Andro - which drivers are installed on this computer
# Paste this into PowerShell and press Enter. No administrator rights needed.

$ErrorActionPreference = 'SilentlyContinue'
$driverText = (pnputil /enum-drivers 2>$null) -join "\n"
$deviceText = (pnputil /enum-devices /connected 2>$null) -join "\n"
$adbPath = (Get-Command adb -ErrorAction SilentlyContinue).Source

function Has-Driver($word) { $driverText -match $word }
function Has-Device($word) { $deviceText -match $word }

$platformInstalled = [bool]$adbPath
$googleInstalled = (Has-Driver 'android' -or Has-Driver 'google')
$samsungInstalled = (Has-Driver 'samsung')
$qualcommInstalled = (Has-Driver 'qualcomm' -or Has-Device '9008|qdloader')
$mediatekInstalled = (Has-Driver 'mediatek' -or Has-Device 'vcom|preloader')
$winusbInstalled = (Has-Driver 'winusb')

$platformNote = if ($platformInstalled) { $adbPath } else { 'adb is not on PATH' }

$rows = @(
  @{ name = 'ADB platform tools (Google)'; installed = $platformInstalled; note = $platformNote }
  @{ name = 'Google USB driver (ADB, many makers)'; installed = $googleInstalled; note = 'package in the Windows driver store' }
  @{ name = 'Google bootloader interface'; installed = $googleInstalled; note = 'part of the Google USB driver' }
  @{ name = 'Samsung Mobile USB driver'; installed = $samsungInstalled; note = 'package in the Windows driver store' }
  @{ name = 'Qualcomm HS-USB QDLoader 9008'; installed = $qualcommInstalled; note = 'package or connected device' }
  @{ name = 'MediaTek USB VCOM'; installed = $mediatekInstalled; note = 'package or connected device' }
  @{ name = 'WinUSB (Zadig, open source)'; installed = $winusbInstalled; note = 'package in the Windows driver store' }
)

Write-Host ''
Write-Host 'My Andro - installed drivers' -ForegroundColor Cyan
Write-Host ('-' * 40)
foreach ($row in $rows) {
  $state = if ($row.installed) { 'Installed' } else { 'Not installed' }
  $color = if ($row.installed) { 'Green' } else { 'Red' }
  Write-Host (('{0,-42} {1}' -f $row.name, $state)) -ForegroundColor $color
  Write-Host ('    ' + $row.note) -ForegroundColor DarkGray
}
Write-Host ('-' * 40)
Write-Host 'A package can be installed even when no phone is plugged in.'
Write-Host 'A "Not installed" row means Windows has no driver package for it.'
`

export type UpdateCheck = {
  checkedAt: string
  platformTools: { version: string; url: string } | null
  googleUsb: { url: string; updated: string | null } | null
}

export async function checkDriverUpdates(): Promise<UpdateCheck> {
  const response = await fetch('/api/drivers/latest')
  if (!response.ok) throw new Error('The update check is offline.')
  return (await response.json()) as UpdateCheck
}

/** A small script the user runs as administrator. A web page cannot do this. */
export const RESTORE_SCRIPT = `# My Andro — create a Windows restore point
# Right-click this file, then choose "Run with PowerShell".
# Windows asks for administrator rights. Say yes.

$ErrorActionPreference = "Stop"
$name = "My Andro driver setup"

try {
    Enable-ComputerRestore -Drive "$env:SystemDrive\\"
} catch {
    Write-Host "System Restore is off. Turn it on in the window that opens."
}

Checkpoint-Computer -Description $name -RestorePointType MODIFY_SETTINGS
Write-Host ""
Write-Host "Restore point created: $name"
Write-Host "Windows keeps at most one restore point per 24 hours."
Start-Process SystemPropertiesProtection.exe
`

export const RESTORE_COMMAND =
  'powershell -NoProfile -Command "Checkpoint-Computer -Description \'My Andro driver setup\' -RestorePointType MODIFY_SETTINGS"'
