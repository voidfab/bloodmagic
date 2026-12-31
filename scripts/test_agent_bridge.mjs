// SPDX-License-Identifier: MIT
// Self-contained Node test suite for docs/components/agent-bridge.js

import test from "node:test";
import assert from "node:assert/strict";
import {
  PROTOCOL_VERSION,
  LIMITS,
  createAgentBridge,
  validateWsUrl,
  validateNavigateUrl,
  normalizeControlId,
} from "../docs/components/agent-bridge.js";

class MockClassList {
  constructor(initial = []) {
    this._set = new Set(initial);
  }
  add(c) { this._set.add(c); }
  remove(c) { this._set.delete(c); }
  contains(c) { return this._set.has(c); }
  toggle(c, force) {
    if (force === undefined) {
      if (this._set.has(c)) { this._set.delete(c); return false; }
      this._set.add(c); return true;
    }
    if (force) this._set.add(c);
    else this._set.delete(c);
    return Boolean(force);
  }
}

class MockElement {
  constructor(tag, attrs = {}, opts = {}) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.attrs = new Map();
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) this.attrs.set(k, String(v));
    }
    this.children = [];
    this.parentNode = null;
    this.shadowRoot = null;
    this.listeners = new Map();
    this.events = [];
    this.style = {};
    this.classList = new MockClassList(opts.classes || []);
    this.textContent = opts.text ?? "";
    this.disabled = Boolean(opts.disabled || this.attrs.has("disabled"));
    this.hidden = Boolean(opts.hidden || this.attrs.has("hidden"));
    this.rect = opts.rect || { left: 10, top: 20, width: 120, height: 32 };
    this.value = opts.value !== undefined ? opts.value : this.attrs.get("value") ?? "";
    this.checked = Boolean(opts.checked);
    this.selectedIndex = opts.selectedIndex ?? 0;
    this.min = opts.min !== undefined ? opts.min : this.attrs.get("min");
    this.max = opts.max !== undefined ? opts.max : this.attrs.get("max");
    this.step = opts.step !== undefined ? opts.step : this.attrs.get("step");
    this.scrollLeft = 0;
    this.scrollTop = 0;
    this.clickCount = 0;
    this.focused = false;
    this.doc = opts.doc || null;
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  attachShadow() {
    this.shadowRoot = new MockElement("shadow-root", {}, { doc: this.doc });
    this.shadowRoot.nodeType = 11;
    this.shadowRoot.host = this;
    return this.shadowRoot;
  }

  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
    if (k === "disabled") this.disabled = true;
    if (k === "hidden") this.hidden = true;
  }
  removeAttribute(k) {
    this.attrs.delete(k);
    if (k === "disabled") this.disabled = false;
    if (k === "hidden") this.hidden = false;
  }

  getBoundingClientRect() { return this.rect; }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(ev) {
    this.events.push(ev);
    const set = this.listeners.get(ev.type);
    if (set) {
      for (const fn of set) fn(ev);
    }
    if (ev.bubbles && this.parentNode && typeof this.parentNode.dispatchEvent === "function") {
      this.parentNode.dispatchEvent(ev);
    }
    return true;
  }

  click() {
    this.clickCount += 1;
    if (this.tagName === "INPUT" && this.getAttribute("type") === "checkbox") {
      this.checked = !this.checked;
      this.dispatchEvent({ type: "input", bubbles: true });
      this.dispatchEvent({ type: "change", bubbles: true });
    }
    this.dispatchEvent({ type: "click", bubbles: true });
  }

  focus() {
    this.focused = true;
    if (this.doc) this.doc.activeElement = this;
  }

  querySelector(sel) {
    if (sel.startsWith("#")) {
      const want = sel.slice(1);
      return this._find((n) => n.getAttribute("id") === want);
    }
    if (sel.startsWith(".")) {
      const want = sel.slice(1);
      return this._find((n) => n.classList.contains(want));
    }
    const attrMatch = sel.match(/^\[([a-z0-9-]+)="([^"]+)"\]$/i);
    if (attrMatch) {
      return this._find((n) => n.getAttribute(attrMatch[1]) === attrMatch[2]);
    }
    return this._find((n) => n.tagName.toLowerCase() === sel.toLowerCase());
  }

  _find(pred) {
    for (const c of this.children) {
      if (pred(c)) return c;
      const hit = c._find(pred);
      if (hit) return hit;
    }
    return null;
  }
}

