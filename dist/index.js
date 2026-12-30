const manifest = {"name":"Quick Share (Universal)"};
const API_VERSION = 3;
const internalAPIConnection = window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit;
if (!internalAPIConnection) {
    throw new Error('[@decky/api]: Failed to connect to the loader as as the loader API was not initialized. This is likely a bug in Decky Loader.');
}
let api;
try {
    api = internalAPIConnection.connect(API_VERSION, manifest.name);
}
catch {
    api = internalAPIConnection.connect(1, manifest.name);
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version 1. Some features may not work.`);
}
if (api._version != API_VERSION) {
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version ${api._version}. Some features may not work.`);
}
const callable = api.callable;
const addEventListener = api.addEventListener;
const removeEventListener = api.removeEventListener;
const toaster = api.toaster;
const openFilePicker = api.openFilePicker;
const definePlugin = (fn) => {
    return (...args) => {
        return fn(...args);
    };
};

var DefaultContext = {
  color: undefined,
  size: undefined,
  className: undefined,
  style: undefined,
  attr: undefined
};
var IconContext = SP_REACT.createContext && /*#__PURE__*/SP_REACT.createContext(DefaultContext);

var _excluded = ["attr", "size", "title"];
function _objectWithoutProperties(e, t) { if (null == e) return {}; var o, r, i = _objectWithoutPropertiesLoose(e, t); if (Object.getOwnPropertySymbols) { var n = Object.getOwnPropertySymbols(e); for (r = 0; r < n.length; r++) o = n[r], -1 === t.indexOf(o) && {}.propertyIsEnumerable.call(e, o) && (i[o] = e[o]); } return i; }
function _objectWithoutPropertiesLoose(r, e) { if (null == r) return {}; var t = {}; for (var n in r) if ({}.hasOwnProperty.call(r, n)) { if (-1 !== e.indexOf(n)) continue; t[n] = r[n]; } return t; }
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), true).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: true, configurable: true, writable: true }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
function Tree2Element(tree) {
  return tree && tree.map((node, i) => /*#__PURE__*/SP_REACT.createElement(node.tag, _objectSpread({
    key: i
  }, node.attr), Tree2Element(node.child)));
}
function GenIcon(data) {
  return props => /*#__PURE__*/SP_REACT.createElement(IconBase, _extends({
    attr: _objectSpread({}, data.attr)
  }, props), Tree2Element(data.child));
}
function IconBase(props) {
  var elem = conf => {
    var attr = props.attr,
      size = props.size,
      title = props.title,
      svgProps = _objectWithoutProperties(props, _excluded);
    var computedSize = size || conf.size || "1em";
    var className;
    if (conf.className) className = conf.className;
    if (props.className) className = (className ? className + " " : "") + props.className;
    return /*#__PURE__*/SP_REACT.createElement("svg", _extends({
      stroke: "currentColor",
      fill: "currentColor",
      strokeWidth: "0"
    }, conf.attr, attr, svgProps, {
      className: className,
      style: _objectSpread(_objectSpread({
        color: props.color || conf.color
      }, conf.style), props.style),
      height: computedSize,
      width: computedSize,
      xmlns: "http://www.w3.org/2000/svg"
    }), title && /*#__PURE__*/SP_REACT.createElement("title", null, title), props.children);
  };
  return IconContext !== undefined ? /*#__PURE__*/SP_REACT.createElement(IconContext.Consumer, null, conf => elem(conf)) : elem(DefaultContext);
}

// THIS FILE IS AUTO GENERATED
function FaShareAlt (props) {
  return GenIcon({"attr":{"viewBox":"0 0 448 512"},"child":[{"tag":"path","attr":{"d":"M352 320c-22.608 0-43.387 7.819-59.79 20.895l-102.486-64.054a96.551 96.551 0 0 0 0-41.683l102.486-64.054C308.613 184.181 329.392 192 352 192c53.019 0 96-42.981 96-96S405.019 0 352 0s-96 42.981-96 96c0 7.158.79 14.13 2.276 20.841L155.79 180.895C139.387 167.819 118.608 160 96 160c-53.019 0-96 42.981-96 96s42.981 96 96 96c22.608 0 43.387-7.819 59.79-20.895l102.486 64.054A96.301 96.301 0 0 0 256 416c0 53.019 42.981 96 96 96s96-42.981 96-96-42.981-96-96-96z"},"child":[]}]})(props);
}

