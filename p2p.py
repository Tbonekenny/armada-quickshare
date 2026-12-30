"""Wi-Fi Direct group for Quick Share's bandwidth upgrade, hosted on a SECOND interface so the main Wi-Fi
keeps its network.

Generalized for any Linux handheld — nothing is hardcoded to wlan0/phy0:
  * the base interface is the first wireless interface in `iw dev` (prefers one that is currently connected);
  * its phy is resolved through /sys/class/net/<iface>/phy80211/index;
  * the group channel follows the base interface's band (a GO on 2.4 GHz while the STA sits on 5 GHz is the
    common dual-band-concurrent case; if the STA is on 2.4 GHz the GO shares its channel);
  * the regulatory country is read from `iw reg get` so channel plans match the actual location.

How it works (verified on an Intel BE201 / iwd setup, works the same with NetworkManager/wpa_supplicant):
  * an AP-type vif is limited to the base interface's channel -> no plain AP next to a 5 GHz link;
  * a P2P-GO may use a second channel: wpa_supplicant on an extra managed vif + p2p_group_add gives an
    autonomous GO (DIRECT-xx, WPA2-PSK, legacy clients welcome) while the base interface stays connected;
  * only one P2P-device wdev may exist per phy; any existing one is deleted (iwd re-creates it on restart).
  * Qualcomm (ath12k) phy combinations allow exactly one managed/STATION vif and the connected base STA
    holds that slot, so the P2P vif comes up managed when possible and as an AP vif (iw `__ap`) when that
    slot is taken. iw's plain `type ap` maps to IFTYPE_UNSPECIFIED and returns rc 2 without creating a vif.
Needs root. Clients get addresses from the tiny DHCP server below (no dnsmasq on most handheld distros).
"""
import asyncio
import ipaddress
import os
import re
import shutil
import socket
import struct
import subprocess
import time

BASE_IF = "qsp2p0"
CTRL = "/run/quickshare-p2p"
CONF = "/run/quickshare-p2p.conf"
PIDFILE = "/run/quickshare-p2p.pid"
LOGFILE = "/run/quickshare-p2p.log"
NET = ipaddress.ip_network("192.168.49.0/24")   # Android's Wi-Fi Direct convention
GW = "192.168.49.1"


def system_env() -> dict:
    """Environment for system binaries: Decky is a PyInstaller bundle whose LD_LIBRARY_PATH points at its own (older)
    libssl/libcrypto, which makes e.g. wpa_supplicant fail with "version OPENSSL_3.2.0 not found"."""
    env = dict(os.environ)
    orig = env.pop("LD_LIBRARY_PATH_ORIG", None)
    env.pop("LD_LIBRARY_PATH", None)
    if orig:
        env["LD_LIBRARY_PATH"] = orig
    return env


def _run(*args, check=False, timeout=10) -> subprocess.CompletedProcess:
    r = subprocess.run(list(args), capture_output=True, text=True, timeout=timeout, env=system_env())
    if check and r.returncode != 0:
        raise RuntimeError(f"{args[0]} failed ({r.returncode}): {(r.stderr or r.stdout).strip()[:300]}")
    return r


def _wpa(iface: str, *args) -> str:
    return _run("wpa_cli", "-p", CTRL, "-i", iface, *args).stdout.strip()


def _iw_bin() -> str:
    """`iw` usually lives in /usr/sbin, which a service/systemd-style PATH often lacks —
    fall back to the usual locations before giving up."""
    return shutil.which("iw") or next((p for p in ("/usr/sbin/iw", "/sbin/iw", "/usr/bin/iw")
                                       if os.access(p, os.X_OK)), "iw")


def _sysfs_wireless_ifaces() -> list:
    """Wireless interfaces straight from sysfs — the kernel-level floor, works even when
    `iw dev` is empty or errors (an interface counts as wireless when /sys/class/net/<n>/wireless exists)."""
    try:
        return [n for n in sorted(os.listdir("/sys/class/net"))
                if os.path.isdir(f"/sys/class/net/{n}/wireless")]
    except OSError:
        return []


# ---------------- interface / phy / band detection ---------------- #