class MockWebSocket {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.closed = false;
    this._listeners = new Map();
    MockWebSocket.instances.push(this);
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(fn);
  }
  send(data) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.closed = true;
    this._emit("close", {});
  }
  _open() {
    this.readyState = 1;
    this._emit("open", {});
  }
  _receive(obj) {
    this._emit("message", { data: typeof obj === "string" ? obj : JSON.stringify(obj) });
  }
  _emit(type, ev) {
    const set = this._listeners.get(type);
    if (set) {
      for (const fn of set) fn(ev);
    }
  }
}

function createMockEnv(opts = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const root = new MockElement("html", { "data-studio": "audio-master" });
  const body = new MockElement("body");
  root.appendChild(body);

  const doc = {
    title: opts.title || "Test Studio",
    documentElement: root,
    body,
    activeElement: body,
    createElement(tag) {
      return new MockElement(tag, {}, { doc });
    },
    querySelector(sel) {
      return root.querySelector(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (set) for (const fn of set) fn(ev);
    },
  };
  root.doc = doc;
  body.doc = doc;
  body.parentNode = doc;

  const historyPushes = [];
  let rafSeq = 1;
  const rafQueue = [];
  let fakeNow = 1000;

  const locationUrl = new URL(opts.href || "http://127.0.0.1:8080/web_audio_master/?mode=0");
  const location = {
    get href() { return locationUrl.href; },
    get origin() { return locationUrl.origin; },
    get pathname() { return locationUrl.pathname; },
    get search() { return locationUrl.search; },
    get hash() { return locationUrl.hash; },
    set hash(v) { locationUrl.hash = v; },
    assign(next) { locationUrl.href = next; },
  };

  const win = {
    document: doc,
    location,
    innerWidth: 1280,
    innerHeight: 720,
    scrollX: 0,
    scrollY: 0,
    devicePixelRatio: 2,
    WebSocket: MockWebSocket,
    performance: {
      now: () => fakeNow,
    },
    history: {
      pushState(_state, _title, url) {
        historyPushes.push(url);
        const resolved = new URL(url, locationUrl);
        locationUrl.href = resolved.href;
      },
    },
    scrollTo({ left = 0, top = 0 }) {
      win.scrollX = left;
      win.scrollY = top;
    },
    scrollBy({ left = 0, top = 0 }) {
      win.scrollX += left;
      win.scrollY += top;
    },
    requestAnimationFrame(cb) {
      const id = rafSeq++;
      rafQueue.push({ id, cb });
      return id;
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = winListeners.get(ev.type);
      if (set) for (const fn of set) fn(ev);
    },
    _emitMessage(event) {
      const set = winListeners.get("message");
      if (set) {
        return Promise.all(Array.from(set).map((fn) => fn(event)));
      }
      return Promise.resolve([]);
    },
    _advanceNow(dt) { fakeNow += dt; },
    _flushRaf() {
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) item.cb(fakeNow);
    },
    _historyPushes: historyPushes,
  };

  // Build rich test fixture with light DOM, shadow DOM, and bm-* controls
  const dial = new MockElement(
    "bm-light-dial",
    { id: "master-gain", min: "-24", max: "12", step: "0.5", "aria-label": "Master Gain" },
    { value: 0, rect: { left: 20, top: 40, width: 88, height: 88 }, doc }
  );
  const dialShadow = dial.attachShadow();
  const shadowReset = new MockElement(
    "button",
    { "data-agent-id": "dial-inner-reset", "aria-label": "Reset Dial" },
    { text: "0dB", doc }
  );
  dialShadow.appendChild(shadowReset);
  body.appendChild(dial);

  const strip = new MockElement(
    "bm-signal-strip",
    { id: "timeline", min: "0", max: "100", step: "1" },
    { value: 25, rect: { left: 20, top: 140, width: 320, height: 48 }, doc }
  );
  body.appendChild(strip);

  const toggle = new MockElement(
    "input",
    { id: "limiter-on", type: "checkbox", "aria-label": "Limiter" },
    { checked: true, doc }
  );
  body.appendChild(toggle);

  const select = new MockElement("select", { id: "preset", "aria-label": "Preset" }, { value: "broadcast", selectedIndex: 0, doc });
  const opt0 = new MockElement("option", { value: "broadcast" }, { text: "Broadcast -14 LUFS", doc });
  const opt1 = new MockElement("option", { value: "cinema" }, { text: "Cinema -24 LUFS", doc });
  select.appendChild(opt0);
  select.appendChild(opt1);
  select.options = [opt0, opt1];
  body.appendChild(select);

  const tablist = new MockElement("div", { id: "stage-tabs", role: "tablist" }, { doc });
  const tab0 = new MockElement("button", { id: "tab-loudness", role: "tab", "aria-selected": "true" }, { text: "Loudness", classes: ["active"], doc });
  const tab1 = new MockElement("button", { id: "tab-space", role: "tab", "aria-selected": "false" }, { text: "Space", doc });
  tablist.appendChild(tab0);
  tablist.appendChild(tab1);
  body.appendChild(tablist);

  const textIn = new MockElement("input", { name: "session_note", type: "text", "aria-label": "Session Note" }, { value: "take-1", doc });
  body.appendChild(textIn);

  const hiddenIn = new MockElement("input", { id: "csrf", type: "hidden" }, { value: "ignored", doc });
  body.appendChild(hiddenIn);

  const disabledBtn = new MockElement("button", { id: "locked-btn", disabled: "" }, { text: "Locked", disabled: true, doc });
  body.appendChild(disabledBtn);

  const canvas = new MockElement("canvas", { id: "stage", "aria-label": "3D Scope Stage" }, { rect: { left: 100, top: 100, width: 400, height: 300 }, doc });
  canvas.width = 400;
  canvas.height = 300;
  body.appendChild(canvas);

  const dupBtn1 = new MockElement("button", { "aria-label": "Apply" }, { text: "Apply", doc });
  const dupBtn2 = new MockElement("button", { "aria-label": "Apply" }, { text: "Apply", doc });
  body.appendChild(dupBtn1);
  body.appendChild(dupBtn2);

  return {
    win,
    doc,
    els: { dial, shadowReset, strip, toggle, select, tablist, tab0, tab1, textIn, disabledBtn, canvas, dupBtn1, dupBtn2 },
  };
}

