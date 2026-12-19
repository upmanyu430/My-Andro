import type { Adb } from '@yume-chan/adb'
import { useState } from 'react'
import type { DeviceInfo } from '../lib/device'
import { setRefreshRate } from '../lib/device'

type Props = {
  adb: Adb
  info: DeviceInfo | null
  loading: boolean
  onRefresh: () => void
  serial: string
  name: string
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="k">{label}</span>
      <span className="v">{value || '—'}</span>
    </div>
  )
}

export function DeviceInfoTab({
  adb,
  info,
  loading,
  onRefresh,
  serial,
  name,
}: Props) {
  const [refreshBusy, setRefreshBusy] = useState(false)
  const [refreshNote, setRefreshNote] = useState('')

  async function applyRate(hz: number | null) {
    setRefreshBusy(true)
    setRefreshNote('')
    try {
      await setRefreshRate(adb, hz)
      setRefreshNote(
        hz === null
          ? 'Refresh rate returned to the automatic value.'
          : `Phone refresh rate set to ${hz} Hz. Press Refresh to read it again.`,
      )
    } catch (error) {
      setRefreshNote(
        error instanceof Error ? error.message : 'Could not set the refresh rate.',
      )
    } finally {
      setRefreshBusy(false)
    }
  }

  if (!info) {
    return (
      <div className="view">
        <div className="view-head">
          <p className="eyebrow">Hardware</p>
          <h1>Device info</h1>
          <p className="lede">Reading the phone over ADB…</p>
        </div>
        <section className="card">
          <p className="muted">This takes a few seconds.</p>
        </section>
      </div>
    )
  }

  return (
    <div className="view">
      <div className="head-row">
        <div className="view-head">
          <p className="eyebrow">Hardware</p>
          <h1>{info.model || name}</h1>
          <p className="lede">
            {info.brand} {info.codename} · Android {info.android} (API {info.sdk})
          </p>
        </div>
        <button className="btn" disabled={loading} onClick={onRefresh}>
          {loading ? 'Reading…' : 'Refresh'}
        </button>
      </div>

      <div className="metrics">
        <div className="metric">
          <span className="k">Storage free</span>
          <span className="v">
            {info.storageFreeGb || '—'}
            <small>GB</small>
          </span>
        </div>
        <div className="metric">
          <span className="k">RAM</span>
          <span className="v">
            {info.ramGb || '—'}
            <small>GB</small>
          </span>
        </div>
        <div className="metric">
          <span className="k">Battery</span>
          <span className="v">
            {info.batteryLevel === null ? '—' : info.batteryLevel}
            <small>{info.batteryLevel === null ? '' : '%'}</small>
          </span>
        </div>
        <div className="metric">
          <span className="k">Peak refresh</span>
          <span className="v">
            {info.peakRefresh && info.peakRefresh !== 'null' ? info.peakRefresh : '—'}
            <small>{info.peakRefresh && info.peakRefresh !== 'null' ? 'Hz' : ''}</small>
          </span>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Specification</h2>
          <span className="chip">{serial}</span>
        </div>
        <div className="stat-grid">
          <Stat label="Brand" value={info.brand} />
          <Stat label="Codename" value={info.codename} />
          <Stat label="Android" value={`${info.android} · API ${info.sdk}`} />
          <Stat label="Build" value={info.build} />
          <Stat label="SoC" value={info.soc} />
          <Stat label="CPU type" value={info.abi} />
          <Stat label="Battery state" value={`${info.batteryStatus}${info.batteryTempC === null ? '' : ` · ${info.batteryTempC.toFixed(1)} °C`}`} />
          <Stat label="Display" value={`${info.display} · ${info.density} dpi`} />
          <Stat label="Uptime" value={info.uptime} />
          <Stat
            label="Storage"
            value={
              info.storageTotalGb
                ? `${info.storageFreeGb} free of ${info.storageTotalGb} GB`
                : '—'
            }
          />
          <Stat
            label="Supported rates"
            value={info.refreshRates.length ? `${info.refreshRates.join(' / ')} Hz` : 'Unknown'}
          />
          <Stat label="USB serial" value={serial} />
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h2>Refresh rate</h2>
            <p className="card-note">
              The phone picks its own rate until you pin one. A pinned rate can
              cost battery.
            </p>
          </div>
          <div className="field-row">
            <span className="chip">min {info.minRefresh}</span>
            <span className="chip">peak {info.peakRefresh}</span>
          </div>
        </div>
        <div className="field-row">
          {[60, 90, 120].map((hz) => (
            <button
              key={hz}
              className="btn"
              disabled={refreshBusy}
              onClick={() => void applyRate(hz)}
            >
              {hz} Hz
            </button>
          ))}
          <button
            className="btn btn--ghost"
            disabled={refreshBusy}
            onClick={() => void applyRate(null)}
          >
            Automatic
          </button>
        </div>
        {refreshNote && <p className="notice">{refreshNote}</p>}
      </section>

      <p className="foot">
        <span>Data read live from the phone over ADB.</span>
        <span>{serial}</span>
      </p>
    </div>
  )
}
