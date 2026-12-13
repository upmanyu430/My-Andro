import type { Adb } from '@yume-chan/adb'

export type RemoteEntry = {
  name: string
  size: number
  directory: boolean
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

/** A file as a stream, in chunks, so a big file does not fill memory. */
export function fileStream(file: File, onProgress: (ratio: number) => void) {
  let offset = 0
  const chunkSize = 512 * 1024
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (offset >= file.size) {
        controller.close()
        return
      }
      const end = Math.min(offset + chunkSize, file.size)
      const buffer = await file.slice(offset, end).arrayBuffer()
      offset = end
      onProgress(file.size ? offset / file.size : 1)
      controller.enqueue(new Uint8Array(buffer))
    },
  })
}

/** Copy one file from the computer to the phone. */
export async function pushFile(
  adb: Adb,
  file: File,
  remotePath: string,
  onProgress: (ratio: number) => void,
): Promise<void> {
  const sync = await adb.sync()
  try {
    await sync.write({
      filename: remotePath,
      // The ADB sync writer only reads from the stream, so a web stream works.
      file: fileStream(file, onProgress) as never,
    })
  } finally {
    await sync.dispose()
  }
}

/** Read one file from the phone into memory. */
export async function pullFile(adb: Adb, remotePath: string): Promise<Blob> {
  const sync = await adb.sync()
  try {
    const stream = sync.read(remotePath)
    return await new Response(stream as unknown as ReadableStream<Uint8Array>).blob()
  } finally {
    await sync.dispose()
  }
}

export async function listDirectory(adb: Adb, path: string): Promise<RemoteEntry[]> {
  const sync = await adb.sync()
  try {
    const entries = await sync.readdir(path)
    return entries
      .filter((entry) => entry.name !== '.' && entry.name !== '..')
      .map((entry) => ({
        name: entry.name,
        size: Number(entry.size),
        directory: (Number(entry.mode) & 0o170000) === 0o040000,
      }))
      .sort(
        (a, b) =>
          Number(b.directory) - Number(a.directory) ||
          a.name.localeCompare(b.name),
      )
  } finally {
    await sync.dispose()
  }
}

export function joinPath(folder: string, name: string): string {
  return `${folder.replace(/\/+$/, '')}/${name}`
}

/** Keep the file name clean, and always land inside one folder. */
export function remotePathFor(folder: string, fileName: string): string {
  const cleaned = fileName.replace(/[^A-Za-z0-9._ -]/g, '_').trim()
  return joinPath(folder, cleaned || 'file')
}
