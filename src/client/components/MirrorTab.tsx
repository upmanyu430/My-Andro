import type { Adb } from '@yume-chan/adb'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { quoteShellArg, shell, shellWithStatus } from '../lib/adb'
import { installApk } from '../lib/apk'
import type { ScreenSize } from '../lib/controls'
import {
  KEYS,
  KEY_DELETE,
  KEY_ENTER,
  pressKey,
  readScreenSize,
  swipe,
  tap,
  toDevicePoint,
  touch,
  typeableText,
  typeText,
} from '../lib/controls'
import { saveBlob } from '../lib/download'
import { pullFile, pushFile, remotePathFor } from '../lib/files'
import type { MirrorSession, MirrorStats } from '../lib/mirror'
import { startMirror } from '../lib/mirror'

type Props = {
  adb: Adb
}

type Gesture = {
  active: boolean
  from: { x: number; y: number }
  latest: { x: number; y: number }
  clientX: number
  clientY: number
  startedAt: number
  moved: boolean
}

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms))

export function MirrorTab({ adb }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sessionRef = useRef<MirrorSession | null>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const queueRef = useRef<Promise<unknown>>(Promise.resolve())
  const [running, setRunning] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [stats, setStats] = useState<MirrorStats | null>(null)
  const [screen, setScreen] = useState<ScreenSize | null>(null)
  const [sizeChecking, setSizeChecking] = useState(false)
  const [sizeError, setSizeError] = useState('')
  const [controlError, setControlError] = useState('')
  const [text, setText] = useState('')
  const [typeError, setTypeError] = useState('')
  const [shotBusy, setShotBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const [maxFps, setMaxFps] = useState(90)
  const [maxSize, setMaxSize] = useState(0)
  const [bitRate, setBitRate] = useState(8_000_000)
  const [dropOver, setDropOver] = useState(false)
  const [dropBusy, setDropBusy] = useState(false)
  const [dropMessage, setDropMessage] = useState('')
  const [dropError, setDropError] = useState('')

  useEffect(() => {
    return () => {
      void sessionRef.current?.stop()
      sessionRef.current = null
      setRunning(false)
      if (canvasRef.current) delete canvasRef.current.dataset.live
      recorderRef.current?.stop()
      recorderRef.current = null
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [adb])

  function sendText() {
    const value = text.trim()
    if (!value) return
    if (!typeableText(value)) {
      setTypeError(
        'The phone keyboard takes English letters, numbers and simple symbols only.',
      )
      return
    }
    setTypeError('')
    setText('')
    send(() => typeText(adb, value))
  }

  async function screenshot() {
    setShotBusy(true)
    setControlError('')
    const path = `/sdcard/Download/my-andro-${Date.now()}.png`
    try {
      const output = await shell(adb, `screencap -p ${quoteShellArg(path)}`)
      const blob = await pullFile(adb, path)
      if (!blob.size) {
        throw new Error(output.trim() || 'The phone returned an empty picture.')
      }
      saveBlob(blob, path.split('/').pop() ?? 'screenshot.png')
      await shell(adb, `rm -f ${quoteShellArg(path)}`).catch(() => '')
    } catch (e) {
      setControlError(
        e instanceof Error ? e.message : 'The screenshot did not work.',
      )
    } finally {
      setShotBusy(false)
    }
  }

  function startRecording() {
    const canvas = canvasRef.current
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setControlError('This browser cannot record the screen.')
      return
    }
    const stream = canvas.captureStream(30)
    const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    const type = types.find((item) => MediaRecorder.isTypeSupported(item)) ?? ''
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(
        stream,
        type ? { mimeType: type, videoBitsPerSecond: 6_000_000 } : undefined,
      )
    } catch {
      setControlError('This browser cannot record the screen.')
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    chunksRef.current = []
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunksRef.current.push(event.data)
    }
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' })
      if (blob.size) saveBlob(blob, `my-andro-${Date.now()}.webm`)
      stream.getTracks().forEach((track) => track.stop())
      setRecording(false)
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
    recorder.start(1000)
    recorderRef.current = recorder
    setRecording(true)
    setSeconds(0)
    setControlError('')
    timerRef.current = window.setInterval(() => {
      setSeconds((value) => value + 1)
    }, 1000)
  }

  function stopRecording() {
    recorderRef.current?.stop()
    recorderRef.current = null
  }

  /** Run phone commands one at a time, so a fast drag cannot flood the link. */
  function send(task: () => Promise<unknown>) {
    queueRef.current = queueRef.current
      .then(task)
      .then(() => setControlError(''))
      .catch((e: unknown) => {
        setControlError(
          e instanceof Error ? e.message : 'The phone did not take the command.',
        )
      })
  }

  /** Taps and swipes need the phone size. Read it again on demand. */
  async function readSize() {
    setSizeChecking(true)
    setSizeError('')
    try {
      const size = await readScreenSize(adb)
      setScreen(size)
      if (!size) {
        setSizeError('The phone sent no answer to "wm size".')
      }
    } catch (e) {
      setScreen(null)
      setSizeError(
        e instanceof Error ? e.message : 'The phone did not answer.',
      )
    } finally {
      setSizeChecking(false)
    }
  }

  function pointOnPhone(clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas || !screen) return null
    const rect = canvas.getBoundingClientRect()
    const video = {
      width: stats?.width || canvas.width,
      height: stats?.height || canvas.height,
    }
    return toDevicePoint(
      screen,
      video,
      (clientX - rect.left) / rect.width,
      (clientY - rect.top) / rect.height,
    )
  }

  /**
   * Hold one finger down on the phone and move it with the pointer. A hold
   * without a move becomes a long press. Old Android has no motion event, so
   * the finger is drawn with one tap or swipe at the end.
   */
  async function runGesture(gesture: Gesture) {
    const down = await shellWithStatus(
      adb,
      `input motionevent DOWN ${Math.round(gesture.from.x)} ${Math.round(gesture.from.y)}`,
    ).catch(() => ({ ok: false, code: -1, output: '' }))
    if (!down.ok) {
      while (gesture.active) await pause(16)
      if (gesture.moved) {
        await swipe(
          adb,
          gesture.from,
          gesture.latest,
          Date.now() - gesture.startedAt,
        )
      } else {
        await tap(adb, gesture.from.x, gesture.from.y)
      }
      return
    }
    try {
      let sent = gesture.from
      while (gesture.active) {
        if (gesture.latest.x !== sent.x || gesture.latest.y !== sent.y) {
          await touch(adb, 'MOVE', gesture.latest)
          sent = gesture.latest
        } else {
          await pause(16)
        }
      }
    } finally {
      await touch(adb, 'UP', gesture.latest).catch(() => '')
    }
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!running) return
    event.preventDefault()
    if (!screen) {
      setControlError(
        'The touch was not sent, because the phone screen size is unknown. Press “Read size again”.',
      )
      return
    }
    const point = pointOnPhone(event.clientX, event.clientY)
    if (!point) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const gesture: Gesture = {
      active: true,
      from: point,
      latest: point,
      clientX: event.clientX,
      clientY: event.clientY,
      startedAt: Date.now(),
      moved: false,
    }
    gestureRef.current = gesture
    send(() => runGesture(gesture))
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current
    if (!gesture?.active) return
    const point = pointOnPhone(event.clientX, event.clientY)
    if (!point) return
    gesture.latest = point
    if (
      Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) >
      10
    ) {
      gesture.moved = true
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current
    if (!gesture) return
    const point = pointOnPhone(event.clientX, event.clientY)
    if (point) gesture.latest = point
    gesture.active = false
    gestureRef.current = null
  }

  async function start() {
    const canvas = canvasRef.current
    if (!canvas) return
    setStarting(true)
    setError('')
    setStats(null)
    setControlError('')
    try {
      const session = await startMirror(
        adb,
        canvas,
        { maxFps, maxSize, bitRate },
        setStats,
      )
      sessionRef.current = session
      setRunning(true)
      canvas.dataset.live = '1'
      void readSize()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'The mirror did not start. Check the USB link.',
      )
    } finally {
      setStarting(false)
    }
  }

  async function stop() {
    const session = sessionRef.current
    sessionRef.current = null
    setRunning(false)
    if (canvasRef.current) delete canvasRef.current.dataset.live
    await session?.stop()
  }

  async function handleDrop(files: File[]) {
    if (!files.length) return
    setDropBusy(true)
    setDropError('')
    setDropMessage('')
    const installed: string[] = []
    const pushed: string[] = []
    for (const file of files) {
      try {
        if (file.name.toLowerCase().endsWith('.apk')) {
          setDropMessage(`Installing ${file.name}…`)
          const result = await installApk(adb, file, () => {})
          if (!result.ok) throw new Error(result.output)
          installed.push(file.name)
        } else {
          setDropMessage(`Sending ${file.name}…`)
          const remote = remotePathFor('/sdcard/Download', file.name)
          await pushFile(adb, file, remote, () => {})
          await shell(
            adb,
            `am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d ${quoteShellArg(`file://${remote}`)}`,
          ).catch(() => '')
          pushed.push(file.name)
        }
      } catch (e) {
        setDropError(
          e instanceof Error ? `${file.name}: ${e.message}` : `${file.name}: failed.`,
        )
      }
    }
    const parts: string[] = []
    if (installed.length) parts.push(`Installed ${installed.length} APK.`)
    if (pushed.length)
      parts.push(
        `Sent ${pushed.length} file${pushed.length === 1 ? '' : 's'} to Download.`,
      )
    if (parts.length) setDropMessage(parts.join(' '))
    setDropBusy(false)
  }

  return (
    <div className="view">
      <div className="head-row">
        <div className="view-head">
          <p className="eyebrow">Live view</p>
          <h1>Screen mirror</h1>
          <p className="lede">
            The phone sends an H.264 stream and your graphics card draws it. The
            first start copies a small server file to the phone, so it takes a
            few seconds.
          </p>
        </div>
        {running ? (
          <button className="btn btn--danger" onClick={() => void stop()}>
            Stop mirror
          </button>
        ) : (
          <button
            className="btn btn--primary"
            disabled={starting}
            onClick={() => void start()}
          >
            {starting ? 'Starting…' : 'Start mirror'}
          </button>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {dropBusy && <p className="notice">{dropMessage || 'Working…'}</p>}
      {!dropBusy && dropMessage && <p className="notice">{dropMessage}</p>}
      {dropError && <p className="error">{dropError}</p>}
      <p className="small muted">
        Drop .apk files here to install them, or photos, .zip, .mp4 and
        documents to send them to /sdcard/Download.
      </p>

      <div className="metrics">
        <div className="metric">
          <span className="k">Frame rate</span>
          <span className="v">
            {stats ? stats.fps : '—'}
            <small>fps</small>
          </span>
        </div>
        <div className="metric">
          <span className="k">Resolution</span>
          <span className="v">
            {stats ? `${stats.width}×${stats.height}` : '—'}
          </span>
        </div>
        <div className="metric">
          <span className="k">Frames drawn</span>
          <span className="v">{stats ? stats.framesRendered : '—'}</span>
        </div>
        <div className="metric">
          <span className="k">Skipped</span>
          <span className="v">{stats ? stats.framesSkipped : '—'}</span>
        </div>
      </div>

      <div
        className={`stage ${dropOver ? 'stage--over' : ''}`}
        style={dropOver ? { borderColor: 'var(--accent, #2d6cdf)' } : undefined}
        onDragOver={(event) => {
          event.preventDefault()
          setDropOver(true)
        }}
        onDragLeave={() => setDropOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDropOver(false)
          void handleDrop([...event.dataTransfer.files])
        }}
      >
        <canvas
          ref={canvasRef}
          width={360}
          height={720}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            if (gestureRef.current) gestureRef.current.active = false
            gestureRef.current = null
          }}
        />
        {!running && (
          <p className="stage-hint">
            <strong>{starting ? 'Waiting for first frame' : 'No signal'}</strong>
            {starting
              ? 'The phone is preparing the stream.'
              : 'Press “Start mirror” to show the phone screen here.'}
          </p>
        )}
      </div>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Control</h3>
            <p className="card-note">
              Tap the picture to tap the phone. Press and hold to long press.
              Drag to move your finger on the phone. The phone does the work, so
              the screen reacts a moment later.
            </p>
          </div>
          <div className="field-row">
            {running && (
              <span className="chip">
                {sizeChecking
                  ? 'Reading size…'
                  : screen
                    ? `${screen.width}×${screen.height}`
                    : 'Size unknown'}
              </span>
            )}
            <span className="chip">
              {running
                ? screen
                  ? 'Tap the picture'
                  : 'Taps are off'
                : 'Mirror is off'}
            </span>
          </div>
        </div>

        {running && !screen && (
          <div className="control-problem">
            <p className="error">
              The phone did not send its screen size, so taps and swipes cannot
              be placed on the screen. Nothing is broken: read the size again
              below. The buttons underneath still work.
              {sizeError ? ` ${sizeError}` : ''}
            </p>
            <button
              className="btn btn--sm"
              disabled={sizeChecking}
              onClick={() => void readSize()}
            >
              {sizeChecking ? 'Reading…' : 'Read size again'}
            </button>
          </div>
        )}

        <div className="field-row">
          <input
            type="text"
            value={text}
            placeholder="Type on the phone (English only)…"
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') sendText()
            }}
          />
          <button
            className="btn btn--sm"
            disabled={!text.trim()}
            onClick={sendText}
          >
            Send text
          </button>
          <button
            className="btn btn--sm"
            onClick={() => send(() => pressKey(adb, KEY_ENTER))}
          >
            Enter
          </button>
          <button
            className="btn btn--sm"
            onClick={() => send(() => pressKey(adb, KEY_DELETE))}
          >
            Delete
          </button>
        </div>
        {typeError && <p className="small muted">{typeError}</p>}

        <div className="field-row">
          {KEYS.map((key) => (
            <button
              key={key.code}
              className="btn btn--sm"
              onClick={() => send(() => pressKey(adb, key.code))}
            >
              {key.label}
            </button>
          ))}
        </div>
        <p className="card-note">
          The buttons work with or without the mirror. Volume and Power send a
          normal key press.
        </p>
        {controlError && <p className="error">{controlError}</p>}
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Capture</h3>
            <p className="card-note">
              The screenshot is the full phone screen, not the small picture. A
              recording saves a WebM file of the picture.
            </p>
          </div>
          {recording && (
            <span className="chip chip--danger">REC {seconds}s</span>
          )}
        </div>
        <div className="field-row">
          <button
            className="btn btn--sm"
            disabled={shotBusy}
            onClick={() => void screenshot()}
          >
            {shotBusy ? 'Saving…' : 'Save screenshot'}
          </button>
          {recording ? (
            <button className="btn btn--sm btn--danger" onClick={stopRecording}>
              Stop recording
            </button>
          ) : (
            <button className="btn btn--sm" disabled={!running} onClick={startRecording}>
              Record the picture
            </button>
          )}
          {!running && <span className="pkg-sub">Start the mirror to record.</span>}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="stack">
            <h3>Stream settings</h3>
            <p className="card-note">
              Changes apply the next time you start the mirror.
            </p>
          </div>
          <span className="chip">{running ? 'Live — stop to change' : 'Editable'}</span>
        </div>
        <div className="field-row">
          <label className="select">
            Frame cap
            <select
              value={maxFps}
              disabled={running || starting}
              onChange={(event) => setMaxFps(Number(event.target.value))}
            >
              <option value={0}>Device default</option>
              <option value={30}>30 fps</option>
              <option value={60}>60 fps</option>
              <option value={90}>90 fps</option>
              <option value={120}>120 fps</option>
            </select>
          </label>
          <label className="select">
            Longest side
            <select
              value={maxSize}
              disabled={running || starting}
              onChange={(event) => setMaxSize(Number(event.target.value))}
            >
              <option value={0}>Native</option>
              <option value={1080}>1080 px</option>
              <option value={720}>720 px</option>
              <option value={480}>480 px</option>
            </select>
          </label>
          <label className="select">
            Bit rate
            <select
              value={bitRate}
              disabled={running || starting}
              onChange={(event) => setBitRate(Number(event.target.value))}
            >
              <option value={4_000_000}>4 Mbps</option>
              <option value={8_000_000}>8 Mbps</option>
              <option value={16_000_000}>16 Mbps</option>
              <option value={24_000_000}>24 Mbps</option>
            </select>
          </label>
        </div>
        <p className="small muted">
          The real rate is capped by the phone encoder and the USB link, not only
          by the frame cap. Turn the phone to change the picture size.
        </p>
      </section>
    </div>
  )
}
