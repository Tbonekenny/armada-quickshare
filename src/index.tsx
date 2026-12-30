import { addEventListener, callable, definePlugin, openFilePicker, removeEventListener, toaster } from "@decky/api";
import {
  ButtonItem, DropdownItem, Field, Navigation, PanelSection, PanelSectionRow, ProgressBarWithInfo, TextField, ToggleField,
  staticClasses,
} from "@decky/ui";
import { useEffect, useState } from "react";
import { FaShareAlt } from "react-icons/fa";
import { installShareSheet, uninstallShareSheet } from "./sharesheet";

/* ---------- backend ---------- */

type Endpoint = { id: string; name?: string; ip?: string; port?: string; rtype?: string; ble?: boolean; hidden?: boolean; seen?: number };
type Meta = {
  from?: string; device_type?: string; pin?: string; payload_kind?: string; preview?: string; files?: string[];
  text?: string; wifi_ssid?: string; destination?: string; total?: number; ack?: number;
};
type Transfer = { id: string; kind: "in" | "out"; state?: string; meta?: Meta; started?: number; updated?: number };
type Settings = { device_name: string; download_dir: string; visibility: string; autostart: boolean; auto_accept: boolean; wifi_direct: boolean };
type State = {
  running: boolean; ready: any; restarts: number; discovering: boolean; endpoints: Endpoint[]; transfers: Transfer[];
  settings: Settings; has_binary: boolean; user: string; uid: number; user_home: string;
};

const getState = callable<[], State>("get_state");
const setSettings = callable<[Partial<Settings>], Settings>("set_settings");
const discover = callable<[boolean], { ok: boolean }>("discover");
const sendFiles = callable<[string, string[]], { ok: boolean; error?: string }>("send_files");
const respond = callable<[string, string], { ok: boolean }>("respond");
const clearFinished = callable<[], { ok: boolean }>("clear_finished");
const startDaemon = callable<[], { ok: boolean; error?: string }>("start_daemon");
const stopDaemon = callable<[], { ok: boolean }>("stop_daemon");
const restartDaemon = callable<[], { ok: boolean }>("restart_daemon");
const getLog = callable<[number], string[]>("get_log");
const wifiDirectTest = callable<[], any>("wifi_direct_test");

/* ---------- shared store (events arrive while the panel is closed too) ---------- */

let state: State | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(f => f());
const refresh = async () => { try { state = await getState(); notify(); } catch (e) { console.warn("[QuickShare]", e); } };

const FINAL = new Set(["Finished", "Cancelled", "Rejected", "Disconnected"]);
const STATE_LABEL: Record<string, string> = {
  WaitingForUserConsent: "Waiting for consent", ReceivingFiles: "Receiving", SendingFiles: "Sending", Finished: "Done",
  Cancelled: "Cancelled", Rejected: "Rejected", Disconnected: "Disconnected", SentIntroduction: "Waiting for the other device",
};
const label = (s?: string) => (s && STATE_LABEL[s]) || (s ? "Connecting…" : "");
const base = (p: string) => p.split("/").pop() || p;
const size = (n?: number) => !n ? "" : n > 1 << 30 ? (n / (1 << 30)).toFixed(1) + " GB" : n > 1 << 20 ? (n / (1 << 20)).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";

function describe(m?: Meta): string {
  if (!m) return "";
  if (m.files?.length) return m.files.length === 1 ? base(m.files[0]) : `${m.files.length} files`;
  if (m.text) return m.text.length > 60 ? m.text.slice(0, 60) + "…" : m.text;
  if (m.wifi_ssid) return "Wi-Fi: " + m.wifi_ssid;
  return m.preview || "";
}

const toasted = new Set<string>();
function onEvent(ev: any) {
  if (ev?.ev === "transfer" && ev.kind === "in") {
    const key = ev.id + ":" + ev.state;
    if (ev.state === "WaitingForUserConsent" && !toasted.has(key)) {
      toasted.add(key);
      const m: Meta = ev.meta || {};
      toaster.toast({
        title: `Quick Share · ${m.from || "nearby device"}`,
        body: `${describe(m) || "wants to send content"}${m.pin ? ` (PIN ${m.pin})` : ""} — open the Quick Access menu to accept`,
        duration: 8000, critical: true,
        onClick: () => Navigation.OpenQuickAccessMenu(),
      });
    } else if (ev.state === "Finished" && !toasted.has(key)) {
      toasted.add(key);
      toaster.toast({ title: "Quick Share · Received", body: describe(ev.meta) + (ev.meta?.destination ? ` → ${ev.meta.destination}` : ""), duration: 5000 });
    }
  }
  if (ev?.ev === "transfer" && ev.kind === "out" && FINAL.has(ev.state) && !toasted.has(ev.id + ":" + ev.state)) {
    toasted.add(ev.id + ":" + ev.state);
    toaster.toast({ title: "Quick Share", body: `Send ${label(ev.state).toLowerCase()}: ${describe(ev.meta)}`, duration: 4000 });
  }
  refresh();
}

/* ---------- UI ---------- */

