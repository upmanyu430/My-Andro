# My Andro

Android tools in one browser tab: specifications, bloatware removal, APK
install and a screen mirror. The page speaks ADB over WebUSB, so there is no
local program, no `adb` binary and usually no driver.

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
cable, then press "Connect phone".

## How it works

- `src/client/lib/adb.ts` — WebUSB device picker and ADB session
  ([Tango / ya-webadb](https://github.com/yume-chan/ya-webadb), MIT license).
- `src/client/lib/device.ts` — reads `getprop`, battery, storage, screen and
  refresh data, and writes the refresh rate.
- `src/client/lib/packages.ts` — reads the package list, marks protected
  packages, removes with `pm uninstall --user 0`, restores with
  `cmd package install-existing`. The undo log stays in this browser.
- `src/client/lib/apk.ts` — pushes an APK with the ADB sync protocol, installs
  with `pm install -r -t`, then deletes the copy.
- `src/client/lib/mirror.ts` — pushes the scrcpy server
  (`public/scrcpy-server-v3.3.3`, Apache-2.0) and draws its H.264 stream with
  WebCodecs and WebGL.
- `src/worker/app.ts` — health route and static files only. No data is stored
  on a server.

## Limits

- Chrome or Edge only. WebUSB needs a secure origin (https or localhost).
- 90 Hz is only possible if the phone panel supports it. The mirror frame cap
  and the phone encoder limit the real rate.
- A web page cannot install a driver. The Drivers tab explains the manual
  steps.
