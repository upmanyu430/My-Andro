import type { Adb } from '@yume-chan/adb'
import { assertPackageName, shell } from './adb'

export type Safety = 'core' | 'check' | 'bloat'

export type AppEntry = {
  package: string
  apkPath: string
  system: boolean
  disabled: boolean
  safety: Safety
}

const CORE = new Set([
  'android',
  'com.android.settings',
  'com.android.systemui',
  'com.android.phone',
  'com.android.shell',
  'com.android.bluetooth',
  'com.android.telecom',
  'com.android.providers.telephony',
  'com.android.providers.contacts',
  'com.android.providers.media',
  'com.android.providers.downloads',
  'com.android.providers.settings',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.google.android.gms',
  'com.google.android.gsf',
  'com.google.android.webview',
  'com.android.webview',
  'com.google.android.packageinstaller',
  'com.android.packageinstaller',
  'com.google.android.networkstack',
  'com.android.networkstack',
  'com.google.android.captivemedia',
  'com.android.captiveportallogin',
  'com.android.emergency',
])

const CORE_PREFIXES = [
  'com.android.internal',
  'com.android.server',
  'com.android.providers.',
  'com.qualcomm.',
  'com.google.android.gms.',
]

const LAUNCHER = [
  'launcher',
  'nexuslauncher',
  'lawnchair',
  'quickstep',
  'home',
]

const BLOAT_PATTERNS = [
  /^com\.facebook\./,
  /^com\.microsoft\./,
  /^com\.amazon\./,
  /^com\.netflix\./,
  /^com\.spotify\./,
  /^com\.linkedin\./,
  /^com\.twitter\./,
  /^com\.snapchat\./,
  /^com\.google\.android\.apps\.(youtube|music|videos|photos|tachyon|duo|messaging|docs|drive|keep|calendar|maps|news|podcasts|books|wellbeing)/,
  /^com\.google\.android\.(youtube|music|videos|talk|feedback|apps\.tachyon)/,
  /^com\.google\.android\.apps\.nexuslauncher$/, // handled as core below
  /^com\.samsung\.android\.bixby/,
  /^com\.samsung\.android\.app\.(facebook|bixby)/,
  /^com\.miui\.(market|video|music|mipicks|newhome|daemon)/,
  /^com\.xiaomi\.(market|video|music)/,
  /^com\.coloros\./,
  /^com\.oppo\.(market|music|video)/,
  /^com\.vivo\.(store|video)/,
  /^com\.transsion\./,
  /^com\.opera\./,
  /^com\.booking$/,
  /^com\.tripadvisor\./,
]

export function safetyOf(packageName: string, isSystem: boolean): Safety {
  if (CORE.has(packageName)) return 'core'
  if (CORE_PREFIXES.some((prefix) => packageName.startsWith(prefix)))
    return 'core'
  if (
    isSystem &&
    LAUNCHER.some((word) => packageName.toLowerCase().includes(word))
  )
    return 'core'
  // The active launcher, keyboard and Play Store break the phone if removed.
  if (packageName === 'com.android.vending') return 'core'
  if (BLOAT_PATTERNS.some((pattern) => pattern.test(packageName))) return 'bloat'
  return 'check'
}

function parsePaths(text: string): { package: string; apkPath: string }[] {
  const entries: { package: string; apkPath: string }[] = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('package:')) continue
    const body = trimmed.slice('package:'.length)
    // APK paths can contain '=' (for example in install directory names),
    // so the package name is the part after the last '='.
    const parts = body.split('=')
    const packageName = parts.pop()?.trim() ?? ''
    const apkPath = parts.join('=').trim()
    if (packageName) entries.push({ package: packageName, apkPath })
  }
  return entries
}

function parseNames(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('package:'))
    .map((line) => line.slice('package:'.length).trim())
    .filter(Boolean)
}

export async function listPackages(adb: Adb): Promise<AppEntry[]> {
  const [systemText, userText, disabledText] = await Promise.all([
    shell(adb, 'pm list packages -s -f').catch(() => ''),
    shell(adb, 'pm list packages -3 -f').catch(() => ''),
    shell(adb, 'pm list packages -d').catch(() => ''),
  ])
  const disabled = new Set(parseNames(disabledText))
  const merged = new Map<string, AppEntry>()

  for (const entry of parsePaths(userText)) {
    merged.set(entry.package, {
      package: entry.package,
      apkPath: entry.apkPath,
      system: false,
      disabled: disabled.has(entry.package),
      safety: safetyOf(entry.package, false),
    })
  }
  for (const entry of parsePaths(systemText)) {
    merged.set(entry.package, {
      package: entry.package,
      apkPath: entry.apkPath,
      system: true,
      disabled: disabled.has(entry.package),
      safety: safetyOf(entry.package, true),
    })
  }

  const order: Record<Safety, number> = { bloat: 0, check: 1, core: 2 }
  return [...merged.values()].sort(
    (a, b) =>
      order[a.safety] - order[b.safety] || a.package.localeCompare(b.package),
  )
}

export async function removePackage(adb: Adb, packageName: string): Promise<string> {
  return shell(adb, `pm uninstall --user 0 ${assertPackageName(packageName)}`)
}

export async function disablePackage(adb: Adb, packageName: string): Promise<string> {
  return shell(adb, `pm disable-user --user 0 ${assertPackageName(packageName)}`)
}

/** Undo either kind of change: put the app back, and turn it on again. */
export async function restorePackage(adb: Adb, packageName: string): Promise<string> {
  const name = assertPackageName(packageName)
  const install = await shell(adb, `cmd package install-existing ${name}`)
  const enable = await shell(adb, `pm enable ${name}`)
  return `${install}\n${enable}`.trim()
}

export function restoreWorked(output: string): boolean {
  return /Success|installed for user|enabled/i.test(output)
}

export type Removal = { package: string; at: number }

const logKey = (serial: string) => `droid-deck.removed.${serial}`

export function removedLog(serial: string): Removal[] {
  try {
    const raw = localStorage.getItem(logKey(serial))
    return raw ? (JSON.parse(raw) as Removal[]) : []
  } catch {
    return []
  }
}

export function addRemoval(serial: string, packageName: string): void {
  const entries = removedLog(serial).filter((item) => item.package !== packageName)
  entries.unshift({ package: packageName, at: Date.now() })
  localStorage.setItem(logKey(serial), JSON.stringify(entries.slice(0, 500)))
}

export function dropRemoval(serial: string, packageName: string): void {
  const entries = removedLog(serial).filter((item) => item.package !== packageName)
  localStorage.setItem(logKey(serial), JSON.stringify(entries))
}
