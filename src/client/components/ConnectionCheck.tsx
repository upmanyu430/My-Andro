import type { Adb } from '@yume-chan/adb'
import { useState } from 'react'
import type { Check } from '../lib/diagnose'
import { runConnectionChecks } from '../lib/diagnose'

type Props = {
  adb: Adb | null
  webUsb: boolean
  embedded: boolean
  onOpenDrivers: () => void
}

const stateChip: Record<Check['state'], string> = {
  pass: 'chip chip--accent',
  fail: 'chip chip--danger',
  skip: 'chip',
}

const stateLabel: Record<Check['state'], string> = {
  pass: 'Pass',
  fail: 'Check',
  skip: 'Skipped',
}

export function ConnectionCheck({ adb, webUsb, embedded, onOpenDrivers }: Props) {
  const [checks, setChecks] = useState<Check[]>([])
  const [running, setRunning] = useState(false)

  async function run() {
    setRunning(true)
    try {
      setChecks(await runConnectionChecks(adb, webUsb, embedded))
    } finally {
      setRunning(false)
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <div className="stack">
          <h2>Connection check</h2>
          <p className="card-note">
            Six quick tests, in the order they usually fail. The check only
            reads values; it changes nothing on the phone.
          </p>
        </div>
        <div className="field-row">
          <button
            className="btn btn--primary"
            disabled={running}
            onClick={() => void run()}
          >
            {running ? 'Checking…' : 'Run connection check'}
          </button>
          <button className="btn btn--ghost" onClick={onOpenDrivers}>
            Driver help
          </button>
        </div>
      </div>

      {checks.length > 0 && (
        <div className="list">
          {checks.map((check) => (
            <div className="list-row" key={check.id}>
              <div className="row-main">
                <span className="pkg">{check.label}</span>
                <span className="pkg-sub">{check.detail}</span>
              </div>
              <span className={stateChip[check.state]}>
                {stateLabel[check.state]}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
