import type { Adb } from '@yume-chan/adb'
import { useMemo, useState } from 'react'
import { PRESETS, knownApp } from '../lib/bloat'
import { saveBlob } from '../lib/download'
import { pullFile } from '../lib/files'
import type { AppEntry, Safety } from '../lib/packages'
import {
  addRemoval,
  disablePackage,
  dropRemoval,
  removePackage,
  removedLog,
  restorePackage,
  restoreWorked,
} from '../lib/packages'

type Props = {
  adb: Adb
  serial: string
  apps: AppEntry[]
  onApps: (apps: AppEntry[]) => void
  onLoad: () => Promise<void>
  loading: boolean
}

type Mode = 'uninstall' | 'disable'

const safetyLabel: Record<Safety, string> = {
  core: 'Protected',
  check: 'Check first',
  bloat: 'Safe pick',
}

const safetyChip: Record<Safety, string> = {
  core: 'chip chip--danger',
  check: 'chip chip--warn',
  bloat: 'chip chip--accent',
}

export function DebloatTab({ adb, serial, apps, onApps, onLoad, loading }: Props) {
  const [query, setQuery] = useState('')
  const [onlySystem, setOnlySystem] = useState(true)
  const [showCore, setShowCore] = useState(false)
  const [preset, setPreset] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('uninstall')
  const [backup, setBackup] = useState(true)
  const [busy, setBusy] = useState('')
  const [batch, setBatch] = useState<{ done: number; total: number; label: string } | null>(null)
  const [log, setLog] = useState(() => removedLog(serial))
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const presets = useMemo(
    () =>
      PRESETS.map((item) => ({
        ...item,
        count: apps.filter((app) => item.test(app.package)).length,
      })).filter((item) => item.count > 0),
    [apps],
  )

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const active = preset ? PRESETS.find((item) => item.id === preset) : null
    return apps.filter((app) => {
      if (onlySystem && !app.system) return false
      if (!showCore && app.safety === 'core') return false
      if (active && !active.test(app.package)) return false
      if (!needle) return true
      const known = knownApp(app.package)
      return (
        app.package.toLowerCase().includes(needle) ||
        displayName(app.package).toLowerCase().includes(needle) ||
        (known ? known.name.toLowerCase().includes(needle) : false)
      )
    })
  }, [apps, onlySystem, showCore, preset, query])

  const removable = apps.filter((app) => app.safety !== 'core').length
  const batchTargets = visible.filter((app) => app.safety === 'bloat')
  const working = Boolean(batch || busy)

  function humanizePackageName(packageName: string) {
    const last = packageName.split('.').pop() ?? packageName
    return last
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim()
      .replace(/^\w/, (char) => char.toUpperCase())
  }

  function displayName(packageName: string) {
    return knownApp(packageName)?.name ?? humanizePackageName(packageName)
  }

  function refreshLog() {
    setLog(removedLog(serial))
  }

  /** One change on the phone, with the backup and the undo note. */
  async function applyOne(
    app: AppEntry,
    quiet: boolean,
  ): Promise<'removed' | 'disabled' | false> {
    setBusy(app.package)
    if (!quiet) {
      setError('')
      setMessage('')
    }
    try {
      if (mode === 'disable') {
        const output = await disablePackage(adb, app.package)
        if (!/disabled/i.test(output)) {
          setError(`${app.package}: ${output.trim() || 'the phone refused.'}`)
          return false
        }
        addRemoval(serial, app.package)
        refreshLog()
        if (!quiet) setMessage(`Turned off ${displayName(app.package)}.`)
        return 'disabled'
      }

      if (backup) {
        if (!quiet) setMessage(`Saving ${app.package}.apk…`)
        const blob = await pullFile(adb, app.apkPath)
        if (!blob.size) throw new Error('The phone returned an empty app file.')
        saveBlob(blob, `${app.package}.apk`)
      }

      const output = await removePackage(adb, app.package)
      if (!/Success/i.test(output)) {
        // Some system apps cannot be removed. Fall back to disabling them,
        // so the app stops running for the user.
        try {
          const disableOutput = await disablePackage(adb, app.package)
          if (/disabled/i.test(disableOutput)) {
            addRemoval(serial, app.package)
            refreshLog()
            if (!quiet)
              setMessage(
                `Could not remove ${displayName(app.package)}; turned it off instead.`,
              )
            return 'disabled'
          }
        } catch {
          // Fall through to the error below.
        }
        setError(`${app.package}: ${output.trim() || 'the phone refused.'}`)
        return false
      }
      addRemoval(serial, app.package)
      refreshLog()
      if (!quiet) setMessage(`Removed ${displayName(app.package)}.`)
      return 'removed'
    } catch (e) {
      if (mode === 'uninstall') {
        try {
          const disableOutput = await disablePackage(adb, app.package)
          if (/disabled/i.test(disableOutput)) {
            addRemoval(serial, app.package)
            refreshLog()
            if (!quiet)
              setMessage(
                `Could not remove ${displayName(app.package)}; turned it off instead.`,
              )
            return 'disabled'
          }
        } catch {
          // Fall through to the error below.
        }
      }
      setError(
        e instanceof Error
          ? `${app.package}: ${e.message}`
          : `${app.package}: the change failed.`,
      )
      return false
    } finally {
      setBusy('')
    }
  }

  async function changeOne(app: AppEntry) {
    const action = mode === 'disable' ? 'Turn off' : 'Remove'
    const note =
      mode === 'disable'
        ? 'The app stays on the phone and you can turn it on again.'
        : `The app file stays in the system image${backup ? ', and a copy is saved here first' : ''}. You can put it back.`
    const sure = window.confirm(
      `${action} ${displayName(app.package)} (${app.package}) for the current user?\n\n${note}`,
    )
    if (!sure) return
    const result = await applyOne(app, false)
    if (result === 'removed') {
      onApps(apps.filter((item) => item.package !== app.package))
    } else if (result === 'disabled') {
      onApps(
        apps.map((item) =>
          item.package === app.package ? { ...item, disabled: true } : item,
        ),
      )
    }
  }

  async function changeAll() {
    if (!batchTargets.length) return
    const action = mode === 'disable' ? 'Turn off' : 'Remove'
    const sure = window.confirm(
      `${action} ${batchTargets.length} safe app${batchTargets.length === 1 ? '' : 's'} in this view?\n\nEach app ${backup && mode === 'uninstall' ? 'is saved here first, then removed' : mode === 'disable' ? 'is turned off' : 'is removed'}. You can undo all from the list below.`,
    )
    if (!sure) return
    setError('')
    setMessage('')
    let failed = 0
    for (let index = 0; index < batchTargets.length; index += 1) {
      const app = batchTargets[index]
      setBatch({
        done: index,
        total: batchTargets.length,
        label: displayName(app.package),
      })
      const result = await applyOne(app, true)
      if (!result) failed += 1
    }
    setBatch(null)
    setMessage(
      failed
        ? `Finished. ${batchTargets.length - failed} changed, ${failed} failed. Read the errors above.`
        : `Finished. ${batchTargets.length} app${batchTargets.length === 1 ? '' : 's'} changed.`,
    )
    await onLoad()
  }

  async function restoreOne(name: string, quiet: boolean): Promise<boolean> {
    setBusy(name)
    if (!quiet) {
      setError('')
      setMessage('')
    }
    try {
      const output = await restorePackage(adb, name)
      if (!restoreWorked(output)) {
        setError(`${name}: ${output.trim() || 'the phone refused.'}`)
        return false
      }
      dropRemoval(serial, name)
      refreshLog()
      if (!quiet) setMessage(`Restored ${displayName(name)}.`)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The restore failed.')
      return false
    } finally {
      setBusy('')
    }
  }

  async function restore(name: string) {
    const ok = await restoreOne(name, false)
    if (!ok) return
    await onLoad()
  }

  async function restoreAll() {
    if (!log.length) return
    const sure = window.confirm(
      `Put back ${log.length} app${log.length === 1 ? '' : 's'}? This turns each app on again.`,
    )
    if (!sure) return
    setError('')
    setMessage('')
    let failed = 0
    for (let index = 0; index < log.length; index += 1) {
      const entry = log[index]
      setBatch({ done: index, total: log.length, label: displayName(entry.package) })
      const ok = await restoreOne(entry.package, true)
      if (!ok) failed += 1
    }
    setBatch(null)
    setMessage(
      failed
        ? `Finished. ${log.length - failed} restored, ${failed} failed.`
        : `Finished. ${log.length} app${log.length === 1 ? '' : 's'} restored.`,
    )
    await onLoad()
  }

  return (
    <div className="view">
      <div className="head-row">
        <div className="view-head">
          <p className="eyebrow">Cleanup</p>
          <h1>Debloat</h1>
          <p className="lede">
            Turn apps off, or remove them for the current user. The app file
            stays on the phone, and you can undo any change from the list below.
          </p>
        </div>
        <button className="btn" disabled={loading} onClick={() => void onLoad()}>
          {loading ? 'Reading…' : 'Read app list'}
        </button>
      </div>

      <div className="metrics">
        <div className="metric">
          <span className="k">Apps read</span>
          <span className="v">{apps.length}</span>
        </div>
        <div className="metric">
          <span className="k">Removable</span>
          <span className="v">{removable}</span>
        </div>
        <div className="metric">
          <span className="k">In view</span>
          <span className="v">{visible.length}</span>
        </div>
        <div className="metric">
          <span className="k">Removed here</span>
          <span className="v">{log.length}</span>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {message && <p className="notice">{message}</p>}
      {batch && (
        <p className="notice">
          Working on {batch.done + 1} of {batch.total}: {batch.label}. Keep the
          phone connected.
        </p>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Installed packages</h2>
          <div className="field-row">
            <label className="check">
              <input
                type="checkbox"
                checked={onlySystem}
                onChange={(event) => setOnlySystem(event.target.checked)}
              />
              System apps only
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={showCore}
                onChange={(event) => setShowCore(event.target.checked)}
              />
              Show protected
            </label>
          </div>
        </div>

        <div className="field-row">
          <span className="pkg-sub">Action:</span>
          <button
            className="btn btn--sm"
            aria-pressed={mode === 'uninstall'}
            disabled={working}
            onClick={() => setMode('uninstall')}
          >
            Remove
          </button>
          <button
            className="btn btn--sm"
            aria-pressed={mode === 'disable'}
            disabled={working}
            onClick={() => setMode('disable')}
          >
            Turn off (safer)
          </button>
          {mode === 'uninstall' && (
            <label className="check">
              <input
                type="checkbox"
                checked={backup}
                onChange={(event) => setBackup(event.target.checked)}
              />
              Save the app file here first
            </label>
          )}
        </div>

        {presets.length > 0 && (
          <div className="field-row">
            <span className="pkg-sub">Show only:</span>
            <button
              className="btn btn--sm"
              aria-pressed={preset === null}
              onClick={() => setPreset(null)}
            >
              All
            </button>
            {presets.map((item) => (
              <button
                key={item.id}
                className="btn btn--sm"
                aria-pressed={preset === item.id}
                onClick={() => setPreset(preset === item.id ? null : item.id)}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
        )}

        <input
          type="search"
          placeholder="Filter by app or package name…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <div className="field-row">
          <button
            className="btn btn--danger btn--sm"
            disabled={working || !batchTargets.length}
            onClick={() => void changeAll()}
          >
            {mode === 'disable' ? 'Turn off' : 'Remove'} all safe in view (
            {batchTargets.length})
          </button>
          <span className="pkg-sub">
            Only apps marked Safe pick. Check first apps need your call.
          </span>
        </div>

        <div className="list scroll-list">
          {visible.map((app) => {
            const known = knownApp(app.package)
            return (
              <div className="list-row" key={app.package}>
                <div className="row-main">
                  <span className="pkg">{displayName(app.package)}</span>
                  <span className="pkg-sub">{app.package}</span>
                  {known?.note && <span className="pkg-sub">{known.note}</span>}
                  <div className="tags">
                    <span className={safetyChip[app.safety]}>
                      {safetyLabel[app.safety]}
                    </span>
                    {known && <span className="chip">{known.vendor}</span>}
                    {app.disabled && <span className="chip">Turned off</span>}
                    {!app.system && <span className="chip">User app</span>}
                  </div>
                </div>
                {app.safety === 'core' ? (
                  <span className="chip chip--danger">Keep</span>
                ) : (
                  <button
                    className="btn btn--danger btn--sm"
                    disabled={working && busy !== app.package}
                    onClick={() => void changeOne(app)}
                  >
                    {busy === app.package
                      ? 'Working…'
                      : mode === 'disable'
                        ? 'Turn off'
                        : 'Remove'}
                  </button>
                )}
              </div>
            )
          })}
          {!apps.length && !loading && (
            <div className="empty">No app list yet. Press “Read app list”.</div>
          )}
          {!!apps.length && !visible.length && (
            <div className="empty">No package matches this filter.</div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Removed on this computer</h2>
          <div className="field-row">
            <span className="chip">{log.length} entries</span>
            <button
              className="btn btn--sm"
              disabled={working || !log.length}
              onClick={() => void restoreAll()}
            >
              Restore all
            </button>
          </div>
        </div>
        <p className="card-note">
          This list is saved in this browser for serial <code>{serial}</code>.
          It covers both removed and turned-off apps.
        </p>
        {log.length ? (
          <div className="list">
            {log.map((entry) => (
              <div className="list-row" key={entry.package}>
                <div className="row-main">
                  <span className="pkg">{displayName(entry.package)}</span>
                  <span className="pkg-sub">
                    {entry.package} · changed{' '}
                    {new Date(entry.at).toLocaleString()}
                  </span>
                </div>
                <button
                  className="btn btn--sm"
                  disabled={working}
                  onClick={() => void restore(entry.package)}
                >
                  {busy === entry.package ? 'Restoring…' : 'Restore'}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="list">
            <div className="empty">Nothing changed yet.</div>
          </div>
        )}
      </section>
    </div>
  )
}
