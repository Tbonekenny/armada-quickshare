# agents.md — quickshare-universal maintenance guide

> Working guide for AI coding agents (and human maintainers) of the
> **quickshare-universal** Decky plugin. Read this before changing anything: it
> captures the architecture, the build/release workflow, the hard-won Wi-Fi
> Direct internals, and the conventions that keep releases consistent.
> User-facing docs live in `README.md`; this file is the *engineering* companion.

---

## 1. What this is

**quickshare-universal** brings Google Quick Share (Nearby Share) to Linux
gaming handhelds in Game Mode, with no game interrupted. Three moving parts:

| Part     | Tech                        | Role |
|----------|-----------------------------|------|
| Frontend | React/TypeScript (`src/`)   | Decky panel + Steam share-sheet hook |
| Backend  | Python (`main.py`,`p2p.py`) | supervises the daemon, relays events, hosts Wi-Fi Direct groups |
| Daemon   | Rust `qsd` (`daemon/`)      | `rqs_lib` service: mDNS + TCP + BLE discovery, transfers |

Generalized for any Linux handheld (Armada OS / Fedora bootc, SteamOS, Bazzite):
user, wireless interface, phy, frequency and regulatory country are all detected
at runtime — nothing is hardcoded to `wlan0`/`phy0`.

Upstream references: [HHHHanasak1/decky-quickshare](https://github.com/HHHHanasak1/decky-quickshare)
(the generalized-from project), [ignotusbucius/open-quickshare](https://github.com/ignotusbucius/open-quickshare)
(`rqs_lib`), [Martichou/rquickshare](https://github.com/Martichou/rquickshare).

---

## 2. Repository layout

```
quickshare-universal/
├── plugin.json            Decky manifest (flags:["root"], api_version:1, publish metadata)
├── package.json           npm manifest — "version" is THE release number (bump per release)
├── tsconfig.json          TS config (moduleResolution:bundler, skipLibCheck, strict)
├── rollup.config.js       deckyPlugin({}) rollup preset
├── pnpm-lock.yaml
├── .gitignore             ignores node_modules/, daemon/target/, daemon/vendor/, caches
├── main.py                backend: daemon lifecycle, event relay, frontend API, wifi_direct_test()
├── p2p.py                 Wi-Fi Direct group host (wpa_supplicant + built-in DHCP server)
├── src/
│   ├── index.tsx          Decky panel: send/receive UI, visibility, settings (~300 lines)
│   ├── sharesheet.tsx     hooks Steam's share sheet to add "Quick Share" (~240 lines)
│   └── types.d.ts         classic-runtime JSX namespace shim (window.SP_REACT)
├── dist/                  frontend build output (index.js + index.js.map) — TRACKED, ships in zip
├── bin/                   qsd daemon binaries — TRACKED, ship in zip
│   ├── qsd-x86_64
│   └── qsd-aarch64
├── daemon/
│   ├── Cargo.toml         qsd crate (depends on rqs_lib via vendor/ path)
│   ├── Cargo.lock
│   ├── build.sh           builds host + (if cross-linker present) aarch64 -> bin/qsd-<arch>
│   ├── setup-vendor.sh    clones pinned open-quickshare into vendor/ + applies patches
│   ├── patches/           rqs_lib changes (hotspot-provider hook + hidden-receiver reporting)
│   └── src/main.rs        qsd: JSON-lines wrapper around rqs_lib (~277 lines)
├── clean.sh               removes regenerable artifacts (keeps dist/ and bin/)
└── README.md              user-facing docs + Changelog (newest-first)
```

---

## 3. Architecture & data flow

```
Steam UI / Quick Access menu
        │  decky.emit("qs_event", ...)  +  frontend API calls
        ▼
   main.py   (Decky backend, runs as root)
        │  JSON lines on qsd stdin/stdout
        ▼
   qsd daemon (Rust, runs as the detected desktop user)
        │  rqs_lib: mDNS + TCP + BLE
        ▼
   nearby devices (Android phones / Windows PCs)
```

- **Backend ↔ daemon.** `main.py::start_daemon()` spawns `bin/qsd-<arch>`
  (chosen by `os.uname().machine` via `_qsd_bin()`) as the desktop user, with
  `HOME`/`XDG_RUNTIME_DIR`/`DBUS_SESSION_BUS_ADDRESS` derived from the uid.
  Commands go in as JSON lines on stdin (`{"cmd":"discover","on":true}`); events
  come back on stdout (`{"ev":"endpoint",…}`, `{"ev":"transfer",…}`,
  `{"ev":"hotspot_up",…}`). The full protocol is the `Cmd` struct + match arms in
  `daemon/src/main.rs`. The backend auto-restarts qsd if it dies (`_monitor`).
- **Wi-Fi Direct.** When rqs_lib wants more bandwidth it emits
  `{"ev":"hotspot_up","req":N}`. `main.py::_hotspot_up` calls `P2PHost.up()`
  (`p2p.py`), which brings up a DIRECT-xx group on a *second* wireless
  interface, then answers `{"cmd":"hotspot_ready","req":N,…}`. The daemon waits
  up to 40 s for that answer (`install_hotspot_provider` in `main.rs`).
- **Settings** live in `decky.DECKY_PLUGIN_SETTINGS_DIR/settings.json`, merged
  over `DEFAULTS` in `main.py`. Changing `device_name`, `download_dir` or
  `wifi_direct` restarts the daemon (`set_settings`).
- **Steam share sheet.** `make_share_dir()` creates a timestamped dir under
  `~/.cache/quickshare/outbox`; Steam writes the export there and the panel
  offers it to a nearby device (`src/sharesheet.tsx`).

---

## 4. The Wi-Fi Direct path (the hard part)

`p2p.py::P2PHost._bring_up()` hosts a Wi-Fi Direct group on a second interface
so the handheld's own Wi-Fi keeps its network. Sequence:

1. **Detect** — `_iw_bin()` locates `iw` (PATH, then `/usr/sbin`, `/sbin`,
   `/usr/bin`); `_wireless_ifaces()` merges `iw dev` with a sysfs scan
   (`/sys/class/net/*/wireless`); `_base_iface()` prefers a *connected*
   managed/station iface; `_phy_of()` resolves the phy via
   `/sys/class/net/<iface>/phy80211/index`; `_base_freq()` reads the channel;
   `_reg_country()` reads `iw reg get`; `_iface_combos()` captures the phy's
   `interface combinations:` block from `iw list` (logged for diagnostics).
2. **Clean up** — delete any existing P2P-device wdev (only one allowed per
   phy) and any leftover `qsp2p0` from a crashed run.
3. **Create the vif** — try `iw phy <phy> interface add qsp2p0 type <t>` for
   `t` in **`managed` → `__ap` → `__p2pgo`**, then `ip link set qsp2p0 up`
   (retried ×10 @ 0.3 s — a fresh vdev can be briefly EBUSY). First type that
   links up wins; stored in `vif_type`.
4. **Start wpa_supplicant** — `wpa_supplicant -B -i qsp2p0 -D nl80211 -c <conf>
   -P <pidfile> -f <logfile>`, up to 3 attempts, each recycling the vdev with
   the winning `vif_type`.
5. **Form the group** — `wpa_cli p2p_group_add freq=<f> [ht40]` tried across
   channel variants; then wait for the group iface (`p2p-qsp2p0-N`) and
   `wpa_state=COMPLETED`.
6. **Address it** — `ip addr add 192.168.49.1/24 dev <group-iface>`, link up,
   add to firewalld's `trusted` zone if active; the built-in `DhcpServer`
   hands out 192.168.49.2–.200.

### ath12k (Qualcomm) constraints — why it looks like this

- **Single STATION slot.** ath12k's combinations are
  `#{ managed } <= 1, #{ AP, P2P-client, P2P-GO } <= 16`. The connected base STA
  (`wlp1s0`) holds that one STATION slot, so a *second* managed vif fails
  `ip link set up` with **EBUSY**. Fix: recycle the vif through **`__ap`** (a
  real `NL80211_IFTYPE_AP` vif), which coexists with one STATION vif.
- **`iw type ap` returns rc 2 without creating a vif.** In iw's `get_if_type()`,
  the plain keywords `ap`/`master` map to `NL80211_IFTYPE_UNSPECIFIED`, print
  the hostapd hint, and **return 2**; `handle_interface_add()` then returns
  early *before* the netlink message that creates the vif is sent. The raw
  keyword **`__ap`** maps to `NL80211_IFTYPE_AP` and returns 0 — use that.
  (`__p2pgo` → `NL80211_IFTYPE_P2P_GO` is the last-resort fallback.)
- **Channel choice.** A GO on 2.4 GHz while the STA sits on 5 GHz is the common
  dual-band-concurrent case (ath12k also exposes a `#channels <= 2` combination).
  `p2p_group_add` tries `[freq=2437, ht40]` then `[freq=2437]` first when the
  base is on 5 GHz, else shares the base channel. 5 GHz is NO_IR for a GO in
  most regions.

### Gotchas that bit us (don't re-learn these)

- `wpa_supplicant -B` daemonizes: point stdout/stderr at a file (`-f`), or
  inherited capture pipes make `subprocess.run` block until timeout.
- Decky is a PyInstaller bundle whose `LD_LIBRARY_PATH` points at its own older
  OpenSSL — `p2p.system_env()` restores `LD_LIBRARY_PATH_ORIG` so wpa_supplicant
  finds the right libssl (else: `version OPENSSL_3.2.0 not found`).
- Only one P2P-device wdev per phy; delete any existing one first.
- A freshly created vdev can be briefly EBUSY on `ip link set up` — retry.
- wpa_supplicant reports `wpa_state=COMPLETED` in `wpa_cli status` once the group
  is up — that is the readiness signal `_bring_up` waits for.
- wpa_supplicant on an AP-type vif is fine: its nl80211 driver flags it
  `static_ap`, runs `nl80211_setup_ap()`, and forms the GO on top.

---

## 5. Build & release workflow

### Prerequisites
- Rust (`rustup`) — `cargo`/`rustc` may live in `~/.cargo/bin`.
- pnpm v9 (frontend).
- `aarch64-linux-gnu-gcc` (optional) — enables the aarch64 cross-build.
- Python 3 (zip building — there is **no `zip` binary** on the build host).

### Build
```sh
pnpm install                 # frontend deps (once)
pnpm run build               # src/ -> dist/  (~2 s)
./daemon/build.sh            # clones+patches rqs_lib -> daemon/vendor/, builds -> bin/qsd-<arch>
```
`build.sh` builds the host arch and, when the cross linker is present, also
aarch64, producing `bin/qsd-x86_64` and `bin/qsd-aarch64`. `clean.sh` removes
`node_modules/`, `__pycache__/`, `daemon/target/`, `daemon/vendor/` but keeps
`dist/` and `bin/`.

### Versioning (iterate every release)
- The release number lives in **`package.json` → `"version"`**.
- Bump it for every release (history: v1.0.0 → v1.1.0 → … → v1.1.4).
- Add a **Changelog** entry in `README.md` under `## Changelog`, **newest-first**,
  formatted `- **vX.Y.Z** — <what changed and why>`. Lead with the user-visible
  change and the root cause; keep entries tight.

### Release zip
Build with Python's `zipfile` (no `zip` binary). One top-level folder
`quickshare-universal/` (matches the v1.0.0 zip):
```python
import os, zipfile
SRC = "quickshare-universal"; OUT = "quickshare-universal-v<ver>.zip"; TOP = "quickshare-universal"
SKIP_DIRS = {"node_modules", "__pycache__", "target", "vendor", ".git"}
files = []
for root, dirs, names in os.walk(SRC):
    dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
    for n in names:
        if n.endswith(".pyc"):
            continue
        full = os.path.join(root, n)
        files.append((os.path.relpath(full, SRC), full))
files.sort(key=lambda t: (t[0].count(os.sep), t[0]))   # shallow entries first
with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for rel, full in files:
        z.write(full, arcname=f"{TOP}/{rel}")
```
Expect ~25 files, ~5.3 MB. `dist/` and `bin/` are included (they're tracked).

### Validate a release
```sh
rm -rf /tmp/zipcheck && mkdir /tmp/zipcheck && cd /tmp/zipcheck
python3 -c "import zipfile; zipfile.ZipFile('<zip>').extractall('.')"
python3 -m py_compile quickshare-universal/main.py quickshare-universal/p2p.py
node --check quickshare-universal/dist/index.js
grep '"version"' quickshare-universal/package.json      # must equal the release
# confirm a single top-level folder, and no __pycache__/*.pyc in the namelist
```

---

## 6. Testing

- **Backend compiles:** `python3 -m py_compile main.py p2p.py`.
- **Frontend parses:** `node --check dist/index.js`.
- **Mock test (`p2p.py`):** exercise `_bring_up()` by monkey-patching `_run`,
  `shutil.which` and `subprocess.Popen` to simulate a device. The ath12k
  scenario: `iw dev` shows a connected `wlp1s0` + a P2P-device wdev; managed add
  succeeds but `ip link set up` returns EBUSY ×10; `__ap` add succeeds and links
  up; `wpa_cli status` returns `wpa_state=COMPLETED`; expect creds
  `{iface: p2p-qsp2p0-0, ssid: DIRECT-99, password: …, frequency: 2437}`.
- **On-device:** `wifi_direct_test()` (backend callable — the Settings panel no
  longer ships a test button) brings the group up for 60 s and returns
  `{ok, ssid, password, frequency, gateway, iface}` or `{ok:false, error:<full
  traceback>}`. The traceback also goes to the Decky plugin log via
  `decky.logger.exception`. `wifi_direct_test()` never raises.

---

## 7. Conventions

- **Nothing hardcoded.** Interfaces/phy/freq/country detected at runtime; user
  detected from `/etc/passwd` (prefers `armada`, then `deck`, then first uid≥1000;
  home comes from passwd so `/var/home/<user>` works).
- **Constants** in `p2p.py`: `BASE_IF="qsp2p0"`, `CTRL="/run/quickshare-p2p"`,
  `CONF="/run/quickshare-p2p.conf"`, `PIDFILE`, `LOGFILE="/run/quickshare-p2p.log"`,
  `NET=192.168.49.0/24`, `GW="192.168.49.1"`.
- **Logging.** `self.log(...)` in `p2p.py` goes to `decky.logger.info`. Bring-up
  logs each detection step plus the raw `iw` diagnostics (rc/stdout/stderr) so a
  field report is self-diagnosing.
- **Errors raise clearly.** DHCP bind, missing wpa_supplicant, and group failures
  all raise descriptive `RuntimeError`s that surface in the test button.
- **Frontend** uses the classic JSX runtime (`window.SP_REACT.createElement`);
  `src/types.d.ts` declares the JSX namespace for @types/react 19.

---

## 8. Device notes

- **Verified on:** AYN Thor — Qualcomm ath12k, Armada OS (Fedora bootc), user
  `armada`, home `/var/home/armada`, plugin at
  `/var/home/armada/homebrew/plugins/quickshare-universal/`. Base iface `wlp1s0`
  on `phy0`. Wi-Fi Direct verified: 200 MB in <1 min (vs 15+ min over Bluetooth).
- **Reference pattern** (Intel BE201 / iwd): managed vif + wpa_supplicant +
  `p2p_group_add` autonomous GO. The ath12k path reuses the same architecture but
  recycles through an AP vif when the single STATION slot is taken.

---

## 9. Common-tasks cheat sheet

| Task | Commands |
|---|---|
| Bump version | edit `package.json` `"version"` + add README Changelog entry |
| Build frontend | `pnpm run build` |
| Build daemon | `./daemon/build.sh` (runs `setup-vendor.sh` on first run) |
| Build release zip | Python `zipfile` recipe in §5 |
| Clean artifacts | `./clean.sh` (keeps `dist/` and `bin/`) |
| Check backend | `python3 -m py_compile main.py p2p.py` |
| Check frontend | `node --check dist/index.js` |
| Debug Wi-Fi Direct | call `wifi_direct_test()` from the API console, read the Decky plugin log |

---

## 10. Git repository

The project is version-controlled with git. `dist/` and `bin/` are **tracked**
(they are the deploy artifacts shipped in the release zip); `node_modules/`,
`daemon/target/`, `daemon/vendor/` and caches are ignored.

```sh
git init                                # once
git add -A && git commit -m "..."       # work
git remote add origin <url>             # connect to GitHub/GitLab
git push -u origin main                 # publish
```

Tag releases to match `package.json`, e.g. `git tag -a v1.1.4 -m "v1.1.4" && git push --tags`.