test("auto-discovery walks light DOM, open shadow DOM, bm-* controls, and resolves deterministic IDs", () => {
  const { win, doc } = createMockEnv();
  const bridge = createAgentBridge({ window: win, document: doc });
  const snap = bridge.snapshot();

  assert.equal(snap.protocol, PROTOCOL_VERSION);
  assert.equal(snap.page.title, "Test Studio");
  assert.equal(snap.page.viewport.width, 1280);
  assert.equal(snap.control_count, snap.controls.length);

  const byId = new Map(snap.controls.map((c) => [c.id, c]));
  assert.equal(byId.get("master-gain")?.kind, "slider");
  assert.equal(byId.get("master-gain")?.min, -24);
  assert.equal(byId.get("master-gain")?.max, 12);
  assert.equal(byId.get("dial-inner-reset")?.shadow, true);
  assert.equal(byId.get("dial-inner-reset")?.kind, "button");
  assert.equal(byId.get("timeline")?.kind, "scrubber");
  assert.equal(byId.get("limiter-on")?.kind, "toggle");
  assert.equal(byId.get("limiter-on")?.value, true);
  assert.equal(byId.get("preset")?.kind, "select");
  assert.deepEqual(byId.get("preset")?.options, ["Broadcast -14 LUFS", "Cinema -24 LUFS"]);
  assert.equal(byId.get("stage-tabs")?.kind, "tabs");
  assert.equal(byId.get("stage-tabs")?.active_tab, "Loudness");
  assert.equal(byId.get("session_note")?.kind, "text");
  assert.equal(byId.get("stage")?.kind, "camera");
  assert.equal(byId.get("locked-btn")?.disabled, true);
  assert.equal(byId.has("csrf"), false);
  // Deterministic deduplication for colliding aria-label IDs
  assert.equal(byId.has("apply"), true);
  assert.equal(byId.has("apply-2"), true);
  assert.equal(normalizeControlId("  My Control! #1  "), "my_control_1");
});