def _wireless_ifaces() -> list:
    """[(iface, type)] — `iw dev` first (it knows the interface types), sysfs as the floor.
    An `iw` failure (non-zero rc, empty stdout) no longer hides the interfaces."""
    out, seen = [], set()
    r = _run(_iw_bin(), "dev")
    cur = None
    for line in r.stdout.splitlines():
        m = re.match(r"Interface (\S+)", line)
        if m:
            cur = [m.group(1), None]
            out.append(cur)
            seen.add(cur[0])
        elif cur is not None:
            m = re.match(r"\s+type (\S+)", line)
            if m:
                cur[1] = m.group(1)
    for name in _sysfs_wireless_ifaces():
        if name not in seen:
            out.append([name, None])
            seen.add(name)
    return [(i, t) for i, t in out]


def _iface_info(iface: str) -> str:
    try:
        return _run(_iw_bin(), "dev", iface, "info").stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""


def _base_iface() -> str:
    """Prefer a currently-connected managed/station interface, else the first wireless one."""
    ifaces = _wireless_ifaces()
    if not ifaces:
        try:
            net = ", ".join(sorted(os.listdir("/sys/class/net")))
        except OSError:
            net = "<unreadable>"
        raise RuntimeError("no wireless interface found: `iw dev` listed none and no /sys/class/net "
                           f"device has a 'wireless' dir (net devices present: {net})")
    for iface, _ in ifaces:
        info = _iface_info(iface)
        if ("type managed" in info or "type station" in info) and \
           ("Connected" in info or "SSID" in info):
            return iface
    for iface, typ in ifaces:
        if typ in (None, "managed", "station", "monitor"):
            return iface
    return ifaces[0][0]


def _phy_of(iface: str) -> str:
    try:
        with open(f"/sys/class/net/{iface}/phy80211/index") as f:
            return f"phy{int(f.read().strip())}"
    except OSError:
        pass
    m = re.search(r"wiphy (\d+)", _iface_info(iface))
    if m:
        return f"phy{m.group(1)}"
    for name in _sysfs_wireless_ifaces():  # any wireless interface on the system will do
        try:
            with open(f"/sys/class/net/{name}/phy80211/index") as f:
                return f"phy{int(f.read().strip())}"
        except OSError:
            continue
    return "phy0"


def _base_freq(iface: str):
    m = re.search(r"channel \d+ \((\d+) MHz\)", _iface_info(iface))
    return int(m.group(1)) if m else None


def _reg_country() -> str | None:
    """Current regulatory country from `iw reg get` (e.g. 'country JP:' or 'country US: DFS-...')."""
    try:
        out = _run(_iw_bin(), "reg", "get").stdout
    except (OSError, subprocess.TimeoutExpired):
        return None
    m = re.search(r"country (\w{2}):", out)
    return m.group(1) if m else None


def _iface_combos(iw: str) -> str:
    """The phy's interface-combinations block from `iw list` — these limits decide which interface
    types may run concurrently (how many managed/AP vifs a Qualcomm phy allows, #channels, etc.)."""
    try:
        out = _run(iw, "list", timeout=15).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""
    m = re.search(r"(?i)interface combinations:", out)
    if not m:
        return ""
    return out[m.start():m.start() + 600].strip()


def _firewall_active() -> bool:
    """True when firewalld runs; never raises (a missing systemctl must not break the group)."""
    try:
        return _run("systemctl", "is-active", "firewalld").stdout.strip() == "active"
    except (OSError, subprocess.TimeoutExpired):
        return False


def _tail(path: str, nbytes: int = 2000) -> str:
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            size = f.tell()
            f.seek(max(0, size - nbytes))
            return f.read().decode("utf-8", "replace").strip()
    except OSError:
        return ""