const VISIBILITY = [
  { data: "visible", label: "Visible to everyone" },
  { data: "temporarily", label: "Temporarily visible" },
  { data: "invisible", label: "Hidden" },
];

function useStore() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(n => n + 1);
    listeners.add(f);
    refresh();
    return () => { listeners.delete(f); };
  }, []);
  return state;
}

function TransferRow({ t }: { t: Transfer }) {
  const m = t.meta || {};
  const pct = m.total ? Math.min(100, (100 * (m.ack || 0)) / m.total) : undefined;
  const waiting = t.kind === "in" && t.state === "WaitingForUserConsent";
  const active = !FINAL.has(t.state || "");
  return (
    <>
      <PanelSectionRow>
        <Field label={`${t.kind === "in" ? "⬇ " : "⬆ "}${m.from || (t.kind === "out" ? "Send" : "nearby device")}`}
          description={`${describe(m)}${m.total ? " · " + size(m.total) : ""}${m.pin ? ` · PIN ${m.pin}` : ""}`}
          bottomSeparator="none">
          {label(t.state)}
        </Field>
      </PanelSectionRow>
      {active && pct !== undefined && (t.state === "ReceivingFiles" || t.state === "SendingFiles") && (
        <PanelSectionRow>
          <ProgressBarWithInfo nProgress={pct} sOperationText={`${size(m.ack)} / ${size(m.total)}`} />
        </PanelSectionRow>
      )}
      {waiting && (
        <>
          <PanelSectionRow><ButtonItem layout="below" onClick={() => respond(t.id, "accept")}>Accept</ButtonItem></PanelSectionRow>
          <PanelSectionRow><ButtonItem layout="below" onClick={() => respond(t.id, "decline")}>Decline</ButtonItem></PanelSectionRow>
        </>
      )}
      {active && !waiting && (
        <PanelSectionRow><ButtonItem layout="below" onClick={() => respond(t.id, "cancel")}>Cancel</ButtonItem></PanelSectionRow>
      )}
      {t.state === "Finished" && t.kind === "in" && m.text && (
        <PanelSectionRow><Field label="Content" description={m.text} /></PanelSectionRow>
      )}
    </>
  );
}

let picked: string[] = [];