test("dispatch clamps slider bounds, fires input/change, handles tabs/select/text/drag/key/highlight", () => {
  const { win, doc, els } = createMockEnv();
  const bridge = createAgentBridge({ window: win, document: doc });

  // Bounds clamping high and low on bm-light-dial
  const hi = bridge.dispatch({ action: "set_value", target: "master-gain", value: 99 });
  assert.equal(hi.accepted, true);
  assert.equal(hi.value, 12);
  assert.equal(hi.clamped, true);
  assert.equal(els.dial.value, 12);
  assert.deepEqual(els.dial.events.map((e) => e.type), ["input", "change"]);

  const lo = bridge.dispatch({ action: "set_value", target: "master-gain", value: -999 });
  assert.equal(lo.accepted, true);
  assert.equal(lo.value, -24);
  assert.equal(lo.clamped, true);

  // Non-finite rejected
  const nanRes = bridge.dispatch({ action: "set_value", target: "master-gain", value: Number.NaN });
  assert.equal(nanRes.accepted, false);
  assert.equal(nanRes.error_code, "non_finite_number");

  // Step action
  const stepRes = bridge.dispatch({ action: "step", target: "master-gain", delta: 4 });
  assert.equal(stepRes.accepted, true);
  assert.equal(stepRes.value, -22);

  // Disabled control fails closed
  const disRes = bridge.dispatch({ action: "click", target: "locked-btn" });
  assert.equal(disRes.accepted, false);
  assert.equal(disRes.error_code, "control_disabled");

  // Select option and tab
  const selRes = bridge.dispatch({ action: "select_option", target: "preset", index: 1 });
  assert.equal(selRes.accepted, true);
  assert.equal(els.select.selectedIndex, 1);
  assert.equal(els.select.value, "cinema");

  const tabRes = bridge.dispatch({ action: "select_tab", target: "stage-tabs", index: 1 });
  assert.equal(tabRes.accepted, true);
  assert.equal(els.tab1.getAttribute("aria-selected"), "true");
  assert.equal(els.tab0.getAttribute("aria-selected"), "false");

  // Type text and NUL rejection
  const txtRes = bridge.dispatch({ action: "type_text", target: "session_note", text: "master-v2" });
  assert.equal(txtRes.accepted, true);
  assert.equal(els.textIn.value, "master-v2");
  const nulRes = bridge.dispatch({ action: "type_text", target: "session_note", text: "bad\0text" });
  assert.equal(nulRes.accepted, false);
  assert.equal(nulRes.error_code, "invalid_text");

  // Synthetic pointer_drag sequence
  const dragRes = bridge.dispatch({ action: "pointer_drag", target: "stage", dx: 80, dy: -40, steps: 4 });
  assert.equal(dragRes.accepted, true);
  const dragTypes = els.canvas.events.map((e) => e.type);
  assert.equal(dragTypes[0], "pointerdown");
  assert.equal(dragTypes.filter((t) => t === "pointermove").length, 4);
  assert.equal(dragTypes[dragTypes.length - 2], "pointerup");

  // Keyboard dispatch
  const keyRes = bridge.dispatch({ action: "key", target: "stage", key: "Space" });
  assert.equal(keyRes.accepted, true);
  assert.equal(bridge.snapshot().last_key, "Space");
  assert.equal(bridge.snapshot().key_press_count, 1);

  // TV-mode highlight ring creates internal node (ignored by discovery)
  const hlRes = bridge.dispatch({ action: "highlight", target: "master-gain", durationMs: 0 });
  assert.equal(hlRes.accepted, true);
  assert.equal(doc.body.children.some((c) => c.getAttribute("data-bm-agent-internal") === "true"), true);
  assert.equal(bridge.discoverControls().some((c) => c.id.includes("div")), false);
  bridge.dispatch({ action: "highlight", clear: true });
});