class DhcpServer(asyncio.DatagramProtocol):
    """Minimal DHCPv4 server: OFFER/ACK for DISCOVER/REQUEST on one interface, broadcast replies."""

    def __init__(self, iface: str, log):
        self.iface, self.log = iface, log
        self.leases: dict[bytes, str] = {}
        self.transport = None

    def connection_made(self, transport):
        self.transport = transport

    def _addr_for(self, mac: bytes) -> str:
        if mac not in self.leases:
            used = set(self.leases.values())
            for host in list(NET.hosts())[1:200]:        # .2 .. .200
                if str(host) not in used:
                    self.leases[mac] = str(host)
                    break
        return self.leases[mac]

    def datagram_received(self, data, addr):
        try:
            if len(data) < 240 or data[0] != 1 or data[236:240] != b"\x63\x82\x53\x63":
                return
            xid, flags = data[4:8], data[10:12]
            chaddr = data[28:44]
            mac = chaddr[:6]
            opts, i = {}, 240
            while i < len(data) and data[i] != 255:
                if data[i] == 0:
                    i += 1
                    continue
                opts[data[i]] = data[i + 2:i + 2 + data[i + 1]]
                i += 2 + data[i + 1]
            mtype = opts.get(53, b"\x00")[0]
            if mtype not in (1, 3):                        # DISCOVER / REQUEST
                return
            yiaddr = self._addr_for(mac)
            reply_type = 2 if mtype == 1 else 5            # OFFER / ACK
            if mtype == 3 and 50 in opts and socket.inet_ntoa(opts[50]) != yiaddr:
                reply_type = 6                             # NAK: asked for an address we did not hand out
            pkt = bytearray(240)
            pkt[0], pkt[1], pkt[2] = 2, 1, 6
            pkt[4:8], pkt[10:12] = xid, flags
            if reply_type != 6:
                pkt[16:20] = socket.inet_aton(yiaddr)
            pkt[20:24] = socket.inet_aton(GW)
            pkt[28:44] = chaddr
            pkt[236:240] = b"\x63\x82\x53\x63"
            o = bytes([53, 1, reply_type]) + bytes([54, 4]) + socket.inet_aton(GW)
            if reply_type != 6:
                o += bytes([1, 4]) + socket.inet_aton(str(NET.netmask))
                o += bytes([3, 4]) + socket.inet_aton(GW)
                o += bytes([51, 4]) + struct.pack("!I", 3600)
            pkt += o + b"\xff"
            self.transport.sendto(bytes(pkt), ("255.255.255.255", 68))
            self.log(f"dhcp: {['', 'DISCOVER', '', 'REQUEST'][mtype]} {mac.hex(':')} -> "
                     f"{ {2: 'OFFER', 5: 'ACK', 6: 'NAK'}[reply_type]} {yiaddr}")
        except Exception as e:  # never let a bad packet kill the server
            self.log(f"dhcp: {e}")


