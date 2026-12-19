import type { Adb } from '@yume-chan/adb'
import { useEffect, useState } from 'react'
import type { PowerTelemetry } from '../lib/power'
import { readPowerTelemetry } from '../lib/power'

type Props = {
  adb: Adb
}

export function PowerTab({ adb }: Props) {
  const [data, setData] = useState<PowerTelemetry | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [live, setLive] = useState(true)
  const [history, setHistory] = useState<{ level: number | null; at: string }[]>([])

  useEffect(() => {
    setData(null)
    setHistory([])
    setLoading(true)
    setError('')
  }, [adb])

  useEffect(() => {
    let cancelled = false

    async function read() {
      try {
        const next = await readPowerTelemetry(adb)
        if (!cancelled) {
          setData(next)
          setError('')
          setHistory((previous) =>
            [...previous, { level: next.battery.level, at: next.checkedAt }].slice(-10),
          )
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'The phone did not answer.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void read()
    if (!live) return () => {
      cancelled = true
    }

    const timer = window.setInterval(() => {
      void read()
    }, 2000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [adb, live])

  const battery = data?.battery
  const soc = data?.soc

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Power</p>
        <h1>Power toolbox</h1>
        <p className="lede">
          Live battery and chip readings from the phone. Values update every two
          seconds while this tab is open.
        </p>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="metrics">
        <div className="metric">
          <span className="k">Battery</span>
          <span className="v">
            {battery?.level === null || battery?.level === undefined ? '—' : `${battery.level}%`}
          </span>
        </div>
        <div className="metric">
          <span className="k">Status</span>
          <span className="v">{battery?.status ?? '—'}</span>
        </div>
        <div className="metric">
          <span className="k">Temperature</span>
          <span className="v">
            {battery?.temperatureC === null || battery?.temperatureC === undefined
              ? '—'
              : `${battery.temperatureC.toFixed(1)}°C`}
          </span>
        </div>
        <div className="metric">
          <span className="k">Voltage</span>
          <span className="v">
            {battery?.voltageMv === null || battery?.voltageMv === undefined
              ? '—'
              : `${(battery.voltageMv / 1000).toFixed(2)} V`}
          </span>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Battery</h3>
            <p className="card-note">Read from dumpsys battery.</p>
          </div>
          <div className="field-row">
            <span className={`chip ${live ? 'chip--accent' : ''}`}>
              {live ? 'Live' : 'Paused'}
            </span>
            <button className="btn btn--sm" onClick={() => setLive((value) => !value)}>
              {live ? 'Pause' : 'Resume'}
            </button>
          </div>
        </div>
        <div className="list">
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Level</span>
              <span className="pkg-sub">{battery?.level ?? '—'}%</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Status</span>
              <span className="pkg-sub">{battery?.status ?? '—'}</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Health</span>
              <span className="pkg-sub">{battery?.health ?? '—'}</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Temperature</span>
              <span className="pkg-sub">
                {battery?.temperatureC === null || battery?.temperatureC === undefined
                  ? '—'
                  : `${battery.temperatureC.toFixed(1)} °C`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Voltage</span>
              <span className="pkg-sub">
                {battery?.voltageMv === null || battery?.voltageMv === undefined
                  ? '—'
                  : `${battery.voltageMv} mV`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Current</span>
              <span className="pkg-sub">
                {battery?.currentMa === null || battery?.currentMa === undefined
                  ? '—'
                  : `${battery.currentMa} mA`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Charge counter</span>
              <span className="pkg-sub">
                {battery?.chargeMah === null || battery?.chargeMah === undefined
                  ? '—'
                  : `${battery.chargeMah} mAh`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Plugged</span>
              <span className="pkg-sub">{battery?.plugged ?? '—'}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Chip (SoC)</h3>
            <p className="card-note">Read from system properties and sysfs.</p>
          </div>
          <span className="chip">
            {soc?.thermalC === null || soc?.thermalC === undefined
              ? 'Temp —'
              : `${soc.thermalC.toFixed(1)}°C`}
          </span>
        </div>
        <div className="list">
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Model</span>
              <span className="pkg-sub">{soc?.model ?? '—'}</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Platform</span>
              <span className="pkg-sub">{soc?.platform ?? '—'}</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Hardware</span>
              <span className="pkg-sub">{soc?.hardware ?? '—'}</span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">CPU frequency</span>
              <span className="pkg-sub">
                {soc?.cpuFreqKhz === null || soc?.cpuFreqKhz === undefined
                  ? '—'
                  : `${(soc.cpuFreqKhz / 1_000_000).toFixed(2)} GHz`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">Max CPU frequency</span>
              <span className="pkg-sub">
                {soc?.maxCpuFreqKhz === null || soc?.maxCpuFreqKhz === undefined
                  ? '—'
                  : `${(soc.maxCpuFreqKhz / 1_000_000).toFixed(2)} GHz`}
              </span>
            </div>
          </div>
          <div className="list-row">
            <div className="row-main">
              <span className="pkg">SoC temperature</span>
              <span className="pkg-sub">
                {soc?.thermalC === null || soc?.thermalC === undefined
                  ? '—'
                  : `${soc.thermalC.toFixed(1)} °C`}
              </span>
            </div>
          </div>
        </div>
        {data?.checkedAt && (
          <p className="small muted">Last update: {new Date(data.checkedAt).toLocaleTimeString()}</p>
        )}
        {loading && <p className="small muted">Reading the phone…</p>}
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Battery history</h3>
            <p className="card-note">Last ten readings.</p>
          </div>
          <span className="chip">{history.length}</span>
        </div>
        <div className="list">
          {history.map((item, index) => (
            <div className="list-row" key={`${item.at}-${index}`}>
              <div className="row-main">
                <span className="pkg">{item.level === null ? '—' : `${item.level}%`}</span>
                <span className="pkg-sub">{new Date(item.at).toLocaleTimeString()}</span>
              </div>
            </div>
          ))}
          {!history.length && (
            <div className="empty">No readings yet.</div>
          )}
        </div>
      </section>
    </div>
  )
}