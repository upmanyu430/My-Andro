# My Andro

Android tools in one browser tab: device specifications, bloatware removal,
APK install, file transfer, logcat, screen mirroring, live power telemetry and
driver help. The page speaks ADB over WebUSB, so there is no local program, no
`adb` binary and usually no driver.

## Start and check

```sh
bun install
bun run dev
bun run typecheck
bun test
bun run build
```

## Use it

Open the page in Chrome or Edge on a computer, in its own tab. A frame blocks
the USB permission prompt. Turn on USB debugging on the phone, plug in the
cable, then press "Connect phone". You can connect multiple phones and switch
between them from the sidebar.

## How it works

- `src/client/lib/adb.ts` — WebUSB device picker, ADB session
  ([Tango / ya-webadb](https://github.com/yume-chan/ya-webadb), MIT license),
  shell quoting and exit-status helpers.
- `src/client/lib/device.ts` — reads `getprop`, battery, storage, screen and
  refresh data, and writes the refresh rate.
- `src/client/lib/packages.ts` — reads the package list, marks protected
  packages, removes with `pm uninstall --user 0`, disables with
  `pm disable-user --user 0`, and restores with `cmd package install-existing`.
  The undo log stays in this browser.
- `src/client/lib/files.ts` & `src/client/lib/apk.ts` — browses directories,
  pushes/pulls files over the ADB sync protocol, and installs APKs with
  `pm install -r -t` before deleting the temporary copy.
- `src/client/lib/power.ts` — reads live battery and SoC telemetry from
  `dumpsys battery`, `getprop`, and sysfs.
- `src/client/lib/mirror.ts` — pushes the scrcpy server
  (`public/scrcpy-server-v3.3.3`, Apache-2.0) and draws its H.264 stream with
  WebCodecs and WebGL.
- `src/worker/app.ts` — health route (`/api/health`), latest driver check
  (`/api/drivers/latest`), and static files only. No user data is stored on a
  server.

## Limits

- Chrome or Edge only. WebUSB needs a secure origin (https or localhost).
- 90 Hz is only possible if the phone panel supports it. The mirror frame cap
  and the phone encoder limit the real rate.
- A web page cannot install a driver. The Drivers tab explains the manual
  steps.