class P2PHost:
    def __init__(self, log):
        self.log = log
        self.refs = 0
        self.creds: dict | None = None
        self.dhcp = None
        self.iface: str | None = None
        self.lock = asyncio.Lock()

    async def up(self, device_name: str = "Linux") -> dict:
        async with self.lock:
            if self.creds:
                self.refs += 1
                return self.creds
            try:
                creds = await asyncio.get_running_loop().run_in_executor(None, self._bring_up, device_name)
                await self._start_dhcp(creds["iface"])
            except Exception:
                await asyncio.get_running_loop().run_in_executor(None, self._tear_down)
                raise
            self.creds, self.refs = creds, 1
            return creds

    async def down(self, force=False):
        async with self.lock:
            if not self.creds and not force:
                return
            self.refs = 0 if force else max(0, self.refs - 1)
            if self.refs:
                return
            if self.dhcp:
                self.dhcp.close()
                self.dhcp = None
            self.creds = None
            await asyncio.get_running_loop().run_in_executor(None, self._tear_down)

    # ---- blocking helpers (executor) ----
    def _bring_up(self, device_name: str) -> dict:
        wpas = shutil.which("wpa_supplicant")
        if not wpas:
            raise RuntimeError("wpa_supplicant is not installed — it hosts the Wi-Fi Direct group "
                               "(install it: dnf/apt/pacman package 'wpa_supplicant')")
        self._tear_down()

        iw = _iw_bin()
        r = _run(iw, "dev")
        self.log(f"p2p: `{iw} dev` (rc {r.returncode}): {(r.stdout.strip() or '<empty>')[:400]}"
                 + (f" | stderr: {r.stderr.strip()[:200]}" if r.stderr.strip() else "")
                 + f" | sysfs wireless: {_sysfs_wireless_ifaces() or '<none>'}")

        base = _base_iface()
        phy = _phy_of(base)
        f0 = _base_freq(base)
        country = _reg_country()
        m_bt = re.search(r"type (\S+)", _iface_info(base))
        base_type = m_bt.group(1) if m_bt else "?"
        self.log(f"p2p: base iface {base} on {phy}"
                 + (f" @ {f0} MHz" if f0 else "") + (f", country {country}" if country else "")
                 + f", type {base_type}")

        # The phy's interface combinations decide which vif types may run together. On Qualcomm
        # (ath12k) that is exactly ONE managed/STATION vif, so a second managed interface next to the
        # connected base STA fails to come UP with EBUSY. Logged here to see the real limits.
        combos = _iface_combos(iw)
        if combos:
            self.log(f"p2p: {phy} valid interface combinations:\n{combos}")

        # the phy allows a single P2P-device wdev; delete any existing one (iwd keeps one it never uses here)
        for wdev in re.findall(r"wdev (0x[0-9a-f]+)\n\s+addr [0-9a-f:]+\n\s+type P2P-device", r.stdout):
            _run(iw, "wdev", wdev, "del")
            self.log(f"p2p: removed P2P-device wdev {wdev}")

        # a leftover BASE_IF from a crashed run would make `interface add` fail with "File exists"
        if any(name == BASE_IF for name, _ in _wireless_ifaces()):
            _run(iw, "dev", BASE_IF, "del")
            self.log(f"p2p: removed leftover {BASE_IF}")

        # Create the P2P vif and bring it up. A freshly created vdev can be briefly "busy" (EBUSY on
        # SIOCSIFFLAGS) right after `interface add` on some drivers, so link-up is retried. The base STA
        # already holds the phy's single managed/STATION slot on Qualcomm, so when managed refuses to
        # come up the vif is recycled through the next type ath12k allows alongside it. NB iw's plain
        # `type ap` maps to IFTYPE_UNSPECIFIED and returns rc 2 *without creating a vif* (it only prints
        # the hostapd hint), so `__ap` is used: a real NL80211_IFTYPE_AP vif (rc 0) that coexists with one
        # STATION vif and still gives wpa_supplicant a P2P-GO. `__p2pgo` is the last-resort fallback.
        vif_type = None
        for cand in ("managed", "__ap", "__p2pgo"):
            r = _run(iw, "phy", phy, "interface", "add", BASE_IF, "type", cand)
            if r.returncode != 0:
                self.log(f"p2p: `interface add type {cand}` failed (rc {r.returncode}): "
                         f"{(r.stderr or r.stdout).strip()[:200]}")
                _run(iw, "dev", BASE_IF, "del")
                continue
            up_err = ""
            for _ in range(10):
                r = _run("ip", "link", "set", BASE_IF, "up")
                if r.returncode == 0:
                    break
                up_err = (r.stderr or r.stdout).strip()
                time.sleep(0.3)
            if r.returncode == 0:
                vif_type = cand
                self.log(f"p2p: {BASE_IF} link up: ok (type {cand})")
                break
            self.log(f"p2p: {BASE_IF} link up: failed as {cand}: {up_err}")
            _run(iw, "dev", BASE_IF, "del")
            time.sleep(0.3)
        if not vif_type:
            raise RuntimeError(f"{BASE_IF} came up as none of managed/__ap/__p2pgo")
        self.log(f"p2p: {BASE_IF} after add:\n{_iface_info(BASE_IF).strip()}")

        conf_lines = [f"ctrl_interface={CTRL}", f"device_name={device_name}", "device_type=1-0050F204-1",
                      "p2p_go_intent=15", "p2p_go_ht40=1", "update_config=0"]
        if country:
            conf_lines.insert(1, f"country={country}")
        with open(CONF, "w") as f:
            f.write("\n".join(conf_lines) + "\n")

        # -B daemonizes: point stdout/stderr at the log file instead of capture pipes (a daemonized
        # child keeps inherited pipes open, which would make subprocess.run block until its timeout).
        # Up to 3 attempts; each retry recycles the vdev (del + re-add + link up), which clears the
        # transient busy state a just-created interface can be in.
        ctrl_path = os.path.join(CTRL, BASE_IF)
        last_tail = ""
        for attempt in range(1, 4):
            try:  # a dead previous instance can leave its control socket behind
                os.remove(ctrl_path)
            except OSError:
                pass
            logf = open(LOGFILE, "ab")
            subprocess.Popen([wpas, "-B", "-i", BASE_IF, "-D", "nl80211", "-c", CONF, "-P", PIDFILE, "-f", LOGFILE],
                             stdout=logf, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=system_env())
            logf.close()
            for _ in range(50):
                if os.path.exists(ctrl_path):
                    break
                time.sleep(0.1)
            if os.path.exists(ctrl_path):
                break
            last_tail = _tail(LOGFILE)
            self.log(f"p2p: wpa_supplicant attempt {attempt}/3 did not come up on {BASE_IF}; log tail:\n{last_tail[-800:]}")
            if attempt == 3:
                raise RuntimeError(f"wpa_supplicant did not come up on {BASE_IF} after 3 attempts; log tail:\n{last_tail[-1500:]}")
            _run(iw, "dev", BASE_IF, "del")
            time.sleep(0.5)
            _run(iw, "phy", phy, "interface", "add", BASE_IF, "type", vif_type, check=True)
            _run("ip", "link", "set", BASE_IF, "up")
            time.sleep(0.3)

        # a GO on 2.4 GHz while the STA sits on 5 GHz is the dual-band-concurrent case; if the STA is on
        # 2.4 GHz already, share its channel. 5 GHz is NO_IR for a GO in most regions -> default 2.4 GHz.
        # Drivers disagree about the ht40/width options, so a few variants are tried in order.
        freqs = []
        for f in ((f0 if f0 and f0 < 3000 else 2437), 2437, 2412, f0):
            if f and f not in freqs:
                freqs.append(f)
        tried, res = [], ""
        for freq in freqs:
            for opts in ([f"freq={freq}", "ht40"], [f"freq={freq}"]):
                res = _wpa(BASE_IF, "p2p_group_add", *opts)
                tried.append(f"p2p_group_add {' '.join(opts)} -> {res.splitlines()[0] if res else '<empty>'}")
                if "OK" in res:
                    break
            if "OK" in res:
                break
        else:
            raise RuntimeError("p2p_group_add failed on every channel variant:\n" + "\n".join(tried))
        self.log("p2p: group add attempts:\n" + "\n".join(tried))

        iface = None
        for _ in range(60):
            iface = self._group_iface()
            if iface and "COMPLETED" in _wpa(iface, "status"):
                break
            time.sleep(0.2)
        if not iface:
            raise RuntimeError("Wi-Fi Direct group did not start")

        st = dict(l.split("=", 1) for l in _wpa(iface, "status").splitlines() if "=" in l)
        psk = _wpa(iface, "p2p_get_passphrase")
        _run("ip", "addr", "add", f"{GW}/{NET.prefixlen}", "dev", iface)
        _run("ip", "link", "set", iface, "up")
        if _firewall_active():
            _run("firewall-cmd", "--zone=trusted", f"--add-interface={iface}", timeout=20)
        self.iface = iface
        creds = {"iface": iface, "ssid": st.get("ssid", ""), "password": psk, "gateway": GW,
                 "frequency": int(st.get("freq", freqs[0]))}
        self.log(f"p2p: group {creds['ssid']} on {iface} {creds['frequency']} MHz ({base} stays on {f0} MHz)")
        return creds

    def _group_iface(self):
        """The GO interface of our group: normally p2p-<BASE_IF>-N, with an `iw dev` type scan as fallback
        (some drivers name group interfaces differently)."""
        out = _run(_iw_bin(), "dev").stdout
        m = re.search(r"Interface (p2p-" + BASE_IF + r"-\d+)", out)
        if m:
            return m.group(1)
        for name in re.findall(r"Interface (\S+)", out):
            if name == BASE_IF:
                continue
            if "type P2P-GO" in _iface_info(name):
                return name
        return None

    async def _start_dhcp(self, iface: str):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BINDTODEVICE, iface.encode())
        except OSError:
            pass  # not fatal: the bind below still steers replies to the right interface
        try:
            sock.bind(("0.0.0.0", 67))
        except OSError as e:
            raise RuntimeError(f"DHCP server could not bind port 67 ({e}) — "
                               "is another DHCP server (dnsmasq?) already running?") from e
        transport, _ = await asyncio.get_running_loop().create_datagram_endpoint(
            lambda: DhcpServer(iface, self.log), sock=sock)
        self.dhcp = transport

    def _tear_down(self):
        iface = self.iface or self._group_iface()
        if iface:
            if _firewall_active():
                _run("firewall-cmd", "--zone=trusted", f"--remove-interface={iface}", timeout=20)
            _wpa(BASE_IF, "p2p_group_remove", iface)
        try:
            with open(PIDFILE) as f:
                os.kill(int(f.read().strip()), 15)
            time.sleep(0.5)
        except (OSError, ValueError):
            pass
        for p in (PIDFILE, CONF):
            try:
                os.remove(p)
            except OSError:
                pass
        _run(_iw_bin(), "dev", BASE_IF, "del")
        if iface:
            _run(_iw_bin(), "dev", iface, "del")
        if self.iface:
            self.log(f"p2p: torn down {self.iface}")
        self.iface = None