test("navigate allows hash and same-origin paths but rejects javascript:, data:, and cross-origin URLs", () => {
  const { win, doc } = createMockEnv({ href: "http://127.0.0.1:8080/web_audio_master/" });
  const bridge = createAgentBridge({ window: win, document: doc });

  for (const bad of [
    "javascript:alert(1)",
    "  JAVASCRIPT:void(0)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example/hijack",
    "https://evil.example/steal",
    "http://127.0.0.1:9999/other-origin",
  ]) {
    const v = validateNavigateUrl(bad, win.location.href);
    assert.equal(v.ok, false, `expected ${bad} to be rejected`);
    const out = bridge.dispatch({ action: "navigate", url: bad });
    assert.equal(out.accepted, false, `expected dispatch navigate(${bad}) to fail closed`);
    assert.equal(out.error_code, "unsafe_navigation");
  }

  const hashRes = bridge.dispatch({ action: "navigate", url: "#delivery" });
  assert.equal(hashRes.accepted, true);
  assert.equal(win.location.hash, "#delivery");

  const pathRes = bridge.dispatch({ action: "navigate", url: "/web_audio_master/?mode=3" });
  assert.equal(pathRes.accepted, true);
  assert.equal(win.location.search, "?mode=3");
});

test("runMacro supports wait, slow clock scaling with restore, until polling/timeout, snapshot, reset, and bounded audit log", async () => {
  const { win, doc, els } = createMockEnv();
  const bridge = createAgentBridge({ window: win, document: doc, maxLogEntries: 6 });
  bridge.captureBaseline();

  // Trigger an async state change after 25ms for `until`
  setTimeout(() => {
    els.textIn.value = "ready-now";
  }, 25);

  let rafTsSeen = null;
  const report = await bridge.runMacro([
    { action: "slow", scale: 0.25 },
    { action: "set_value", target: "master-gain", value: 6 },
    { action: "toggle", target: "limiter-on", value: false },
    { action: "wait", ms: 15 },
    { action: "until", target: "session_note", equals: "ready-now", timeoutMs: 500, intervalMs: 10 },
    { action: "snapshot", label: "mid-run" },
    { action: "reset" },
  ]);

  assert.equal(report.failed, 0);
  assert.equal(report.executed, 7);
  assert.equal(report.snapshots.length, 1);
  assert.equal(report.snapshots[0].snapshot.controls.find((c) => c.id === "master-gain").value, 6);
  // Reset restored initial baseline values and clock scale
  assert.equal(els.dial.value, 0);
  assert.equal(els.toggle.checked, true);
  assert.equal(els.textIn.value, "take-1");
  assert.equal(bridge.timeScale, 1.0);
  // Bounded audit ring cap enforced
  assert.equal(bridge.getAuditLog().length, 6);

  // Verify slow clock scaling math and clean restoration
  const origRaf = win.requestAnimationFrame;
  const origNow = win.performance.now;
  bridge.setTimeScale(0.5);
  win.requestAnimationFrame((ts) => { rafTsSeen = ts; });
  win._advanceNow(100);
  win._flushRaf();
  assert.equal(rafTsSeen, 1050);
  assert.equal(win.performance.now(), 1050);
  bridge.restoreClock();
  assert.equal(win.requestAnimationFrame, origRaf);
  assert.equal(win.performance.now, origNow);

  // Verify `until` fails closed on timeout
  const timeoutReport = await bridge.runMacro([
    { action: "until", target: "session_note", equals: "never-matches", timeoutMs: 30, intervalMs: 10 },
  ]);
  assert.equal(timeoutReport.failed, 1);
  assert.equal(timeoutReport.outcomes[0].error_code, "timeout");
});

