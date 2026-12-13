import type { Adb } from '@yume-chan/adb'
import { shell } from './adb'
import { pushFile } from './files'

export type InstallResult = {
  file: string
  ok: boolean
  output: string
}

const REMOTE_DIR = '/data/local/tmp'

function safeRemoteName(fileName: string): string {
  const cleaned = fileName.replace(/[^A-Za-z0-9._-]/g, '_')
  return cleaned.toLowerCase().endsWith('.apk') ? cleaned : `${cleaned}.apk`
}

/** Push one APK to the phone, install it, then remove the copy. */
export async function installApk(
  adb: Adb,
  file: File,
  onProgress: (ratio: number) => void,
): Promise<InstallResult> {
  const remote = `${REMOTE_DIR}/${Date.now()}-${safeRemoteName(file.name)}`
  await pushFile(adb, file, remote, onProgress)

  const output = await shell(adb, `pm install -r -t ${remote}`)
  await adb.rm(remote).catch(() => '')
  return {
    file: file.name,
    ok: /Success/i.test(output),
    output: output.trim() || 'No output from the phone.',
  }
}