// Adds a "Quick Share" entry to Steam's own share sheet (screenshots, and media-manager multi-select incl. clips).
//
// The sheet component (t$ in the media module) renders `options.map(({label,key,...rest}) => <Item .../>)`. Its webpack
// export is a non-configurable getter, but every Steam module calls the shared CJS jsx runtime (window.SP_JSX) at render
// time, and that object's jsx/jsxs are writable: we wrap jsx and append our option whenever the sheet is rendered with an
// "export" (save to file) option. Selecting it re-uses Steam's own export: SteamClient.System.OpenFileDialog is answered
// with a fresh outbox directory for that one call, so Steam writes the screenshot / exported clip there itself; we then
// offer the files to nearby Quick Share devices.
const makeShareDir = callable("make_share_dir");
const listDir = callable("list_dir");
const getState$1 = callable("get_state");
const discover$1 = callable("discover");
const sendFiles$1 = callable("send_files");
const startDaemon$1 = callable("start_daemon");
const KEY = "quickshare";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const base$1 = (p) => p.split("/").pop() || p;
const size$1 = (n) => n > 1 << 20 ? (n / (1 << 20)).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
/* ---------- export capture ---------- */
async function captureExport(exportOpt, ev) {
    const dir = await makeShareDir();
    const sys = window.SteamClient.System;
    const orig = sys.OpenFileDialog;
    let answered = false;
    sys.OpenFileDialog = async (opts) => {
        // answer exactly one dialog, then hand the function back
        sys.OpenFileDialog = orig;
        answered = true;
        if (opts?.bChooseDirectory)
            return dir;
        return `${dir}/${(opts?.strInitialFile || "shared").replace(/[\/\\]/g, "_")}`;
    };
    try {
        await exportOpt.onSelected(ev);
    }
    catch (e) {
        console.warn("[QuickShare] export failed", e);
    }
    finally {
        if (!answered)
            sys.OpenFileDialog = orig;
    }
    if (!answered)
        return [];
    // wait until the export has landed and sizes stopped changing (clips are transcoded to mp4 first)
    let last = "";
    let stable = 0;
    for (let i = 0; i < 240; i++) {
        const files = await listDir(dir);
        const sig = JSON.stringify(files);
        if (files.length && files.every(f => f.size > 0) && sig === last) {
            if (++stable >= 2)
                return files;
        }
        else
            stable = 0;
        last = sig;
        await sleep(500);
    }
    return await listDir(dir);
}
/* ---------- device picker ---------- */
function SendModal({ files, closeModal }) {
    const [eps, setEps] = SP_REACT.useState([]);
    const [busy, setBusy] = SP_REACT.useState(false);
    SP_REACT.useEffect(() => {
        let alive = true;
        (async () => {
            const st = await getState$1();
            if (!st.running)
                await startDaemon$1();
            await discover$1(true);
            while (alive) {
                try {
                    setEps((await getState$1()).endpoints);
                }
                catch { }
                await sleep(700);
            }
        })();
        return () => { alive = false; discover$1(false); };
    }, []);
    const total = files.reduce((a, f) => a + f.size, 0);
    const visible = eps.filter(ep => !ep.hidden);
    const hidden = eps.filter(ep => ep.hidden);
    const send = async (ep) => {
        setBusy(true);
        const r = await sendFiles$1(ep.id, files.map(f => f.path));
        if (!r.ok) {
            toaster.toast({ title: "Quick Share", body: r.error || "Send failed" });
            setBusy(false);
            return;
        }
        toaster.toast({ title: "Quick Share", body: `Sending to ${ep.name || ep.id} — accept it on the other device` });
        closeModal?.();
    };
    return (window.SP_REACT.createElement(DFL.ModalRoot, { closeModal: closeModal },
        window.SP_REACT.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 22, fontWeight: 600, marginBottom: 8 } },
            window.SP_REACT.createElement(FaShareAlt, null),
            " Quick Share"),
        window.SP_REACT.createElement("div", { style: { opacity: 0.75, marginBottom: 14 } },
            files.length === 1 ? base$1(files[0].path) : `${files.length} files`,
            " \u00B7 ",
            size$1(total)),
        window.SP_REACT.createElement("div", { style: { opacity: 0.75, marginBottom: 8 } }, visible.length ? "Choose a receiving device:" : "Searching for nearby devices… Open Quick Share on your phone (set it to receive)"),
        hidden.length > 0 && (window.SP_REACT.createElement("div", { style: { opacity: 0.6, fontSize: 13, marginBottom: 8 } },
            hidden.map(ep => ep.name || ep.ip).join(", "),
            " ",
            hidden.length > 1 ? "are" : "is",
            " visible to contacts only \u2014 set \u201CWho can share with you\u201D to \u201CEveryone\u201D in their Quick Share settings")),
        window.SP_REACT.createElement(DFL.Focusable, { style: { display: "flex", flexDirection: "column", gap: 8 } },
            visible.map(ep => (window.SP_REACT.createElement(DFL.DialogButton, { key: ep.id, disabled: busy, onClick: () => send(ep) }, (ep.name || ep.id) + (ep.ble ? " (Bluetooth)" : "")))),
            window.SP_REACT.createElement(DFL.DialogButton, { onClick: () => closeModal?.() }, "Cancel"))));
}
async function onQuickShare(exportOpt, ev) {
    toaster.toast({ title: "Quick Share", body: "Preparing files…", duration: 2000 });
    const files = await captureExport(exportOpt, ev);
    if (!files.length) {
        toaster.toast({ title: "Quick Share", body: "Couldn't capture any files to share" });
        return;
    }
    DFL.showModal(window.SP_REACT.createElement(SendModal, { files: files }));
}
/* ---------- jsx hook ---------- */
// Decky's FCTrampoline (@decky/ui) temporarily swaps window.SP_JSX.jsx for a stub while it renders some components and
// then RESTORES the native function it captured earlier - which wiped a plainly assigned wrapper again and again (seen
// via a setter trap: applyStubsIfNeeded / removeStubsIfNeeded). So `jsx` becomes an accessor: the getter always returns
// our wrapper, the setter only records what others assign as the underlying implementation (native, or Decky's stub),
// and the wrapper delegates to whatever is underneath at call time. The state lives on window because Decky loads a new
// plugin instance before it dismounts the old one.
const W = window;
let myWrapper = null;
let retryTimer;
let watchTimer;
const SHEET_RE = /\.options\.map\(\(\{label:\w+,key:\w+,\.\.\.\w+\}\)/;
const isSheet = (e) => typeof e === "function" && SHEET_RE.test(Function.prototype.toString.call(e));
function findShareSheet() {
    // 1) already-loaded modules
    try {
        const hit = DFL.findModuleExport(isSheet);
        if (hit)
            return hit;
    }
    catch { /* fall through */ }
    // 2) Steam evaluates the media modules lazily (first visit of the media page), so at boot the sheet is usually not
    //    loaded yet: scan the module *sources* for the sheet's render loop and require that module ourselves.
    try {
        let req;
        W.webpackChunksteamui.push([[Symbol()], {}, (r) => { req = r; }]);
        for (const id of Object.keys(req.m)) {
            let src = "";
            try {
                src = Function.prototype.toString.call(req.m[id]);
            }
            catch {
                continue;
            }
            if (!SHEET_RE.test(src))
                continue;
            const exp = req(id);
            for (const k of Object.keys(exp || {})) {
                try {
                    if (isSheet(exp[k]))
                        return exp[k];
                }
                catch { /* getter threw */ }
            }
        }
    }
    catch (e) {
        console.warn("[QuickShare] module scan failed", e);
    }
    return null;
}
function hookState(rt) {
    let st = W.__qsHook;
    if (!st || st.rt !== rt) {
        const created = { rt, base: rt.jsx, underlying: rt.jsx, active: null, wrappers: new Set() };
        st = W.__qsHook = created;
        Object.defineProperty(rt, "jsx", {
            configurable: true, enumerable: true,
            get: () => created.active ?? created.underlying,
            // Decky may have captured the getter's value (our wrapper) as its "old" jsx and write that back when it removes its
            // stub: that means "back to normal", i.e. the original function, never a self-reference
            set: (v) => { created.underlying = (v === created.active || created.wrappers.has(v)) ? created.base : v; },
        });
    }
    return st;
}
function installShareSheet(attempt = 0) {
    const rt = W.SP_JSX;
    const shareSheet = rt ? findShareSheet() : null;
    if (!shareSheet || !rt) {
        // keep trying (2 s, backing off to 10 s): the entry must appear whenever the media modules become available
        if (attempt === 40)
            console.warn("[QuickShare] share sheet not found yet; still retrying");
        retryTimer = window.setTimeout(() => installShareSheet(attempt + 1), Math.min(10000, 2000 + attempt * 500));
        return;
    }
    const st = hookState(rt);
    const wrapper = function (type, props, key) {
        if (type === shareSheet && Array.isArray(props?.options)) {
            const exp = props.options.find((o) => o && o.key === "export");
            if (exp && !props.options.some((o) => o?.key === KEY)) {
                props = {
                    ...props,
                    options: [...props.options, {
                            key: KEY, label: "Quick Share", icon: window.SP_REACT.createElement(FaShareAlt, null), onSelected: (ev) => onQuickShare(exp, ev),
                        }],
                };
                return st.underlying.call(this, type, props, key);
            }
        }
        return st.underlying.apply(this, arguments);
    };
    st.wrappers.add(wrapper);
    st.active = wrapper;
    myWrapper = wrapper;
    // window.SP_JSX itself being replaced would leave us on a dead object: hook the new one
    window.clearInterval(watchTimer);
    watchTimer = window.setInterval(() => {
        if (myWrapper && W.SP_JSX && W.SP_JSX !== rt) {
            (W.__qsHealLog || (W.__qsHealLog = [])).push({ t: Date.now(), what: "SP_JSX object replaced" });
            console.warn("[QuickShare] SP_JSX object replaced; re-hooking");
            window.clearInterval(watchTimer);
            myWrapper = null;
            installShareSheet();
        }
    }, 5000);
}
function uninstallShareSheet() {
    window.clearTimeout(retryTimer);
    window.clearInterval(watchTimer);
    const st = W.__qsHook;
    // only switch off our own wrapper (an old instance must not strip the new instance's hook); the accessor stays, harmless
    if (st && myWrapper && st.active === myWrapper)
        st.active = null;
    myWrapper = null;
}

const getState = callable("get_state");
const setSettings = callable("set_settings");
const discover = callable("discover");
const sendFiles = callable("send_files");
const respond = callable("respond");
const clearFinished = callable("clear_finished");
const startDaemon = callable("start_daemon");
const stopDaemon = callable("stop_daemon");
const restartDaemon = callable("restart_daemon");
const getLog = callable("get_log");
const wifiDirectTest = callable("wifi_direct_test");
/* ---------- shared store (events arrive while the panel is closed too) ---------- */
let state = null;
const listeners = new Set();
const notify = () => listeners.forEach(f => f());
const refresh = async () => { try {
    state = await getState();
    notify();
}
catch (e) {
    console.warn("[QuickShare]", e);
} };
const FINAL = new Set(["Finished", "Cancelled", "Rejected", "Disconnected"]);
const STATE_LABEL = {
    WaitingForUserConsent: "Waiting for consent", ReceivingFiles: "Receiving", SendingFiles: "Sending", Finished: "Done",
    Cancelled: "Cancelled", Rejected: "Rejected", Disconnected: "Disconnected", SentIntroduction: "Waiting for the other device",
};
const label = (s) => (s && STATE_LABEL[s]) || (s ? "Connecting…" : "");
const base = (p) => p.split("/").pop() || p;
const size = (n) => !n ? "" : n > 1 << 30 ? (n / (1 << 30)).toFixed(1) + " GB" : n > 1 << 20 ? (n / (1 << 20)).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
function describe(m) {
    if (!m)
        return "";
    if (m.files?.length)
        return m.files.length === 1 ? base(m.files[0]) : `${m.files.length} files`;
    if (m.text)
        return m.text.length > 60 ? m.text.slice(0, 60) + "…" : m.text;
    if (m.wifi_ssid)
        return "Wi-Fi: " + m.wifi_ssid;
    return m.preview || "";
}
const toasted = new Set();
function onEvent(ev) {
    if (ev?.ev === "transfer" && ev.kind === "in") {
        const key = ev.id + ":" + ev.state;
        if (ev.state === "WaitingForUserConsent" && !toasted.has(key)) {
            toasted.add(key);
            const m = ev.meta || {};
            toaster.toast({
                title: `Quick Share · ${m.from || "nearby device"}`,
                body: `${describe(m) || "wants to send content"}${m.pin ? ` (PIN ${m.pin})` : ""} — open the Quick Access menu to accept`,
                duration: 8000, critical: true,
                onClick: () => DFL.Navigation.OpenQuickAccessMenu(),
            });
        }
        else if (ev.state === "Finished" && !toasted.has(key)) {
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
    const [, force] = SP_REACT.useState(0);
    SP_REACT.useEffect(() => {
        const f = () => force(n => n + 1);
        listeners.add(f);
        refresh();
        return () => { listeners.delete(f); };
    }, []);
    return state;
}
function TransferRow({ t }) {
    const m = t.meta || {};
    const pct = m.total ? Math.min(100, (100 * (m.ack || 0)) / m.total) : undefined;
    const waiting = t.kind === "in" && t.state === "WaitingForUserConsent";
    const active = !FINAL.has(t.state || "");
    return (window.SP_REACT.createElement(window.SP_REACT.Fragment, null,
        window.SP_REACT.createElement(DFL.PanelSectionRow, null,
            window.SP_REACT.createElement(DFL.Field, { label: `${t.kind === "in" ? "⬇ " : "⬆ "}${m.from || (t.kind === "out" ? "Send" : "nearby device")}`, description: `${describe(m)}${m.total ? " · " + size(m.total) : ""}${m.pin ? ` · PIN ${m.pin}` : ""}`, bottomSeparator: "none" }, label(t.state))),
        active && pct !== undefined && (t.state === "ReceivingFiles" || t.state === "SendingFiles") && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
            window.SP_REACT.createElement(DFL.ProgressBarWithInfo, { nProgress: pct, sOperationText: `${size(m.ack)} / ${size(m.total)}` }))),
        waiting && (window.SP_REACT.createElement(window.SP_REACT.Fragment, null,
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: () => respond(t.id, "accept") }, "Accept")),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: () => respond(t.id, "decline") }, "Decline")))),
        active && !waiting && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
            window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: () => respond(t.id, "cancel") }, "Cancel"))),
        t.state === "Finished" && t.kind === "in" && m.text && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
            window.SP_REACT.createElement(DFL.Field, { label: "Content", description: m.text })))));
}
let picked = [];
function Content() {
    const s = useStore();
    const [files, setFiles] = SP_REACT.useState(picked);
    const [log, setLog] = SP_REACT.useState(null);
    const [name, setName] = SP_REACT.useState(null);
    SP_REACT.useEffect(() => { picked = files; }, [files]);
    if (!s)
        return window.SP_REACT.createElement(DFL.PanelSection, null,
            window.SP_REACT.createElement(DFL.PanelSectionRow, null, "Loading\u2026"));
    const cfg = s.settings;
    const pending = s.transfers.filter(t => t.kind === "in" && t.state === "WaitingForUserConsent");
    const others = s.transfers.filter(t => !(t.kind === "in" && t.state === "WaitingForUserConsent"));
    const pick = async () => {
        try {
            const start = files.length ? files[files.length - 1].replace(/\/[^/]*$/, "") : (s.user_home || "/");
            const r = await openFilePicker(0, start);
            if (r?.realpath && !files.includes(r.realpath))
                setFiles([...files, r.realpath]);
        }
        catch { /* cancelled */ }
    };
    const send = async (ep) => {
        const r = await sendFiles(ep.id, files);
        if (!r.ok)
            toaster.toast({ title: "Quick Share", body: r.error || "Send failed" });
        else
            setFiles([]);
    };
    return (window.SP_REACT.createElement(window.SP_REACT.Fragment, null,
        pending.length > 0 && (window.SP_REACT.createElement(DFL.PanelSection, { title: "Incoming requests" }, pending.map(t => window.SP_REACT.createElement(TransferRow, { key: t.id, t: t })))),
        window.SP_REACT.createElement(DFL.PanelSection, { title: "Quick Share" },
            !s.has_binary && window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.Field, { label: "qsd binary missing", description: "Plugin install is incomplete \u2014 run daemon/build.sh and re-copy the plugin" })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ToggleField, { label: "Service", description: s.running ? (s.ready ? `Running · ${s.ready.name}` : "Starting…") : "Stopped", checked: s.running, onChange: async (v) => { if (v)
                        await startDaemon();
                    else
                        await stopDaemon(); refresh(); } })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.DropdownItem, { label: "Visibility", rgOptions: VISIBILITY, selectedOption: cfg.visibility, onChange: async (o) => { await setSettings({ visibility: o.data }); refresh(); } })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement("div", { style: { padding: "2px 2px 6px", fontSize: 12, opacity: 0.8 } },
                    "Running as ",
                    window.SP_REACT.createElement("b", null, s.user),
                    " (home ",
                    s.user_home,
                    "). Both devices need Bluetooth on and to be on the same Wi-Fi network for LAN-speed transfers."))),
        window.SP_REACT.createElement(DFL.PanelSection, { title: "Send files" },
            files.map(f => (window.SP_REACT.createElement(DFL.PanelSectionRow, { key: f },
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", description: "Tap to remove", onClick: () => setFiles(files.filter(x => x !== f)) }, base(f))))),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: pick }, files.length ? "Add another file" : "Choose files")),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ToggleField, { label: "Search for nearby devices", description: "Open Quick Share on your phone (set it to receive)", checked: s.discovering, onChange: async (v) => { await discover(v); refresh(); } })),
            s.discovering && s.endpoints.length === 0 && window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.Field, { label: "Searching\u2026" })),
            s.endpoints.filter(ep => ep.hidden).length > 0 && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.Field, { label: `${s.endpoints.filter(ep => ep.hidden).map(ep => ep.name || ep.ip).join(", ")} visible to contacts only`, description: "Set \u201CWho can share with you\u201D to \u201CEveryone\u201D in their Quick Share settings" }))),
            s.endpoints.filter(ep => !ep.hidden).map(ep => (window.SP_REACT.createElement(DFL.PanelSectionRow, { key: ep.id },
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", disabled: !files.length, description: (ep.ble ? "Bluetooth" : ep.ip || "") + (files.length ? "" : " · choose files first"), onClick: () => send(ep) }, "Send to " + (ep.name || ep.id)))))),
        others.length > 0 && (window.SP_REACT.createElement(DFL.PanelSection, { title: "Transfers" },
            others.map(t => window.SP_REACT.createElement(TransferRow, { key: t.id, t: t })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: async () => { await clearFinished(); refresh(); } }, "Clear finished")))),
        window.SP_REACT.createElement(DFL.PanelSection, { title: "Settings" },
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.TextField, { label: "Device name", value: name ?? cfg.device_name, onChange: e => setName(e.target.value) })),
            name !== null && name.trim() && name !== cfg.device_name && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: async () => { await setSettings({ device_name: name.trim() }); setName(null); refresh(); } }, "Save name (restarts service)"))),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ToggleField, { label: "Auto-accept", description: "Accept incoming files without asking (still shows a toast)", checked: cfg.auto_accept, onChange: async (v) => { await setSettings({ auto_accept: v }); refresh(); } })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ToggleField, { label: "Wi-Fi Direct bandwidth upgrade", description: "Host a DIRECT-xx group on a second interface when devices aren't on the same Wi-Fi", checked: cfg.wifi_direct, onChange: async (v) => { await setSettings({ wifi_direct: v }); refresh(); } })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.Field, { label: "Save location", description: cfg.download_dir })),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: async () => {
                        try {
                            const r = await wifiDirectTest();
                            if (r && r.ok === false) {
                                // backend returns the full traceback; show the meaningful lines (skip "  File …" frames)
                                const lines = String(r.error || "unknown error").trim().split("\n")
                                    .filter((l) => l && !/^\s/.test(l) && !/^Traceback/.test(l));
                                toaster.toast({ title: "Wi-Fi Direct test failed", body: lines.slice(-4).join("\n"), duration: 15000, critical: true });
                            }
                            else {
                                toaster.toast({ title: "Wi-Fi Direct test", body: `Group "${r.ssid}" (key ${r.password}) up for 60 s on ${r.iface} @ ${r.frequency} MHz — join it from your phone to verify`, duration: 12000 });
                            }
                        }
                        catch (e) {
                            toaster.toast({ title: "Wi-Fi Direct test", body: String(e) });
                        }
                    } }, "Test Wi-Fi Direct group (60 s)")),
            window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: async () => setLog(log ? null : await getLog(30)) }, log ? "Hide log" : "Show log")),
            log && (window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement("div", { style: { fontSize: 10, whiteSpace: "pre-wrap", wordBreak: "break-all", opacity: 0.8 } }, log.join("\n")))),
            log && window.SP_REACT.createElement(DFL.PanelSectionRow, null,
                window.SP_REACT.createElement(DFL.ButtonItem, { layout: "below", onClick: async () => { await restartDaemon(); refresh(); } }, "Restart service")))));
}
// Deep Idle (screen off + music) asks background work to stop: the daemon is stopped only if it is running, and started
// again only if this handler stopped it, so a daemon the user switched off stays off
let stoppedByIdle = false;
async function onDeepIdle(e) {
    const active = !!e?.detail?.active;
    if (active && e?.detail?.stopQuickShare) {
        try {
            const st = await getState();
            if (st.running) {
                stoppedByIdle = true;
                await stopDaemon();
                refresh();
            }
        }
        catch { /* ignore */ }
    }
    else if (!active && stoppedByIdle) {
        stoppedByIdle = false;
        try {
            await startDaemon();
            refresh();
        }
        catch { /* ignore */ }
    }
}
var index = definePlugin(() => {
    const handler = addEventListener("qs_event", onEvent);
    window.addEventListener("deepidle", onDeepIdle);
    refresh();
    installShareSheet();
    return {
        name: "Quick Share",
        titleView: window.SP_REACT.createElement("div", { className: DFL.staticClasses.Title }, "Quick Share"),
        content: window.SP_REACT.createElement(Content, null),
        icon: window.SP_REACT.createElement(FaShareAlt, null),
        onDismount() { removeEventListener("qs_event", handler); window.removeEventListener("deepidle", onDeepIdle); uninstallShareSheet(); },
    };
});

export { index as default };
//# sourceMappingURL=index.js.map
