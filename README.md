# Armada QuickShare — Decky plugin

Google Quick Share for Linux gaming handhelds, generalized from
**[HHHHanasak1/decky-quickshare](https://github.com/HHHHanasak1/decky-quickshare)**:
a Rust `qsd` daemon built on [`rqs_lib`](https://github.com/ignotusbucius/open-quickshare)
(itself based on [Martichou/rquickshare](https://github.com/Martichou/rquickshare)),
Steam share-sheet integration, and a Wi-Fi Direct bandwidth upgrade on a second
interface.

Works on Armada OS (Fedora bootc, `/var/home/<user>`), SteamOS, Bazzite and friends.

## What you get

**Headless Quick Share service (the main path)**

- Receive and send files, text and links with nearby Android phones and Windows PCs,
  in Game Mode, with no game interrupted.
- A **Quick Share** entry in Steam's own share sheet: screenshots and clips get a
  "Quick Share" option; Steam exports the file itself, the plugin offers it to a
  nearby device.
- **Wi-Fi Direct bandwidth upgrade**: when sender and receiver are not on the same
  Wi-Fi, transfers upgrade from Bluetooth to a temporary DIRECT-xx group hosted on a
  *second* wireless interface, so the handheld's own Wi-Fi connection is never
  interrupted.
- Consent, PIN and progress shown in the Quick Access menu and toasts; incoming
  transfers can be auto-accepted.
- Daemon auto-restarts if it ever dies; Deep Idle (screen off) integration.

## Generalization (no handheld-specific hardcoding)

- **User detection** from `/etc/passwd`: prefers `armada`, then `deck`, then the
  first regular user (uid ≥ 1000). Home comes from passwd itself, so Fedora bootc's
  `/var/home/<user>` just works. The daemon runs as that user; `XDG_RUNTIME_DIR`,
  D-Bus and `HOME` are derived from the detected uid.
- **Wireless detection** at runtime in `p2p.py`:
  - base interface = first connected managed/station interface from `iw dev`
    (no `wlan0` hardcoding);
  - phy resolved via `/sys/class/net/<iface>/phy80211/index` (no `phy0` hardcoding);
  - group channel follows the base interface's band: GO on 2.4 GHz while the STA is
    on 5 GHz (dual-band concurrent), or sharing the STA's channel if it's already on
    2.4 GHz;
  - regulatory country read from `iw reg get` (no hardcoded `JP`).
- **Device name** defaults to the system hostname (settings let you change it).

## Verifying your PHY can run the Wi-Fi Direct group

The bandwidth-upgrade group needs the phy to host a station connection and a P2P GO
at the same time. Check on the device:

```sh
iw list | grep -A 8 "valid interface combinations"
```

You want to see something like `{ managed + P2P-GO } <= 2` with `channels <= 2`
(multi-channel concurrency). Qualcomm Wi-Fi 6/7 combos (FastConnect 6800 on the
Thor Lite / SD865, FastConnect 7800-class Wi-Fi 7 on Thor Base/Pro/Max / SD8 Gen 2)
typically report exactly this, and DBS-class radios can run the STA on 5 GHz while
the GO sits on 2.4 GHz. Also useful:

```sh
iw dev                      # lists interfaces and their types (what the plugin picks from)
iw phy phy0 info | grep -A 4 "software interface modes"
```

Notes:

- Only one P2P-device wdev may exist per phy; the plugin deletes any existing one.
- 5 GHz is NO_IR for a GO in most regions, so off-LAN groups land on 2.4 GHz.
- If your combos show `channels <= 1` (rare), the GO shares the STA's channel when
  the STA is on 2.4 GHz; off-channel groups will simply fail with a clear error in
  the log.

## Architecture

```
src/index.tsx        Decky panel: send/receive UI, visibility, settings
src/sharesheet.tsx   Hooks Steam's share sheet (screenshots/clips) to add "Quick Share"
main.py              Backend: supervises the qsd daemon, relays events, hosts Wi-Fi Direct groups
p2p.py               Wi-Fi Direct group host (wpa_supplicant + tiny built-in DHCP server)
daemon/              qsd: Rust wrapper around rqs_lib, JSON lines on stdin/stdout
  patches/           Changes to rqs_lib (hotspot provider hook + hidden-receiver reporting)
bin/qsd              Built daemon (run daemon/build.sh)
```

## Building

Needs Rust (`rustup`) and pnpm v9:

```sh
pnpm install
pnpm run build            # frontend -> dist/
./daemon/build.sh         # clones+patches rqs_lib into daemon/vendor/, builds -> bin/qsd-<arch>
```

`build.sh` builds for the host architecture and — when `aarch64-linux-gnu-gcc` is
installed — also cross-builds for aarch64, producing `bin/qsd-x86_64` and
`bin/qsd-aarch64`. The backend picks the right one at runtime via
`uname -m`. The distribution zip ships both, so the same zip works on x86_64 and
ARM devices (Thor, Odin, Retroid…):

```sh
# optional: enable the aarch64 cross-build on a build machine
sudo apt install gcc-aarch64-linux-gnu   # or the distro equivalent
```

## Installing

Zip layout (one top-level folder):

```
armada-quickshare-v<version>.zip
└── armada-quickshare/
    ├── plugin.json
    ├── package.json
    ├── main.py
    ├── p2p.py
    ├── dist/index.js
    └── bin/
        ├── qsd-x86_64
        └── qsd-aarch64
```

Install via Decky (**Plugins → ⋮ → Install from URL/file**) or copy the folder into
the Decky plugins directory (`~/homebrew/plugins/` or `/home/<user>/homebrew/plugins/`)
and restart the plugin loader.

## Cleaning build files

After building in place, the plugin folder can hold ~550 MB of regenerable
artifacts (`daemon/target` ≈ 380 MB, `node_modules` ≈ 160 MB, `daemon/vendor`
≈ 8 MB). Clean them with the bundled script (run it on the build machine —
that's where the artifacts live):

```sh
cd <plugin-folder>
./clean.sh          # clean in place
./clean.sh --size   # ...and print a size summary afterwards
```

It removes `node_modules`, `__pycache__`, `daemon/target` and `daemon/vendor`,
keeping `dist/` and `bin/` (the deploy artifacts).

Rebuild recipe after cleaning:

```sh
pnpm install && pnpm run build   # frontend (~2 s)
./daemon/build.sh                # daemon (~45 s, cross-builds aarch64 too)
```

## Usage

1. Open Quick Access → **Quick Share**. The service autostarts; visibility defaults
   to "Visible to everyone".
2. On your phone: share → Quick Share → pick the handheld. Accept the transfer in
   the Quick Access menu (a toast jumps you there) or enable Auto-accept.
3. Screenshots/clips: Media → select → **Quick Share**.
4. Off the same Wi-Fi? The plugin automatically brings up a DIRECT-xx group on a
   second interface for the transfer; your own Wi-Fi stays connected.

## Troubleshooting

- **`qsd binary missing`** — run `./daemon/build.sh` (it must copy into `bin/`).
- **No endpoints found** — Bluetooth must be on (BLE discovery); both devices on
  the same Wi-Fi for LAN transfers; check the Decky plugin log.
- **Wi-Fi Direct upgrade fails** — the failing step and its error go to the
  Decky plugin log (full traceback via `decky.logger.exception`). Common causes:
  - `wpa_supplicant is not installed` — install it (dnf/apt/pacman);
  - `p2p_group_add failed on every channel variant` — the phy can't run STA +
    GO together; `iw list` combinations (above) tell you what it supports;
  - the log line `p2p: base iface <x> on phy<N> @ <freq> MHz, country <CC>`
    shows what was detected, and `p2p: group add attempts:` lists every tried
    channel/width variant with its result.
- **Contacts-only receivers** — set "Who can share with you" to "Everyone" on the
  phone; contacts visibility needs a Google-issued certificate third-party clients
  can't hold.

## Changelog

- **v1.1.6** — Renamed the plugin to **Armada QuickShare** to match the
  armada-quickshare repo and artifact naming: plugin.json name (Decky's
  install/settings identity), panel section title, toasts, and the README
  title. Phone-side "Quick Share" references (the Android/Windows app and its
  settings) are unchanged — that's Google's branding.
- **v1.1.5** — Settings panel slimmed down: the save location is now editable
  right in the panel (a leading `~` expands to the user's home, and changing it
  restarts the service so `qsd` picks up the new `QSD_DOWNLOAD`); the in-panel
  "Show log" view is gone — the Decky plugin log has everything; the "Test
  Wi-Fi Direct group" button was removed from the UI (the `wifi_direct_test()`
  backend callable remains for debugging via the API console); and "Restart
  service" is now always visible.
- **v1.1.4** — Wi-Fi Direct bring-up fix on Qualcomm (ath12k): `iw`'s plain
  `type ap` keyword maps to `NL80211_IFTYPE_UNSPECIFIED` and returns rc 2
  *without creating a vif* (it only prints the hostapd hint), so the P2P vif
  recycled from managed never came up. The vif is now created with `__ap` — a
  real `NL80211_IFTYPE_AP` vif (rc 0) that coexists with the base STA's single
  STATION slot and still gives wpa_supplicant a P2P-GO. The fallback order is
  managed → `__ap` → `__p2pgo`, and the chosen type is reused when the vdev is
  recycled between wpa_supplicant attempts.
- **v1.1.3** — Wi-Fi Direct bring-up on Qualcomm (ath12k): a phy's interface
  combinations allow exactly one *managed* (STATION) vif, and the connected
  base STA already holds that slot — so a second managed vif failed to come UP
  with "Device or resource busy" (EBUSY). The P2P vif is now created as managed
  when possible and recycled through `ap` when the STATION slot is taken (both
  coexist with one STATION vif and still give wpa_supplicant a P2P-GO). The
  bring-up log now reports the base iface type and the phy's valid interface
  combinations, plus the vif's `iw dev ... info` after creation.
- **v1.1.2** — Wi-Fi Direct bring-up robustness: the second interface is brought
  up with `ip link set ... up` (with retries) *before* wpa_supplicant starts —
  freshly created vdevs can be briefly "busy" (EBUSY) on some drivers, which
  made wpa_supplicant fail with "Failed to initialize driver interface";
  wpa_supplicant start now runs up to 3 attempts, each recycling the vdev
  (delete + re-add + link up), and stale control sockets are cleared between
  attempts.
- **v1.1.1** — Wi-Fi Direct detection hardening: `iw` is located in the usual
  sbin paths when it is missing from PATH; interface detection now merges
  `iw dev` with a sysfs scan (`/sys/class/net/*/wireless`), so an empty or
  failing `iw dev` no longer aborts bring-up; phy resolution falls back to any
  wireless interface's `phy80211` index; `iw dev` is logged with its return
  code, stderr and the sysfs list for diagnostics.
- **v1.1.0** — Wi-Fi Direct hardening: the test button reports the exact
  failing step (full traceback in the plugin log instead of a bare exception);
  leftover `qsp2p0` interfaces from crashed runs are cleaned before bring-up;
  `wpa_supplicant -B` no longer risks blocking on capture pipes; `p2p_group_add`
  tries several channel/width variants; group-interface detection falls back to
  an `iw dev` type scan; firewalld checks never raise; DHCP bind errors are
  reported clearly. Frontend: fixed an unterminated JSX expression in the
  Settings section (the "Restart service" row), added the classic-runtime
  `types.d.ts`, and `tsc --noEmit` is now clean. Version numbers now iterate
  per release.
- **v1.0.0** — first universal release: generalized user/wireless/phy detection,
  headless rqs_lib daemon, Steam share-sheet hook, Wi-Fi Direct bandwidth
  upgrade on a second interface.

## Credits

- [HHHHanasak1/decky-quickshare](https://github.com/HHHHanasak1/decky-quickshare) — daemon
  architecture, share-sheet hook, Wi-Fi Direct approach
- [ignotusbucius/open-quickshare](https://github.com/ignotusbucius/open-quickshare) /
  [Martichou/rquickshare](https://github.com/Martichou/rquickshare) — the protocol engine
- [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) and the
  [decky-plugin-template](https://github.com/SteamDeckHomebrew/decky-plugin-template)