test("JSON-RPC 2.0 handles all agent.* methods and origin-checked postMessage rejects wildcards and foreign origins", async () => {
  const { win, doc } = createMockEnv({ href: "http://127.0.0.1:8080/web_audio_master/" });
  const bridge = createAgentBridge({ window: win, document: doc });

  const ping = await bridge.handleRpc({ jsonrpc: "2.0", id: 1, method: "agent.ping" });
  assert.equal(ping.result.ok, true);
  assert.equal(ping.result.protocol, PROTOCOL_VERSION);

  const list = await bridge.handleRpc({ jsonrpc: "2.0", id: 2, method: "agent.list_controls", params: { kind: "slider" } });
  assert.equal(list.result.controls.length, 1);
  assert.equal(list.result.controls[0].id, "master-gain");

  const tv = await bridge.handleRpc({ jsonrpc: "2.0", id: 3, method: "agent.set_tv_mode", params: { enabled: true } });
  assert.equal(tv.result.tv_mode, true);

  const disp = await bridge.handleRpc({
    jsonrpc: "2.0",
    id: 4,
    method: "agent.dispatch",
    params: { action: "set_value", target: "master-gain", value: 3 },
  });
  assert.equal(disp.result.accepted, true);
  assert.equal(disp.result.value, 3);

  const log = await bridge.handleRpc({ jsonrpc: "2.0", id: 5, method: "agent.audit_log" });
  assert.ok(log.result.entries.length >= 1);

  const badMethod = await bridge.handleRpc({ jsonrpc: "2.0", id: 6, method: "agent.nope" });
  assert.equal(badMethod.error.code, -32601);

  // postMessage security: reject wildcard '*'
  assert.throws(() => bridge.enablePostMessage({ allowedOrigins: ["*"] }), /Wildcard/);

  // Defaults strictly to window.location.origin
  const allowed = bridge.enablePostMessage();
  assert.deepEqual(allowed, ["http://127.0.0.1:8080"]);

  const replies = [];
  const fakeSource = { postMessage(data, targetOrigin) { replies.push({ data, targetOrigin }); } };

  // Foreign origin MUST be ignored
  await win._emitMessage({
    origin: "https://evil.example",
    source: fakeSource,
    data: { jsonrpc: "2.0", id: 10, method: "agent.ping" },
  });
  assert.equal(replies.length, 0);

  // Same origin receives reply targeted strictly to event.origin
  await win._emitMessage({
    origin: "http://127.0.0.1:8080",
    source: fakeSource,
    data: { jsonrpc: "2.0", id: 11, method: "agent.ping" },
  });
  assert.equal(replies.length, 1);
  assert.equal(replies[0].targetOrigin, "http://127.0.0.1:8080");
  assert.equal(replies[0].data.result.ok, true);

  bridge.disablePostMessage();
});

test("WebSocket transport validates loopback/wss URLs, sends agent.hello, handles RPC, and enforces loopback-only ?bm_agent_ws", async () => {
  MockWebSocket.instances.length = 0;

  // Scheme & host validator checks
  assert.equal(validateWsUrl("ws://127.0.0.1:9222").ok, true);
  assert.equal(validateWsUrl("ws://localhost:9222/agent").ok, true);
  assert.equal(validateWsUrl("ws://[::1]:9222").ok, true);
  assert.equal(validateWsUrl("wss://agent.example/ws").ok, true);
  assert.equal(validateWsUrl("ws://remote.example:9222").ok, false);
  assert.equal(validateWsUrl("http://127.0.0.1:9222").ok, false);
  assert.equal(validateWsUrl("wss://remote.example/ws", { loopbackOnly: true }).ok, false);
  assert.equal(validateWsUrl("ws://127.0.0.1:9222", { loopbackOnly: true }).ok, true);

  // Query-param auto-connect rejects non-loopback even over wss://
  const envBad = createMockEnv({ href: "http://127.0.0.1:8080/?bm_agent_ws=wss://evil.example/ws&bm_tv=1" });
  const bridgeBad = createAgentBridge({ window: envBad.win, document: envBad.doc });
  const resBad = bridgeBad.applyQueryParams(envBad.win.location.search);
  assert.equal(resBad.tv, true);
  assert.equal(resBad.wsConnected, false);
  assert.equal(MockWebSocket.instances.length, 0);
  assert.equal(bridgeBad.getAuditLog()[0].error_code, "unsafe_ws_url");

  // Query-param auto-connect succeeds for loopback
  const envGood = createMockEnv({ href: "http://127.0.0.1:8080/?bm_agent_ws=ws://127.0.0.1:9333" });
  const bridgeGood = createAgentBridge({ window: envGood.win, document: envGood.doc });
  const resGood = bridgeGood.applyQueryParams(envGood.win.location.search);
  assert.equal(resGood.wsConnected, true);
  assert.equal(MockWebSocket.instances.length, 1);

  const sock = MockWebSocket.instances[0];
  sock._open();
  assert.equal(sock.sent.length, 1);
  const hello = JSON.parse(sock.sent[0]);
  assert.equal(hello.method, "agent.hello");
  assert.equal(hello.params.protocol, PROTOCOL_VERSION);
  assert.ok(hello.params.snapshot.control_count > 0);

  // Incoming JSON-RPC request over WebSocket
  sock._receive({ jsonrpc: "2.0", id: 99, method: "agent.dispatch", params: { action: "set_value", target: "master-gain", value: -6 } });
  await new Promise((r) => setTimeout(r, 10));
  const rpcReply = JSON.parse(sock.sent[1]);
  assert.equal(rpcReply.id, 99);
  assert.equal(rpcReply.result.accepted, true);
  assert.equal(rpcReply.result.value, -6);

  // Clean disconnect
  bridgeGood.disconnect();
  assert.equal(sock.closed, true);
  assert.equal(bridgeGood.connected, false);
  assert.equal(LIMITS.MAX_CONTROLS, 512);
});

