import type { Adb } from '@yume-chan/adb'
import { useRef, useState } from 'react'
import { installApk, type InstallResult } from '../lib/apk'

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

function formatSize(bytes: number) {
  if (!bytes) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}

const stateLabel: Record<Job['state'], string> = {
  wait: 'Waiting',
  push: 'Sending',
  install: 'Installing',
  done: 'Installed',
  fail: 'Failed',
}

export function ApkTab({ adb }: Props) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [over, setOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const busy = jobs.some((job) => job.state === 'push' || job.state === 'install')
  const done = jobs.filter((job) => job.state === 'done').length

  function update(name: string, patch: Partial<Job>) {
    setJobs((previous) =>
      previous.map((job) => (job.name === name ? { ...job, ...patch } : job)),
    )
  }

  async function install(files: File[]) {
    const apks = files.filter((file) => file.name.toLowerCase().endsWith('.apk'))
    if (!apks.length) {
      setJobs((previous) => [
        {
          name: 'No .apk file found',
          size: 0,
          ratio: 0,
          state: 'fail',
          output: 'Drop a file that ends with .apk.',
        },
        ...previous,
      ])
      return
    }
    for (const file of apks) {
      setJobs((previous) => [
        { name: file.name, size: file.size, ratio: 0, state: 'push', output: '' },
        ...previous,
      ])
      try {
        const result: InstallResult = await installApk(adb, file, (ratio) =>
          update(file.name, { ratio }),
        )
        update(file.name, {
          state: result.ok ? 'done' : 'fail',
          ratio: 1,
          output: result.output,
        })
      } catch (error) {
        update(file.name, {
          state: 'fail',
          output:
            error instanceof Error ? error.message : 'The install failed.',
        })
      }
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Side load</p>
        <h1>Install an APK</h1>
        <p className="lede">
          Drop one or more .apk files here. The file goes to{' '}
          <code>/data/local/tmp</code>, installs with <code>pm install -r</code>,
          then the copy is deleted.
        </p>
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
          void install([...event.dataTransfer.files])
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
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 16V4m0 0 4 4m-4-4L8 8" />
            <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        </span>
        <strong>Drop APK files</strong>
        <span>
          or click to choose a file · <kbd>multiple</kbd> files work
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".apk,application/vnd.android.package-archive"
        multiple
        hidden
        onChange={(event) => {
          void install([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />

      {busy && (
        <p className="notice">
          Working. Keep the phone connected and the tab open until the install
          ends.
        </p>
      )}

      {!!jobs.length && (
        <section className="card">
          <div className="card-head">
            <h2>Install queue</h2>
            <span className="chip">
              {done} of {jobs.length} installed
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
    </div>
  )
}
