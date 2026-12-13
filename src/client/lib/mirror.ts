import type { Adb } from '@yume-chan/adb'
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from '@yume-chan/adb-scrcpy'
import { DefaultServerPath } from '@yume-chan/scrcpy'
import {
  WebCodecsVideoDecoder,
  WebGLVideoFrameRenderer,
} from '@yume-chan/scrcpy-decoder-webcodecs'

export type MirrorSettings = {
  maxFps: number
  maxSize: number
  bitRate: number
}

export type MirrorStats = {
  fps: number
  width: number
  height: number
  framesRendered: number
  framesSkipped: number
}

export type MirrorSession = {
  stop: () => Promise<void>
}

export const SERVER_FILE = 'scrcpy-server-v3.3.3'

/** Push the scrcpy server to the phone. It is cached by the browser. */
async function pushServer(adb: Adb): Promise<void> {
  const response = await fetch(`${import.meta.env.BASE_URL}${SERVER_FILE}`)
  if (!response.ok || !response.body) {
    throw new Error('Could not load the mirror server file.')
  }
  const blob = await response.blob()
  await AdbScrcpyClient.pushServer(
    adb,
    blob.stream() as never,
    DefaultServerPath,
  )
}

export async function startMirror(
  adb: Adb,
  canvas: HTMLCanvasElement,
  settings: MirrorSettings,
  onStats: (stats: MirrorStats) => void,
): Promise<MirrorSession> {
  if (!WebCodecsVideoDecoder.isSupported || !WebGLVideoFrameRenderer.isSupported) {
    throw new Error(
      'This browser cannot decode the mirror. Use a recent Chrome or Edge.',
    )
  }

  await pushServer(adb)

  const options = new AdbScrcpyOptions3_3_3({
    audio: false,
    control: false,
    maxFps: settings.maxFps,
    maxSize: settings.maxSize,
    videoBitRate: settings.bitRate,
    tunnelForward: false,
    powerOn: true,
    clipboardAutosync: false,
    sendDeviceMeta: true,
  })

  const client = await AdbScrcpyClient.start(adb, DefaultServerPath, options)
  const video = await client.videoStream
  if (!video) {
    await client.close()
    throw new Error('The phone did not send a video stream.')
  }

  const renderer = new WebGLVideoFrameRenderer(canvas)
  const decoder = new WebCodecsVideoDecoder({
    codec: video.metadata.codec,
    renderer,
  })

  const pipe = video.stream
    .pipeTo(decoder.writable)
    .catch((error: unknown) => {
      console.warn('Mirror stream stopped', error)
    })

  let lastFrames = 0
  let lastTime = performance.now()
  const timer = window.setInterval(() => {
    const now = performance.now()
    const seconds = (now - lastTime) / 1000
    const frames = decoder.framesRendered
    onStats({
      fps: seconds > 0 ? Math.round(((frames - lastFrames) / seconds) * 10) / 10 : 0,
      width: decoder.width,
      height: decoder.height,
      framesRendered: frames,
      framesSkipped: decoder.framesSkipped,
    })
    lastFrames = frames
    lastTime = now
  }, 1000)

  return {
    async stop() {
      window.clearInterval(timer)
      try {
        await client.close()
      } catch {
        // The phone may already have closed the stream.
      }
      decoder.dispose()
      await pipe
    },
  }
}
