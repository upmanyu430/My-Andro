import type { Adb } from '@yume-chan/adb'
import { useEffect, useState } from 'react'
import { shell } from '../lib/adb'

type Props = {
  adb: Adb
}

export function LogcatTab({ adb }: Props) {
  const [lines, setLines] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [live, setLive] = useState(false)

  useEffect(() => {
    setLines('')
    setError('')
  }, [adb])

  async function read() {
    setLoading(true)
    setError('')
    try {
      const command = filter.trim()
        ? `logcat -d -t 300 | grep -i ${JSON.stringify(filter.trim())}`
        : 'logcat -d -t 300'
      const output = await shell(adb, command)
      setLines(output.trim() || 'No log lines.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The phone did not answer.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void read()
    if (!live) return
    const timer = window.setInterval(() => {
      void read()
    }, 3000)
    return () => window.clearInterval(timer)
  }, [adb, live, filter])

  return (
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Logs</p>
        <h1>Logcat</h1>
        <p className="lede">
          Read the phone log. Use it to find why an app or command failed.
        </p>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="field-row">
        <input
          type="text"
          value={filter}
          spellCheck={false}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter text (optional)"
        />
        <button className="btn btn--sm" disabled={loading} onClick={() => void read()}>
          {loading ? 'Reading…' : 'Refresh'}
        </button>
        <button className="btn btn--sm" onClick={() => setLive((value) => !value)}>
          {live ? 'Stop live' : 'Live'}
        </button>
        <button
          className="btn btn--sm"
          onClick={() => {
            void shell(adb, 'logcat -c').catch(() => '')
            setLines('')
          }}
        >
          Clear
        </button>
      </div>

      <section className="card">
        <pre className="pkg-sub" style={{ whiteSpace: 'pre-wrap', maxHeight: '60vh', overflow: 'auto' }}>
          {lines || 'Press Refresh to read the log.'}
        </pre>
      </section>
    </div>
  )
}