test("a canvas page that tells its own controls is asked and never guessed", () => {
  const lines = [];
  const canvas = new MockElement("canvas", { tabindex: "0", "aria-label": "Lab" }, { rect: { left: 100, top: 50, width: 200, height: 100 } });
  canvas.width = 400;
  canvas.height = 200;
  canvas.bloodAgent = { now: {
    controls: () => [
      { id: "save", kind: "button", label: "Save", enabled: true, hidden: false, value: null, bounds: { x: 40, y: 20, w: 80, h: 40 } },
      { id: "gain", kind: "slider", label: "Gain", enabled: true, hidden: false, value: 0.5, min: 0, max: 1, step: 0.1 },
      { id: "name", kind: "text_input", label: "Name", enabled: true, hidden: false, value: null },
      { id: "day", kind: "select", label: "Day", enabled: true, hidden: true, value: { index: 0 }, options: ["Mon", "Tue"] },
    ],
    act: (line) => { lines.push(line); return { seq: lines.length, accepted: !line.includes("save"), error_code: line.includes("save") ? "needs_person" : "" }; },
  } };
  const twin = new MockElement("button", { "data-key": "1", "aria-label": "Save" });
  const body = new MockElement("body");
  for (const el of [canvas, twin]) { body.children.push(el); el.parentNode = body; }
  const doc = { body, title: "Lab", activeElement: canvas, querySelectorAll: (q) => (q === "canvas" ? [canvas] : []) };
  const bridge = createAgentBridge({ window: null, document: doc });

  const seen = bridge.discoverControls();
  assert.deepEqual(seen.map((c) => c.id), ["save", "gain", "name", "day"]);
  assert.deepEqual(seen[0].bounds, { x: 120, y: 60, w: 40, h: 20 });

  const refused = bridge.dispatch({ action: "click", target: "Save" });
  assert.equal(refused.accepted, false);
  assert.equal(refused.error_code, "needs_person");
  bridge.dispatch({ action: "step", target: "gain", delta: 2 });
  bridge.dispatch({ action: "select_option", target: "day", label: 'Tu"e' });
  assert.ok(!JSON.stringify([bridge.dispatch({ action: "type_text", target: "name", text: "my secret" }), bridge.getAuditLog()]).includes("secret"));
  assert.deepEqual(lines, ["click save", "slider gain 0.7", 'choose day "Tu\\"e"', "text name my secret"]);

  for (const action of [{ action: "key", key: "Enter" }, { action: "pointer_drag", target: "save", dx: 5 }, { action: "focus", target: "save" }]) {
    assert.equal(bridge.dispatch(action).error_code, "unsupported");
  }
  assert.equal(lines.length, 4);
});
