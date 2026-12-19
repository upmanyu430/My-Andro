import type { Adb } from '@yume-chan/adb'
import { useEffect, useMemo, useState } from 'react'
import { shell } from '../lib/adb'

type Props = {
  adb: Adb
}

export function LogcatTab({ adb }: Props) {
  const [rawLines, setRawLines] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [live, setLive] = useState(false)

  useEffect(() => {
    setRawLines('')
    setError('')
  }, [adb])

  async function read() {
    setLoading(true)
    setError('')
    try {
      const output = await shell(adb, 'logcat -d -t 300')
      setRawLines(output.trim())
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
  }, [adb, live])

  const displayed = useMemo(() => {
    if (!rawLines) return ''
    const needle = filter.trim().toLowerCase()
    if (!needle) return rawLines
    const matches = rawLines
      .split('\n')
      .filter((line) => line.toLowerCase().includes(needle))
    return matches.length ? matches.join('\n') : 'No matching log lines.'
  }, [rawLines, filter])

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
            setRawLines('')
          }}
        >
          Clear
        </button>
      </div>

      <section className="card">
        <pre className="pkg-sub" style={{ whiteSpace: 'pre-wrap', maxHeight: '60vh', overflow: 'auto' }}>
          {displayed || 'Press Refresh to read the log.'}
        </pre>
      </section>
    </div>
  )
}