function Content() {
  const s = useStore();
  const [files, setFiles] = useState<string[]>(picked);
  const [log, setLog] = useState<string[] | null>(null);
  const [name, setName] = useState<string | null>(null);
  useEffect(() => { picked = files; }, [files]);
  if (!s) return <PanelSection><PanelSectionRow>Loading…</PanelSectionRow></PanelSection>;
  const cfg = s.settings;
  const pending = s.transfers.filter(t => t.kind === "in" && t.state === "WaitingForUserConsent");
  const others = s.transfers.filter(t => !(t.kind === "in" && t.state === "WaitingForUserConsent"));

  const pick = async () => {
    try {
      const start = files.length ? files[files.length - 1].replace(/\/[^/]*$/, "") : (s.user_home || "/");
      const r = await openFilePicker(0 as any, start);
      if (r?.realpath && !files.includes(r.realpath)) setFiles([...files, r.realpath]);
    } catch { /* cancelled */ }
  };
  const send = async (ep: Endpoint) => {
    const r = await sendFiles(ep.id, files);
    if (!r.ok) toaster.toast({ title: "Quick Share", body: r.error || "Send failed" });
    else setFiles([]);
  };

  return (
    <>
      {pending.length > 0 && (
        <PanelSection title="Incoming requests">
          {pending.map(t => <TransferRow key={t.id} t={t} />)}
        </PanelSection>
      )}

      <PanelSection title="Quick Share">
        {!s.has_binary && <PanelSectionRow><Field label="qsd binary missing" description="Plugin install is incomplete — run daemon/build.sh and re-copy the plugin" /></PanelSectionRow>}
        <PanelSectionRow>
          <ToggleField label="Service" description={s.running ? (s.ready ? `Running · ${s.ready.name}` : "Starting…") : "Stopped"}
            checked={s.running}
            onChange={async v => { if (v) await startDaemon(); else await stopDaemon(); refresh(); }} />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem label="Visibility" rgOptions={VISIBILITY} selectedOption={cfg.visibility}
            onChange={async o => { await setSettings({ visibility: o.data }); refresh(); }} />
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ padding: "2px 2px 6px", fontSize: 12, opacity: 0.8 }}>
            Running as <b>{s.user}</b> (home {s.user_home}). Both devices need Bluetooth on and to be on the
            same Wi-Fi network for LAN-speed transfers.
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Send files">
        {files.map(f => (
          <PanelSectionRow key={f}>
            <ButtonItem layout="below" description="Tap to remove" onClick={() => setFiles(files.filter(x => x !== f))}>{base(f)}</ButtonItem>
          </PanelSectionRow>
        ))}
        <PanelSectionRow><ButtonItem layout="below" onClick={pick}>{files.length ? "Add another file" : "Choose files"}</ButtonItem></PanelSectionRow>
        <PanelSectionRow>
          <ToggleField label="Search for nearby devices" description="Open Quick Share on your phone (set it to receive)" checked={s.discovering}
            onChange={async v => { await discover(v); refresh(); }} />
        </PanelSectionRow>
        {s.discovering && s.endpoints.length === 0 && <PanelSectionRow><Field label="Searching…" /></PanelSectionRow>}
        {s.endpoints.filter(ep => ep.hidden).length > 0 && (
          <PanelSectionRow>
            <Field label={`${s.endpoints.filter(ep => ep.hidden).map(ep => ep.name || ep.ip).join(", ")} visible to contacts only`}
              description="Set “Who can share with you” to “Everyone” in their Quick Share settings" />
          </PanelSectionRow>
        )}
        {s.endpoints.filter(ep => !ep.hidden).map(ep => (
          <PanelSectionRow key={ep.id}>
            <ButtonItem layout="below" disabled={!files.length}
              description={(ep.ble ? "Bluetooth" : ep.ip || "") + (files.length ? "" : " · choose files first")}
              onClick={() => send(ep)}>
              {"Send to " + (ep.name || ep.id)}
            </ButtonItem>
          </PanelSectionRow>
        ))}
      </PanelSection>

      {others.length > 0 && (
        <PanelSection title="Transfers">
          {others.map(t => <TransferRow key={t.id} t={t} />)}
          <PanelSectionRow><ButtonItem layout="below" onClick={async () => { await clearFinished(); refresh(); }}>Clear finished</ButtonItem></PanelSectionRow>
        </PanelSection>
      )}

      <PanelSection title="Settings">
        <PanelSectionRow>
          <TextField label="Device name" value={name ?? cfg.device_name} onChange={e => setName(e.target.value)} />
        </PanelSectionRow>
        {name !== null && name.trim() && name !== cfg.device_name && (
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={async () => { await setSettings({ device_name: name.trim() }); setName(null); refresh(); }}>Save name (restarts service)</ButtonItem>
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ToggleField label="Auto-accept" description="Accept incoming files without asking (still shows a toast)" checked={cfg.auto_accept}
            onChange={async v => { await setSettings({ auto_accept: v }); refresh(); }} />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField label="Wi-Fi Direct bandwidth upgrade" description="Host a DIRECT-xx group on a second interface when devices aren't on the same Wi-Fi" checked={cfg.wifi_direct}
            onChange={async v => { await setSettings({ wifi_direct: v }); refresh(); }} />
        </PanelSectionRow>
        <PanelSectionRow><Field label="Save location" description={cfg.download_dir} /></PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={async () => {
            try {
              const r = await wifiDirectTest();
              if (r && r.ok === false) {
                // backend returns the full traceback; show the meaningful lines (skip "  File …" frames)
                const lines = String(r.error || "unknown error").trim().split("\n")
                  .filter((l: string) => l && !/^\s/.test(l) && !/^Traceback/.test(l));
                toaster.toast({ title: "Wi-Fi Direct test failed", body: lines.slice(-4).join("\n"), duration: 15000, critical: true });
              } else {
                toaster.toast({ title: "Wi-Fi Direct test", body: `Group "${r.ssid}" (key ${r.password}) up for 60 s on ${r.iface} @ ${r.frequency} MHz — join it from your phone to verify`, duration: 12000 });
              }
            } catch (e) { toaster.toast({ title: "Wi-Fi Direct test", body: String(e) }); }
          }}>Test Wi-Fi Direct group (60 s)</ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={async () => setLog(log ? null : await getLog(30))}>{log ? "Hide log" : "Show log"}</ButtonItem>
        </PanelSectionRow>
        {log && (
          <PanelSectionRow>
            <div style={{ fontSize: 10, whiteSpace: "pre-wrap", wordBreak: "break-all", opacity: 0.8 }}>{log.join("\n")}</div>
          </PanelSectionRow>
        )}
        {log && <PanelSectionRow><ButtonItem layout="below" onClick={async () => { await restartDaemon(); refresh(); }}>Restart service</ButtonItem></PanelSectionRow>}
      </PanelSection>
    </>
  );
}

// Deep Idle (screen off + music) asks background work to stop: the daemon is stopped only if it is running, and started
// again only if this handler stopped it, so a daemon the user switched off stays off
let stoppedByIdle = false;
async function onDeepIdle(e: any) {
  const active = !!e?.detail?.active;
  if (active && e?.detail?.stopQuickShare) {
    try {
      const st = await getState();
      if (st.running) { stoppedByIdle = true; await stopDaemon(); refresh(); }
    } catch { /* ignore */ }
  } else if (!active && stoppedByIdle) {
    stoppedByIdle = false;
    try { await startDaemon(); refresh(); } catch { /* ignore */ }
  }
}

export default definePlugin(() => {
  const handler = addEventListener("qs_event", onEvent);
  window.addEventListener("deepidle", onDeepIdle as any);
  refresh();
  installShareSheet();
  return {
    name: "Quick Share",
    titleView: <div className={staticClasses.Title}>Quick Share</div>,
    content: <Content />,
    icon: <FaShareAlt />,
    onDismount() { removeEventListener("qs_event", handler); window.removeEventListener("deepidle", onDeepIdle as any); uninstallShareSheet(); },
  };
});