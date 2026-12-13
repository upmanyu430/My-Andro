import type { Adb } from '@yume-chan/adb'
import { useRef, useState } from 'react'
import { installApk, type InstallResult } from '../lib/apk'
import { saveBlob } from '../lib/download'
import type { RemoteEntry } from '../lib/files'
import {
  formatBytes,
  joinPath,
  listDirectory,
  pullFile,
  pushFile,
  remotePathFor,
} from '../lib/files'
import { shell } from '../lib/adb'

type Props = {
  adb: Adb
}

type Job = {
  name: string
  size: number
  ratio: number
  state: 'wait' | 'push' | 'install' | 'done' | 'fail'
  output: string
}

const stateLabel: Record<Job['state'], string> = {
  wait: 'Waiting',
  push: 'Sending',
  install: 'Installing',
  done: 'Done',
  fail: 'Failed',
}

function formatSize(bytes: number) {
  if (!bytes) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}

const DOWNLOAD_FOLDER = '/sdcard/Download'

export function FilesTab({ adb }: Props) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [over, setOver] = useState(false)
  const [entries, setEntries] = useState<RemoteEntry[]>([])
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [path, setPath] = useState(DOWNLOAD_FOLDER)
  const inputRef = useRef<HTMLInputElement>(null)

  const running = jobs.some((job) => job.state === 'push' || job.state === 'install')
  const done = jobs.filter((job) => job.state === 'done').length

  function update(name: string, patch: Partial<Job>) {
    setJobs((previous) =>
      previous.map((job) => (job.name === name ? { ...job, ...patch } : job)),
    )
  }

  async function send(files: File[]) {
    if (!files.length) return
    setError('')
    setMessage('')
    for (const file of files) {
      setJobs((previous) => [
        { name: file.name, size: file.size, ratio: 0, state: 'push', output: '' },
        ...previous,
      ])
      try {
        if (file.name.toLowerCase().endsWith('.apk')) {
          update(file.name, { state: 'install', ratio: 0 })
          const result: InstallResult = await installApk(adb, file, (ratio) =>
            update(file.name, { ratio }),
          )
          update(file.name, {
            state: result.ok ? 'done' : 'fail',
            ratio: 1,
            output: result.output,
          })
        } else {
          const remote = remotePathFor(DOWNLOAD_FOLDER, file.name)
          await pushFile(adb, file, remote, (ratio) => update(file.name, { ratio }))
          await shell(
            adb,
            `am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://${remote}`,
          ).catch(() => '')
          update(file.name, {
            state: 'done',
            ratio: 1,
            output: `Saved to ${remote}`,
          })
        }
      } catch (e) {
        update(file.name, {
          state: 'fail',
          output: e instanceof Error ? e.message : 'The transfer failed.',
        })
      }
    }
    setMessage(
      `${files.length} file${files.length === 1 ? '' : 's'} processed.`,
    )
  }

  async function readFolder(target: string) {
    setReading(true)
    setError('')
    try {
      setEntries(await listDirectory(adb, target))
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : `Could not read ${target}. Check the folder name.`,
      )
      setEntries([])
    } finally {
      setReading(false)
    }
  }

  async function save(entry: RemoteEntry) {
    setBusy(entry.name)
    setError('')
    try {
      const blob = await pullFile(adb, joinPath(path, entry.name))
      saveBlob(blob, entry.name)
      setMessage(`Saved ${entry.name} (${formatBytes(blob.size)}).`)
    } catch (e) {
      setError(
        e instanceof Error ? e.message : `${entry.name}: the copy failed.`,
      )
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Files</p>
        <h1>File transfer and install</h1>
        <p className="lede">
          Drop APK files to install them, or drop photos, .zip, .mp4 and
          documents to send them to <code>{DOWNLOAD_FOLDER}</code>. The phone
          must stay unlocked for the copy.
        </p>
      </div>

      {error && <p className="error">{error}</p>}
      {message && <p className="notice">{message}</p>}

      <div
        className={`dropzone ${over ? 'over' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          void send([...event.dataTransfer.files])
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
        }}
      >
        <span className="dz-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 16V4m0 0 4 4m-4-4L8 8" />
            <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        </span>
        <strong>Drop files here</strong>
        <span>or click to choose files · APKs install, other files are sent</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          void send([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />

      {running && (
        <p className="notice">Working. Keep the phone connected until it ends.</p>
      )}

      {!!jobs.length && (
        <section className="card">
          <div className="card-head">
            <h2>Transfer queue</h2>
            <span className="chip">
              {done} of {jobs.length} done
            </span>
          </div>
          <div className="list">
            {jobs.map((job, index) => (
              <div className="list-row" key={`${job.name}-${index}`}>
                <div className="row-main">
                  <span className="pkg">{job.name}</span>
                  <span className="pkg-sub">
                    {formatSize(job.size)}
                    {job.size ? ' · ' : ''}
                    {job.state === 'push'
                      ? `${Math.round(job.ratio * 100)}% sent`
                      : stateLabel[job.state]}
                  </span>
                  {(job.state === 'push' || job.state === 'install') && (
                    <div className="progress">
                      <i style={{ width: `${Math.round(job.ratio * 100)}%` }} />
                    </div>
                  )}
                  {job.output && <p className="pkg-sub">{job.output}</p>}
                </div>
                <span
                  className={`chip ${
                    job.state === 'done'
                      ? 'chip--accent'
                      : job.state === 'fail'
                        ? 'chip--danger'
                        : ''
                  }`}
                >
                  {stateLabel[job.state]}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Files on the phone</h2>
            <p className="card-note">
              Type a folder, then read it. Save copies one file at a time.
            </p>
          </div>
          <span className="chip">
            {entries.length} item{entries.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="field-row">
          <input
            type="text"
            value={path}
            spellCheck={false}
            onChange={(event) => setPath(event.target.value)}
            placeholder="/sdcard/Download"
          />
          <button
            className="btn"
            disabled={reading || !path.trim()}
            onClick={() => void readFolder(path)}
          >
            {reading ? 'Reading…' : 'Read folder'}
          </button>
        </div>

        <div className="list scroll-list">
          {entries.map((entry) => (
            <div className="list-row" key={entry.name}>
              <div className="row-main">
                <span className="pkg">{entry.name}</span>
                <span className="pkg-sub">
                  {entry.directory ? 'Folder' : formatBytes(entry.size)}
                </span>
              </div>
              {entry.directory ? (
                <button
                  className="btn btn--sm"
                  onClick={() => {
                    const next = joinPath(path, entry.name)
                    setPath(next)
                    void readFolder(next)
                  }}
                >
                  Open
                </button>
              ) : (
                <button
                  className="btn btn--sm"
                  disabled={Boolean(busy)}
                  onClick={() => void save(entry)}
                >
                  {busy === entry.name ? 'Saving…' : 'Save'}
                </button>
              )}
            </div>
          ))}
          {!entries.length && (
            <div className="empty">
              {reading ? 'Reading the folder…' : 'No list yet. Press “Read folder”.'}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}