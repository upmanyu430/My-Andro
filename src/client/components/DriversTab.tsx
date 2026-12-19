import { useEffect, useState } from 'react'
import type { Driver, UpdateCheck } from '../lib/drivers'
import {
  DRIVERS,
  DRIVER_CHECK_SCRIPT,
  RESTORE_COMMAND,
  checkDriverUpdates,
  usbVendorIds,
} from '../lib/drivers'

type Props = {
  webUsb: boolean
  embedded: boolean
}

function formatDate(value: string | null): string {
  if (!value) return 'date unknown'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'date unknown' : date.toLocaleDateString()
}

function DriverRow({
  driver,
  latest,
}: {
  driver: Driver
  latest: string
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  async function copyCheck() {
    try {
      await navigator.clipboard.writeText(driver.verify)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <article className="driver">
      <div className="driver-top">
        <div className="driver-name">
          <strong>{driver.name}</strong>
          <span className="pkg-sub">
            {driver.vendor} · {driver.purpose}
          </span>
          <div className="tags">
            <span className="chip">
              {driver.kind === 'tool' ? 'Command tool' : 'Windows driver'}
            </span>
            {latest && <span className="chip">{latest}</span>}
          </div>
        </div>
        <div className="driver-actions">
          <a
            className="btn btn--sm"
            href={driver.url}
            target="_blank"
            rel="noreferrer"
          >
            Download
          </a>
          <button
            className="btn btn--sm btn--ghost"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Hide steps' : 'Install or reinstall'}
          </button>
        </div>
      </div>

      {open && (
        <div className="driver-body">
          <ol className="steps tight">
            {driver.steps.map((step) => (
              <li key={step}>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="code-line">
            <code>{driver.verify}</code>
            <button className="btn btn--sm" onClick={() => void copyCheck()}>
              {copied ? 'Copied' : 'Copy check'}
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

export function DriversTab({ webUsb, embedded }: Props) {
  const [vendorIds, setVendorIds] = useState<number[]>([])
  const [checking, setChecking] = useState(false)
  const [copiedScript, setCopiedScript] = useState(false)
  const [updates, setUpdates] = useState<UpdateCheck | null>(null)
  const [checkError, setCheckError] = useState('')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    void usbVendorIds().then(setVendorIds)
  }, [])

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(DRIVER_CHECK_SCRIPT)
      setCopiedScript(true)
      window.setTimeout(() => setCopiedScript(false), 2000)
    } catch {
      setCopiedScript(false)
    }
  }

  async function check() {
    setChecking(true)
    setCheckError('')
    try {
      const result = await checkDriverUpdates()
      setUpdates(result)
      setVendorIds(await usbVendorIds())
    } catch {
      setCheckError(
        'The online check did not answer. The download links below still work.',
      )
    } finally {
      setChecking(false)
    }
  }

  function latestTag(driver: Driver): string {
    if (!updates) return ''
    if (driver.source === 'platformTools' && updates.platformTools) {
      return `Latest ${updates.platformTools.version}`
    }
    if (driver.source === 'googleUsb' && updates.googleUsb) {
      return `Package ${formatDate(updates.googleUsb.updated)}`
    }
    return ''
  }

  async function copyRestoreCommand() {
    try {
      await navigator.clipboard.writeText(RESTORE_COMMAND)
      setCopied('restore')
      window.setTimeout(() => setCopied(''), 2000)
    } catch {
      setCopied('')
    }
  }

  const driverCount = DRIVERS.filter((driver) => driver.kind === 'driver').length

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Drivers</p>
        <h1>Drivers & USB tools</h1>
        <p className="lede">
          A web page cannot install a driver on your computer. That is a browser
          safety rule. This page finds the right file, gives the exact steps, and
          gives a short script that tells you which ones are installed.
        </p>
      </div>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Driver check</h2>
            <p className="card-note">
              Ask Google for the current platform-tools build and the Google USB
              driver package, then look for phones this browser can see.
            </p>
          </div>
          <div className="field-row">
            <span className={`chip ${webUsb ? 'chip--accent' : 'chip--danger'}`}>
              {webUsb ? 'WebUSB ready' : 'WebUSB missing'}
            </span>
            <span className="chip">
              {embedded ? 'Inside a frame' : 'Top level page'}
            </span>
          </div>
        </div>

        <div className="field-row">
          <button
            className="btn btn--primary"
            disabled={checking}
            onClick={() => void check()}
          >
            {checking ? 'Checking…' : 'Check for driver updates'}
          </button>
        </div>

        {!webUsb && (
          <p className="error">
            This browser has no WebUSB. Open this page in Chrome or Edge on a
            computer.
          </p>
        )}
        {embedded && (
          <p className="error">
            This page sits inside a frame. A frame blocks the USB prompt. Open the
            app in its own tab.
          </p>
        )}
        {checkError && <p className="error">{checkError}</p>}

        {updates && (
          <>
            <div className="metrics">
              <div className="metric">
                <span className="k">Platform tools</span>
                <span className="v">
                  {updates.platformTools ? updates.platformTools.version : '—'}
                </span>
              </div>
              <div className="metric">
                <span className="k">Google USB driver</span>
                <span className="v">
                  {updates.googleUsb
                    ? formatDate(updates.googleUsb.updated)
                    : '—'}
                </span>
              </div>
              <div className="metric">
                <span className="k">Devices on USB</span>
                <span className="v">{vendorIds.length}</span>
              </div>
            </div>
            <p className="notice">
              Checked {new Date(updates.checkedAt).toLocaleTimeString()}. This
              browser can see {vendorIds.length} USB device
              {vendorIds.length === 1 ? '' : 's'} that you allowed earlier. A
              phone appears in that count only after you press Connect once.
            </p>
          </>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Driver list</h2>
            <p className="card-note">
              The list shows the files and the steps. To see which ones are
              installed on your computer, copy the script below, paste it into
              PowerShell, and press Enter. It prints “Installed” or “Not
              installed” for each driver, with its name.
            </p>
          </div>
          <div className="field-row">
            <span className="chip">{driverCount} drivers</span>
            <button className="btn btn--sm" onClick={() => void copyScript()}>
              {copiedScript ? 'Copied' : 'Copy script'}
            </button>
          </div>

          <details className="driver-script">
            <summary>Show the script</summary>
            <pre className="code-block">
              <code>{DRIVER_CHECK_SCRIPT}</code>
            </pre>
          </details>
        </div>

        <div className="drivers">
          {DRIVERS.map((driver) => (
            <DriverRow
              key={driver.id}
              driver={driver}
              latest={latestTag(driver)}
            />
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Before you install: make a restore point</h2>
            <p className="card-note">
              A driver change can break the USB link. A restore point lets you go
              back. Only Windows has this tool.
            </p>
          </div>
          <span className="chip">Windows</span>
        </div>

        <ol className="steps">
          <li>
            <span>
              Press <strong>Copy command</strong> below to copy the PowerShell
              command.
            </span>
          </li>
          <li>
            <span>
              Open PowerShell as <strong>Administrator</strong>, paste the
              command, and press Enter.
            </span>
          </li>
          <li>
            <span>
              Wait for the command to finish without errors. Windows saves the
              restore point in System Protection.
            </span>
          </li>
        </ol>

        <div className="field-row">
          <button className="btn btn--primary" onClick={() => void copyRestoreCommand()}>
            {copied === 'restore' ? 'Copied' : 'Copy command'}
          </button>
        </div>

        <p className="small muted">
          Windows keeps at most one restore point per 24 hours. If System
          Protection is off, enable it in Windows System Properties before
          running the command.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>If the phone still does not appear</h2>
            <p className="card-note">
              Most problems are a cable, a USB mode setting, or a driver that
              Windows holds for another device.
            </p>
          </div>
        </div>
        <ol className="steps">
          <li>
            <span>
              Use a data cable, not a charge-only cable. Try another USB port, and
              skip hubs.
            </span>
          </li>
          <li>
            <span>
              On the phone: Developer options → <strong>USB debugging</strong> on,
              then set the USB mode to <strong>File transfer</strong>.
            </span>
          </li>
          <li>
            <span>
              Windows: open Device Manager, find the phone with a warning mark,
              and update its driver with the file from the list above.
            </span>
          </li>
          <li>
            <span>
              Linux: add a udev rule for the vendor ID, or run Chrome as root once.
              Do not keep root.
            </span>
          </li>
          <li>
            <span>macOS: no driver is needed.</span>
          </li>
        </ol>
        <p className="small muted">
          Links open the makers' pages. This page does not download or install
          drivers automatically.
        </p>
      </section>

      <p className="foot">
        <span>Driver guide for Windows, macOS and Linux</span>
        <span>{DRIVERS.length} drivers in the list</span>
      </p>
    </div>
  )
}
