# My Andro

A browser-based Android control deck built around **ADB over WebUSB**. Inspect devices, remove bloatware, browse files, install APKs, read logcat, mirror and control the screen, monitor battery/SoC telemetry, and check Windows USB drivers—without installing a local `adb` binary or helper program.

## Features

| Tab | What it does |
| :--- | :--- |
| **Connect** | Pairs Android devices over WebUSB, runs a 6-point connection diagnostic, and lets you connect multiple phones and switch between them from the sidebar. |
| **Device info** | Reads hardware specs (`getprop`, RAM, `/data` storage, display, density, uptime, battery) and lets you pin or reset the display refresh rate (`60` / `90` / `120` Hz or automatic). |
| **Debloat** | Lists system and user packages categorized as **Safe pick**, **Check first**, or **Protected**. Supports uninstalling (`pm uninstall --user 0`), disabling (`pm disable-user --user 0`), optional APK backup before removal, vendor presets, and a per-device undo log saved in `localStorage`. |
| **Files** | Drag-and-drop APK installer (`pm install -r -t`) and file uploader to `/sdcard/Download`, plus a remote file browser (open, save, rename, delete, create folder) and best-effort app data backup/restore. |
| **Logcat** | Reads the last 300 lines of `logcat` on demand or on a 3-second live interval, with fast client-side filtering and log clearing. |
| **Mirror** | Pushes the bundled `scrcpy-server-v3.3.3` and renders the H.264 stream with WebCodecs + WebGL. Includes touch/drag/swipe control, text & key injection, full-resolution screenshots, WebM canvas recording, stream settings, and drag-and-drop APK/file push. |
| **Power** | Live battery and SoC telemetry (level, status, health, temperature, voltage, current, charge counter, CPU frequencies, thermal zone) updating every 2 seconds with a 10-reading battery history. |
| **Drivers** | Manual Windows driver setup steps, a read-only PowerShell check script, a Windows restore-point command, and live version checks for Google `platform-tools` and the Google USB driver. |

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite 8
- **ADB & Mirroring:** [Tango (`@yume-chan/*`)](https://github.com/yume-chan/ya-webadb) (MIT) and `scrcpy-server-v3.3.3` (Apache-2.0)
- **Worker:** Hono on Cloudflare Workers (`ASSETS` binding for SPA serving)
- **Tooling & Tests:** Bun, Playwright

## Requirements

- **Chrome** or **Edge** on a desktop computer (WebUSB is not supported in Safari or Firefox).
- A **secure origin** (`https://` or `http://localhost`).
- **Open in its own tab**—iframes block the browser's USB permission prompt.
- **USB debugging** enabled on the Android device and a **data-capable USB cable**.

## Getting Started

```sh
bun install
bun run dev
```

### Verification

```sh
bun run typecheck   # Type-checks client, worker, and tests
bun test            # Runs Bun unit tests in tests/
bun run build       # Builds the app and strips metadata/source maps from dist/
```

To run the Playwright smoke test (`e2e/smoke.spec.ts`):

```sh
npx playwright test
```

## Project Structure

```text
src/
  client/
    main.tsx                    # App shell, sidebar, theme toggle, multi-device state
    style.css                   # Light/dark theme styles
    components/
      ConnectionCheck.tsx       # 6-step USB & ADB diagnostics
      DeviceInfo.tsx            # Hardware specs & refresh rate control
      Debloat.tsx               # Package list, presets, batch removal, undo log
      FilesTab.tsx              # Transfer queue, APK install, file browser, backup/restore
      LogcatTab.tsx             # Logcat viewer with live polling & client-side filter
      MirrorTab.tsx             # scrcpy mirror, input controls, screenshot & recording
      PowerTab.tsx              # Live battery & SoC telemetry
      DriversTab.tsx            # Driver catalog, PowerShell script & restore point helper
    lib/
      adb.ts                    # WebUSB connect, shell, quoteShellArg, shellWithStatus
      device.ts                 # Device properties, battery, storage, display & refresh rate
      packages.ts               # Package listing, safety rules, uninstall/disable/restore log
      bloat.ts                  # Known app names, notes, and vendor presets
      files.ts                  # Chunked ADB sync push/pull & directory listing
      apk.ts                    # APK push, pm install -r -t, and temp cleanup
      mirror.ts                 # scrcpy server push + WebCodecs/WebGL rendering
      controls.ts               # Screen size mapping, tap/swipe/motionevent & key input
      power.ts                  # Battery & SoC telemetry parsing
      diagnose.ts               # Connection checks & OEM driver hints
      drivers.ts                # Driver metadata & PowerShell check script
      download.ts               # Browser Blob download helper
  worker/
    app.ts                      # Hono worker (/api/health, /api/drivers/latest, SPA fallback)
    index.ts                    # Worker entrypoint
public/
  scrcpy-server-v3.3.3          # Bundled scrcpy server binary
tests/                          # Bun unit tests
e2e/                            # Playwright smoke test
```

## Worker API

The backend is stateless and stores no device or user data:

- `GET /api/health` — Returns `{ "ok": true, "device": "webusb" }`.
- `GET /api/drivers/latest` — Fetches the latest Windows `platform-tools` version and Google USB driver package metadata from Google (cached for 30 minutes).

All ADB communication stays directly between your browser tab and your phone over USB.

## Known Limits

- **Browsers:** Chrome or Edge on desktop only.
- **Refresh rate & mirror FPS:** Refresh rate pinning only works if the phone panel supports it. Mirror frame rate depends on the phone's hardware encoder and USB link.
- **App data backup/restore:** Accessing `/data/data` generally requires root on modern Android builds.
- **Drivers:** Browsers cannot install OS drivers; the Drivers tab provides manual instructions and verification commands.
- **Dark/light theme:** Persisted locally under `my-andro.theme`.
