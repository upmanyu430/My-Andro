import type { Adb } from '@yume-chan/adb'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ConnectionCheck } from './components/ConnectionCheck'
import { DebloatTab } from './components/Debloat'
import { DeviceInfoTab } from './components/DeviceInfo'
import { FilesTab } from './components/FilesTab'
import { LogcatTab } from './components/LogcatTab'
import { DriversTab } from './components/DriversTab'
import { MirrorTab } from './components/MirrorTab'
import { PowerTab } from './components/PowerTab'
import type { ConnectedDevice } from './lib/adb'
import { connectDevice, webUsbAvailable } from './lib/adb'
import type { DeviceInfo } from './lib/device'
import { readDeviceInfo } from './lib/device'
import type { AppEntry } from './lib/packages'
import { listPackages } from './lib/packages'
import './style.css'

type Tab = 'connect' | 'device' | 'debloat' | 'files' | 'logcat' | 'mirror' | 'power' | 'drivers'

type TabDef = {
  id: Tab
  label: string
  icon: string
  needsDevice: boolean
}

const tabs: TabDef[] = [
  { id: 'connect', label: 'Connect', icon: 'M12 3v10m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2', needsDevice: false },
  { id: 'device', label: 'Device info', icon: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 14h2', needsDevice: true },
  { id: 'debloat', label: 'Debloat', icon: 'M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12', needsDevice: true },
  { id: 'files', label: 'Files', icon: 'M4 7h6l2 2h8v10H4z', needsDevice: true },
  { id: 'logcat', label: 'Logcat', icon: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5', needsDevice: true },
  { id: 'mirror', label: 'Mirror', icon: 'M3 5h18v11H3zM9 20h6m-3-4v4', needsDevice: true },
  { id: 'power', label: 'Power', icon: 'M13 2L3 14h9l-1 8 10-12h-9l1-8Z', needsDevice: true },
  { id: 'drivers', label: 'Drivers', icon: 'M12 3v3m0 12v3M3 12h3m12 0h3M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', needsDevice: false },
]

const title: Record<Tab, string> = {
  connect: 'Connect',
  device: 'Device info',
  debloat: 'Debloat',
  files: 'Files',
  logcat: 'Logcat',
  mirror: 'Mirror',
  power: 'Power toolbox',
  drivers: 'Drivers',
}

const embedded = typeof window !== 'undefined' && window.self !== window.top

type Theme = 'light' | 'dark'

const THEME_KEY = 'my-andro.theme'
const SUN =
  'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0-3.5v2m0 12v2M4 12h2m12 0h2M6.5 6.5l1.4 1.4m8.2 8.2 1.4 1.4m0-11-1.4 1.4m-8.2 8.2-1.4 1.4'
const MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z'

/** Stored choice first, then the system setting. */
function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Storage can be blocked. The system setting still works.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

function BrandMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 19h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 12h3.5M17.5 12H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function ConnectPanel({
  device,
  onConnect,
  onDisconnect,
  onGo,
  connecting,
  error,
  webUsb,
}: {
  device: ConnectedDevice | null
  onConnect: () => void
  onDisconnect: () => void
  onGo: (tab: Tab) => void
  connecting: boolean
  error: string
  webUsb: boolean
}) {
  if (device) {
    return (
      <div className="view">
        <div className="view-head">
          <p className="eyebrow">Session active</p>
          <h1>Console is ready</h1>
          <p className="lede">
            The link to {device.name} runs over USB in this tab. Pick a tool on
            the left, or end the session when you are done.
          </p>
        </div>

        <section className="card">
          <div className="card-head">
            <div className="stack">
              <span className="chip chip--accent">
                <span className="dot on" /> Connected
              </span>
              <h2>{device.name}</h2>
              <span className="small muted">Serial {device.serial}</span>
            </div>
            <button className="btn btn--danger" onClick={onDisconnect}>
              Disconnect
            </button>
          </div>
          <div className="divider" />
          <div className="field-row">
            <button className="btn" onClick={() => onGo('device')}>
              Read device info
            </button>
            <button className="btn" onClick={() => onGo('debloat')}>
              Open debloat list
            </button>
            <button className="btn" onClick={() => onGo('files')}>
              Install an APK or send files
            </button>
            <button className="btn" onClick={() => onGo('mirror')}>
              Start mirror
            </button>
            <button className="btn" onClick={() => void onConnect()}>
              Connect another phone
            </button>
          </div>
        </section>

        <ConnectionCheck
          adb={device.adb}
          webUsb={webUsb}
          embedded={embedded}
          onOpenDrivers={() => onGo('drivers')}
        />
      </div>
    )
  }

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Step 01</p>
        <h1>Connect a phone</h1>
        <p className="lede">
          My Andro speaks the ADB protocol straight from this page. Nothing is
          installed on the phone, and no helper program runs on your computer.
        </p>
      </div>

      {!webUsb && (
        <p className="error">
          This browser has no WebUSB. Use Chrome or Edge on a computer. Safari
          and Firefox cannot connect.
        </p>
      )}
      {embedded && webUsb && (
        <p className="error">
          This page sits inside a frame, and a frame blocks the USB prompt. Open
          the app in its own browser tab, then press Connect.
        </p>
      )}
      {error && <p className="error">{error}</p>}

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>USB link</h2>
            <span className={`chip ${webUsb ? 'chip--accent' : 'chip--danger'}`}>
              {webUsb ? 'WebUSB ready' : 'WebUSB missing'}
            </span>
          </div>
          <p className="card-note">
            Turn on USB debugging on the phone, then pick the phone in the
            browser prompt. Tap “Allow” on the phone screen.
          </p>
          <button
            className="btn btn--primary btn--wide"
            disabled={!webUsb || connecting}
            onClick={onConnect}
          >
            {connecting ? 'Waiting for the phone…' : 'Connect phone'}
          </button>
          <p className="small muted">
            Connect one or more phones and switch between them from the sidebar.
            Unplug the cable or press Disconnect to end a session.
          </p>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Before you start</h3>
            <span className="chip">4 checks</span>
          </div>
          <ol className="steps">
            <li>
              <span>
                Settings → About phone → tap <strong>Build number</strong> 7
                times.
              </span>
            </li>
            <li>
              <span>
                Settings → Developer options → turn on{' '}
                <strong>USB debugging</strong>.
              </span>
            </li>
            <li>
              <span>
                Plug in a <strong>data cable</strong>. A charge-only cable shows
                no phone.
              </span>
            </li>
            <li>
              <span>
                Press Connect, choose the phone, then tap <strong>Allow</strong>{' '}
                on its screen.
              </span>
            </li>
          </ol>
        </section>
      </div>

      <ConnectionCheck
        adb={null}
        webUsb={webUsb}
        embedded={embedded}
        onOpenDrivers={() => onGo('drivers')}
      />
    </div>
  )
}

function App() {
  const [tab, setTab] = useState<Tab>('connect')
  const [devices, setDevices] = useState<ConnectedDevice[]>([])
  const [activeSerial, setActiveSerial] = useState<string | null>(null)
  const device = devices.find((item) => item.serial === activeSerial) ?? null
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState('')
  const [info, setInfo] = useState<DeviceInfo | null>(null)
  const [infoLoading, setInfoLoading] = useState(false)
  const [apps, setApps] = useState<AppEntry[]>([])
  const [appsLoading, setAppsLoading] = useState(false)
  const [theme, setTheme] = useState<Theme>(readTheme)

  const webUsb = webUsbAvailable()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#131218' : '#f2ecdd')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // The choice is still applied for this visit.
    }
  }, [theme])

  async function loadInfo(adb: Adb) {
    setInfoLoading(true)
    try {
      setInfo(await readDeviceInfo(adb))
    } catch {
      setInfo(null)
    } finally {
      setInfoLoading(false)
    }
  }

  async function loadApps(adb: Adb) {
    setAppsLoading(true)
    try {
      setApps(await listPackages(adb))
    } finally {
      setAppsLoading(false)
    }
  }

  useEffect(() => {
    if (!device) {
      setInfo(null)
      setApps([])
      setInfoLoading(false)
      setAppsLoading(false)
      return
    }
    let cancelled = false
    const adb = device.adb
    setInfoLoading(true)
    setAppsLoading(true)
    readDeviceInfo(adb)
      .then((next) => {
        if (!cancelled) setInfo(next)
      })
      .catch(() => {
        if (!cancelled) setInfo(null)
      })
      .finally(() => {
        if (!cancelled) setInfoLoading(false)
      })
    listPackages(adb)
      .then((next) => {
        if (!cancelled) setApps(next)
      })
      .catch(() => {
        if (!cancelled) setApps([])
      })
      .finally(() => {
        if (!cancelled) setAppsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [device?.serial, device?.adb])

  async function connect() {
    setConnecting(true)
    setConnectError('')
    try {
      const connected = await connectDevice()
      setDevices((previous) => {
        const index = previous.findIndex((item) => item.serial === connected.serial)
        if (index === -1) return [...previous, connected]
        const next = [...previous]
        next[index] = connected
        return next
      })
      setActiveSerial(connected.serial)
      setTab('device')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'The connection failed.'
      setConnectError(
        /No phone was selected/i.test(message)
          ? 'No phone was selected. Press Connect again and choose the phone.'
          : message,
      )
    } finally {
      setConnecting(false)
    }
  }

  async function disconnect() {
    const current = device
    if (!current) return
    const remaining = devices.filter((item) => item.serial !== current.serial)
    setDevices(remaining)
    setActiveSerial(remaining[0]?.serial ?? null)
    setInfo(null)
    setApps([])
    setTab('connect')
    await current.adb.close().catch(() => undefined)
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span className="brand-text">
            <strong>My Andro</strong>
            <span>USB console</span>
          </span>
        </div>

        <div>
          <p className="nav-label">Tools</p>
          <nav className="nav">
            {tabs.map((item, index) => (
              <button
                key={item.id}
                className="nav-item"
                aria-current={tab === item.id ? 'page' : undefined}
                disabled={item.needsDevice && !device}
                onClick={() => setTab(item.id)}
              >
                <Icon path={item.icon} />
                {item.label}
                <span className="nav-idx">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </button>
            ))}
          </nav>
        </div>

        <div className="rail-foot">
          <div className="device-tile">
            <div className="tile-top">
              <span className={`dot ${device ? 'on' : ''}`} />
              {device ? 'Linked' : 'No phone'}
            </div>
            {device ? (
              <>
                {devices.length > 1 && (
                  <select
                    value={activeSerial ?? ''}
                    onChange={(event) => setActiveSerial(event.target.value)}
                    style={{ width: '100%' }}
                  >
                    {devices.map((item) => (
                      <option key={item.serial} value={item.serial}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}
                <strong>{device.name}</strong>
                <span className="serial">{device.serial}</span>
                <button className="btn btn--ghost btn--sm" onClick={() => void disconnect()}>
                  Disconnect
                </button>
              </>
            ) : (
              <>
                <strong>Not connected</strong>
                <span className="serial">USB debugging is required.</span>
                <button className="btn btn--ghost btn--sm" onClick={() => setTab('drivers')}>
                  Driver help
                </button>
              </>
            )}
          </div>
          <p className="rail-note">
            ADB runs in this tab only. Close or reload the tab to end the session.
          </p>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <span>My Andro</span>
            <span className="sep">/</span>
            <b>{title[tab]}</b>
          </div>
          <div className="top-actions">
            <button
              className="btn btn--ghost btn--sm"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <Icon path={theme === 'dark' ? SUN : MOON} />
              <span className="theme-label">
                {theme === 'dark' ? 'Light' : 'Dark'}
              </span>
            </button>
            <span className="status-pill">
              <span className={`dot ${device ? 'on' : ''}`} />
              {device ? <b>{device.name}</b> : 'No phone'}
            </span>
            {device ? (
              <button className="btn btn--ghost btn--sm" onClick={() => setTab('connect')}>
                Session
              </button>
            ) : (
              <button
                className="btn btn--primary btn--sm"
                disabled={!webUsb || connecting}
                onClick={() => void connect()}
              >
                {connecting ? 'Waiting…' : 'Connect'}
              </button>
            )}
          </div>
        </header>

        <div className="content">
          {tab === 'connect' && (
            <ConnectPanel
              device={device}
              onConnect={() => void connect()}
              onDisconnect={() => void disconnect()}
              onGo={setTab}
              connecting={connecting}
              error={connectError}
              webUsb={webUsb}
            />
          )}
          {tab === 'drivers' && <DriversTab webUsb={webUsb} embedded={embedded} />}
          {tab === 'device' && device && (
            <DeviceInfoTab
              key={device.serial}
              adb={device.adb}
              info={info}
              loading={infoLoading}
              serial={device.serial}
              name={device.name}
              onRefresh={() => void loadInfo(device.adb)}
            />
          )}
          {tab === 'debloat' && device && (
            <DebloatTab
              key={device.serial}
              adb={device.adb}
              serial={device.serial}
              apps={apps}
              onApps={setApps}
              loading={appsLoading}
              onLoad={async () => {
                await loadApps(device.adb)
              }}
            />
          )}
          {tab === 'files' && device && <FilesTab adb={device.adb} />}
          {tab === 'logcat' && device && <LogcatTab adb={device.adb} />}
          {tab === 'mirror' && device && <MirrorTab adb={device.adb} />}
          {tab === 'power' && device && <PowerTab adb={device.adb} />}
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
