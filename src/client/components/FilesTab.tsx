import type { Adb } from '@yume-chan/adb'
import { useRef, useState } from 'react'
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

type Props = {
  adb: Adb
}

const DOWNLOAD_FOLDER = '/sdcard/Download'

export function FilesTab({ adb }: Props) {
  const [files, setFiles] = useState<File[]>([])
  const [over, setOver] = useState(false)
  const [progress, setProgress] = useState(0)
  const [sending, setSending] = useState(false)
  const [path, setPath] = useState(DOWNLOAD_FOLDER)
  const [entries, setEntries] = useState<RemoteEntry[]>([])
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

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

  async function send() {
    if (!files.length) return
    setSending(true)
    setError('')
    setMessage('')
    let sent = 0
    for (const file of files) {
      try {
        setMessage(`Sending ${file.name}…`)
        await pushFile(
          adb,
          file,
          remotePathFor(DOWNLOAD_FOLDER, file.name),
          setProgress,
        )
        sent += 1
      } catch (e) {
        setError(
          e instanceof Error
            ? `${file.name}: ${e.message}`
            : `${file.name}: the send failed.`,
        )
      }
    }
    setSending(false)
    setProgress(0)
    setFiles([])
    setMessage(`${sent} of ${files.length} file${files.length === 1 ? '' : 's'} sent to ${DOWNLOAD_FOLDER}.`)
    if (sent) {
      setPath(DOWNLOAD_FOLDER)
      await readFolder(DOWNLOAD_FOLDER)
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
        <h1>File transfer</h1>
        <p className="lede">
          Send files to the phone, and save files from it to this computer. The
          phone must stay unlocked for the copy.
        </p>
      </div>

      {error && <p className="error">{error}</p>}
      {message && <p className="notice">{message}</p>}

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Send to the phone</h2>
            <p className="card-note">
              Files land in <code>{DOWNLOAD_FOLDER}</code>, so the phone shows
              them in the Files app.
            </p>
          </div>
          <span className="chip">{files.length} chosen</span>
        </div>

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
            setFiles([...event.dataTransfer.files])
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
          <span>or click to choose files</span>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            setFiles([...(event.target.files ?? [])])
            event.target.value = ''
          }}
        />

        {files.length > 0 && (
          <div className="field-row">
            <button className="btn btn--primary" disabled={sending} onClick={() => void send()}>
              {sending ? 'Sending…' : `Send ${files.length} file${files.length === 1 ? '' : 's'}`}
            </button>
            <button
              className="btn btn--ghost"
              disabled={sending}
              onClick={() => setFiles([])}
            >
              Clear
            </button>
            <span className="pkg-sub">
              {files.map((file) => file.name).join(', ')}
            </span>
          </div>
        )}

        {sending && (
          <div className="progress">
            <i style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
      </section>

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
