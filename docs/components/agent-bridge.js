// SPDX-License-Identifier: MIT
// BloodMagic Universal Agent Control Bridge (bm.agent_control.v1)
// Zero-dependency ES module: auto-discovery, universal actions, deterministic
// macros, TV-mode highlight ring, and multi-transport JSON-RPC 2.0 control plane.

export const PROTOCOL_VERSION = "bm.agent_control.v1";

export const LIMITS = Object.freeze({
  MAX_CONTROLS: 512,
  MAX_OPTIONS: 128,
  MAX_ID_LEN: 128,
  MAX_LABEL_LEN: 256,
  MAX_TEXT_LEN: 4096,
  MAX_LOG_ENTRIES: 1024,
  MAX_MACRO_ACTIONS: 1024,
  MAX_KEY_LEN: 64,
  MAX_WS_MESSAGE_BYTES: 262144,
  MAX_WAIT_MS: 60000,
  MAX_UNTIL_TIMEOUT_MS: 30000,
  CAMERA_MIN_PITCH: -89.9,
  CAMERA_MAX_PITCH: 89.9,
  CAMERA_MIN_ZOOM: 0.05,
  CAMERA_MAX_ZOOM: 1000.0,
});

export const CONTROL_KINDS = Object.freeze([
  "button",
  "toggle",
  "slider",
  "select",
  "tabs",
  "text",
  "nav",
  "scrubber",
  "camera",
  "table",
  "chart",
  "menu",
  "dialog",
]);

const PROTOCOL_KIND_MAP = Object.freeze({
  button: "button",
  toggle: "toggle",
  slider: "slider",
  select: "select",
  tabs: "tab_group",
  text: "text_input",
  nav: "page_nav",
  scrubber: "scrubber",
  camera: "camera_rig",
});

const KIND_ALIASES = Object.freeze({
  button: "button",
  toggle: "toggle",
  switch: "toggle",
  checkbox: "toggle",
  slider: "slider",
  dial: "slider",
  knob: "slider",
  range: "slider",
  select: "select",
  segmented: "select",
  tabs: "tabs",
  tab: "tabs",
  tab_group: "tabs",
  tablist: "tabs",
  text: "text",
  text_input: "text",
  textbox: "text",
  nav: "nav",
  page_nav: "nav",
  link: "nav",
  scrubber: "scrubber",
  timeline: "scrubber",
  camera: "camera",
  camera_rig: "camera",
  canvas: "camera",
});

const INTERACTIVE_ROLES = new Set([
  "button",
  "switch",
  "slider",
  "tab",
  "tablist",
  "menuitem",
  "checkbox",
  "radio",
  "textbox",
  "combobox",
  "spinbutton",
]);

const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
]);

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const BLOCKED_NAV_SCHEMES = new Set([
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "blob:",
]);

const RPC_ERRORS = Object.freeze({
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
});

function hasNul(s) {
  return typeof s === "string" && s.includes("\0");
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function finiteOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function truncate(s, maxLen) {
  const str = String(s ?? "").replace(/\s+/g, " ").trim();
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

export function normalizeControlId(raw) {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return s.slice(0, LIMITS.MAX_ID_LEN);
}

function isLoopbackHost(hostname) {
  const h = String(hostname ?? "").toLowerCase();
  return LOOPBACK_HOSTS.has(h);
}

export function validateWsUrl(wsUrl, opts = {}) {
  const loopbackOnly = Boolean(opts.loopbackOnly);
  if (typeof wsUrl !== "string" || !wsUrl.trim() || hasNul(wsUrl)) {
    return { ok: false, error_code: "unsafe_ws_url", reason: "Empty or invalid WebSocket URL" };
  }
  let parsed;
  try {
    parsed = new URL(wsUrl.trim());
  } catch {
    return { ok: false, error_code: "unsafe_ws_url", reason: "Malformed WebSocket URL" };
  }
  if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") {
    return { ok: false, error_code: "unsafe_ws_url", reason: "WebSocket scheme must be ws: or wss:" };
  }
  const loopback = isLoopbackHost(parsed.hostname);
  if (loopbackOnly && !loopback) {
    return {
      ok: false,
      error_code: "unsafe_ws_url",
      reason: "Auto-connect WebSocket must target loopback (127.0.0.1, localhost, or [::1])",
    };
  }
  if (parsed.protocol === "ws:" && !loopback) {
    return {
      ok: false,
      error_code: "unsafe_ws_url",
      reason: "Unencrypted ws:// is restricted to loopback hosts; use wss:// for remote hosts",
    };
  }
  return { ok: true, url: parsed.href, parsed };
}

export function validateNavigateUrl(target, baseHref = "http://localhost/") {
  if (typeof target !== "string" || !target.trim() || hasNul(target)) {
    return { ok: false, error_code: "invalid_page", reason: "Navigation target must be a non-empty string" };
  }
  const cleaned = target.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "");
  if (!cleaned) {
    return { ok: false, error_code: "invalid_page", reason: "Empty navigation target" };
  }
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:)/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (BLOCKED_NAV_SCHEMES.has(scheme) || (scheme !== "http:" && scheme !== "https:")) {
      return { ok: false, error_code: "unsafe_navigation", reason: `Blocked navigation scheme: ${scheme}` };
    }
  }
  if (cleaned.startsWith("//")) {
    return { ok: false, error_code: "unsafe_navigation", reason: "Protocol-relative external URLs are blocked" };
  }
  if (cleaned.startsWith("#")) {
    return { ok: true, kind: "hash", hash: cleaned, href: cleaned };
  }
  let base;
  try {
    base = new URL(baseHref || "http://localhost/");
  } catch {
    base = new URL("http://localhost/");
  }
  let resolved;
  try {
    resolved = new URL(cleaned, base);
  } catch {
    return { ok: false, error_code: "invalid_page", reason: "Malformed navigation URL" };
  }
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
    return { ok: false, error_code: "unsafe_navigation", reason: `Blocked protocol: ${resolved.protocol}` };
  }
  if (base.origin !== "null" && resolved.origin !== base.origin) {
    return { ok: false, error_code: "unsafe_navigation", reason: "Cross-origin navigation is blocked" };
  }
  return {
    ok: true,
    kind: resolved.pathname === base.pathname && resolved.search === base.search && resolved.hash ? "hash" : "path",
    hash: resolved.hash,
    href: resolved.href,
    pathname: resolved.pathname,
    search: resolved.search,
  };
}

function getAttr(el, name) {
  if (!el || typeof el.getAttribute !== "function") return null;
  const v = el.getAttribute(name);
  return v === undefined ? null : v;
}

function hasAttr(el, name) {
  if (!el) return false;
  if (typeof el.hasAttribute === "function") return el.hasAttribute(name);
  return getAttr(el, name) !== null;
}

function tagOf(el) {
  return String(el?.tagName || el?.nodeName || "").toLowerCase();
}

function childElements(node) {
  if (!node) return [];
  if (Array.isArray(node.children)) return node.children;
  if (node.children && typeof node.children[Symbol.iterator] === "function") {
    return Array.from(node.children);
  }
  if (node.childNodes && typeof node.childNodes[Symbol.iterator] === "function") {
    return Array.from(node.childNodes).filter((c) => c && (c.nodeType === 1 || typeof c.tagName === "string"));
  }
  return [];
}

function makeEvent(win, CtorName, type, init) {
  const Ctor = win?.[CtorName] || globalThis[CtorName] || win?.Event || globalThis.Event;
  if (typeof Ctor === "function") {
    try {
      return new Ctor(type, init);
    } catch {
      const Fallback = win?.Event || globalThis.Event;
      if (typeof Fallback === "function") {
        const ev = new Fallback(type, { bubbles: init?.bubbles ?? true, cancelable: init?.cancelable ?? true });
        if (init && typeof init === "object") {
          for (const [k, v] of Object.entries(init)) {
            if (!(k in ev)) {
              try { ev[k] = v; } catch {}
            }
          }
        }
        return ev;
      }
    }
  }
  return { type, ...(init || {}) };
}

function dispatchDomEvent(win, el, type, init = {}) {
  if (!el || typeof el.dispatchEvent !== "function") return false;
  const ev = makeEvent(win, "Event", type, { bubbles: true, composed: true, cancelable: true, ...init });
  try {
    return el.dispatchEvent(ev);
  } catch {
    return false;
  }
}

function isInteractiveCanvas(el) {
  if (tagOf(el) !== "canvas") return false;
  if (hasAttr(el, "data-agent-id") || hasAttr(el, "data-agent-kind")) return true;
  if (getAttr(el, "aria-hidden") === "true") return false;
  if (getAttr(el, "id") || getAttr(el, "aria-label") || getAttr(el, "role") || hasAttr(el, "tabindex")) {
    return true;
  }
  return false;
}

function classifyElement(el) {
  const explicitKind = getAttr(el, "data-agent-kind");
  if (explicitKind) {
    const mapped = KIND_ALIASES[explicitKind.trim().toLowerCase()];
    if (mapped) return mapped;
  }
  const tag = tagOf(el);
  const role = String(getAttr(el, "role") || "").trim().toLowerCase();

  if (tag.startsWith("bm-")) {
    if (tag.includes("signal-strip") || tag.includes("signal-window") || tag.includes("event-rail") || tag.includes("route-trace") || tag.includes("scrub")) {
      return "scrubber";
    }
    if (tag.includes("dial") || tag.includes("slider") || tag.includes("knob")) return "slider";
    if (tag.includes("toggle") || tag.includes("switch")) return "toggle";
    if (tag.includes("tab")) return "tabs";
    if (tag.includes("nav")) return "nav";
    if (tag.includes("select") || tag.includes("segment")) return "select";
    if (tag.includes("scan-view") || tag.includes("spectral-map") || tag.includes("light-field") || tag.includes("camera")) {
      return "camera";
    }
    if (role === "slider") return "slider";
    if (role === "switch" || role === "checkbox") return "toggle";
    if (role === "tablist" || role === "tab") return "tabs";
    if (role === "combobox") return "select";
    return "button";
  }

  if (role === "tablist") return "tabs";
  if (role === "tab") return "tabs";
  if (role === "slider" || role === "spinbutton") return "slider";
  if (role === "switch" || role === "checkbox" || role === "radio") return "toggle";
  if (role === "textbox") return "text";
  if (role === "combobox") return "select";
  if (role === "button" || role === "menuitem") {
    return hasAttr(el, "aria-pressed") ? "toggle" : "button";
  }

  if (tag === "button") {
    if (hasAttr(el, "aria-pressed")) return "toggle";
    if (hasAttr(el, "data-route") || hasAttr(el, "data-mode")) return "nav";
    return "button";
  }
  if (tag === "a" && hasAttr(el, "href")) return "nav";
  if (tag === "select") return "select";
  if (tag === "textarea") return "text";
  if (tag === "input") {
    const type = String(getAttr(el, "type") || el.type || "text").toLowerCase();
    if (type === "hidden") return null;
    if (type === "checkbox" || type === "radio") return "toggle";
    if (type === "range" || type === "number") return "slider";
    if (type === "button" || type === "submit" || type === "reset") return "button";
    if (TEXT_INPUT_TYPES.has(type)) return "text";
    return "text";
  }
  if (tag === "canvas" && isInteractiveCanvas(el)) return "camera";
  if (getAttr(el, "contenteditable") === "true") return "text";
  if (hasAttr(el, "data-agent-id")) return "button";
  return null;
}

function isDiscoverable(el) {
  if (!el || typeof el !== "object") return false;
  if (getAttr(el, "data-bm-agent-internal") === "true") return false;
  const tag = tagOf(el);
  if (!tag || tag === "script" || tag === "style" || tag === "meta" || tag === "link" || tag === "svg" || tag === "path") {
    return false;
  }
  if (tag.startsWith("bm-")) return true;
  if (hasAttr(el, "data-agent-id") || hasAttr(el, "data-agent-kind")) return true;
  const role = String(getAttr(el, "role") || "").trim().toLowerCase();
  if (INTERACTIVE_ROLES.has(role)) return true;
  if (tag === "button" || tag === "select" || tag === "textarea") return true;
  if (tag === "a" && hasAttr(el, "href")) return true;
  if (tag === "input") {
    const type = String(getAttr(el, "type") || el.type || "text").toLowerCase();
    return type !== "hidden";
  }
  if (tag === "canvas") return isInteractiveCanvas(el);
  if (getAttr(el, "contenteditable") === "true") return true;
  return false;
}

function readLabel(el, doc) {
  const explicit = getAttr(el, "data-agent-label") || getAttr(el, "aria-label") || getAttr(el, "title") || getAttr(el, "placeholder");
  if (explicit && explicit.trim()) return truncate(explicit, LIMITS.MAX_LABEL_LEN);
  const id = getAttr(el, "id");
  if (id && doc && typeof doc.querySelector === "function") {
    try {
      const safeId = id.replace(/["\\]/g, "\\$&");
      const lbl = doc.querySelector(`label[for="${safeId}"]`);
      if (lbl?.textContent?.trim()) return truncate(lbl.textContent, LIMITS.MAX_LABEL_LEN);
    } catch {}
  }
  const tag = tagOf(el);
  if (tag === "button" || tag === "a" || getAttr(el, "role") === "tab" || getAttr(el, "role") === "button" || getAttr(el, "role") === "menuitem") {
    const txt = el.textContent;
    if (txt && txt.trim()) return truncate(txt, LIMITS.MAX_LABEL_LEN);
  }
  return truncate(getAttr(el, "name") || id || tag, LIMITS.MAX_LABEL_LEN);
}

function readBounds(el) {
  if (typeof el?.getBoundingClientRect === "function") {
    try {
      const r = el.getBoundingClientRect();
      const x = Number.isFinite(r?.left) ? r.left : Number.isFinite(r?.x) ? r.x : 0;
      const y = Number.isFinite(r?.top) ? r.top : Number.isFinite(r?.y) ? r.y : 0;
      const w = Number.isFinite(r?.width) && r.width >= 0 ? r.width : 0;
      const h = Number.isFinite(r?.height) && r.height >= 0 ? r.height : 0;
      return {
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        w: Math.round(w * 100) / 100,
        h: Math.round(h * 100) / 100,
      };
    } catch {}
  }
  return { x: 0, y: 0, w: 0, h: 0 };
}

function readDisabled(el) {
  return Boolean(
    el?.disabled ||
      hasAttr(el, "disabled") ||
      getAttr(el, "aria-disabled") === "true"
  );
}

function readHidden(el, ancestorHidden, win) {
  if (ancestorHidden) return true;
  if (el?.hidden || hasAttr(el, "hidden") || getAttr(el, "aria-hidden") === "true") return true;
  if (el?.style?.display === "none" || el?.style?.visibility === "hidden") return true;
  if (win && typeof win.getComputedStyle === "function") {
    try {
      const cs = win.getComputedStyle(el);
      if (cs && (cs.display === "none" || cs.visibility === "hidden")) return true;
    } catch {}
  }
  return false;
}

function getTabItems(el) {
  const children = [];
  const collect = (node) => {
    for (const c of childElements(node)) {
      if (String(getAttr(c, "role") || "").toLowerCase() === "tab" || tagOf(c) === "button") {
        children.push(c);
      } else {
        collect(c);
      }
    }
  };
  collect(el);
  if (el.shadowRoot) collect(el.shadowRoot);
  return children.slice(0, LIMITS.MAX_OPTIONS);
}

function getSelectOptions(el) {
  const tag = tagOf(el);
  if (tag === "select") {
    const opts = el.options ? Array.from(el.options) : childElements(el).filter((c) => tagOf(c) === "option");
    return opts.slice(0, LIMITS.MAX_OPTIONS).map((o) => ({
      el: o,
      value: String(o.value ?? getAttr(o, "value") ?? o.textContent ?? ""),
      label: truncate(o.textContent || o.label || o.value || "", LIMITS.MAX_LABEL_LEN),
    }));
  }
  if (Array.isArray(el.options)) {
    return el.options.slice(0, LIMITS.MAX_OPTIONS).map((o) =>
      typeof o === "string"
        ? { el: null, value: o, label: truncate(o, LIMITS.MAX_LABEL_LEN) }
        : { el: null, value: String(o?.value ?? o?.label ?? ""), label: truncate(o?.label ?? o?.value ?? "", LIMITS.MAX_LABEL_LEN) }
    );
  }
  const buttons = childElements(el).filter((c) => tagOf(c) === "button" || getAttr(c, "role") === "option" || getAttr(c, "role") === "radio");
  return buttons.slice(0, LIMITS.MAX_OPTIONS).map((b, i) => ({
    el: b,
    value: String(getAttr(b, "data-value") ?? getAttr(b, "value") ?? i),
    label: truncate(b.textContent || getAttr(b, "aria-label") || String(i), LIMITS.MAX_LABEL_LEN),
  }));
}

function readControlState(el, kind) {
  const tag = tagOf(el);
  const role = String(getAttr(el, "role") || "").toLowerCase();
  let value = null;
  let min = null;
  let max = null;
  let step = null;
  let options = [];
  let activeTab = null;

  if (kind === "toggle") {
    if (tag === "input") {
      value = Boolean(el.checked);
    } else if (hasAttr(el, "aria-checked")) {
      value = getAttr(el, "aria-checked") === "true";
    } else if (hasAttr(el, "aria-pressed")) {
      value = getAttr(el, "aria-pressed") === "true";
    } else if (typeof el.checked === "boolean") {
      value = el.checked;
    } else if (typeof el.value === "boolean") {
      value = el.value;
    } else {
      value = Boolean(el.classList?.contains?.("active"));
    }
    min = 0;
    max = 1;
    step = 1;
  } else if (kind === "slider" || kind === "scrubber") {
    min = finiteOrNull(el.min ?? getAttr(el, "min") ?? getAttr(el, "aria-valuemin") ?? el.scale?.min);
    max = finiteOrNull(el.max ?? getAttr(el, "max") ?? getAttr(el, "aria-valuemax") ?? el.scale?.max);
    step = finiteOrNull(el.step ?? getAttr(el, "step") ?? el.scale?.step);
    if (tag === "bm-signal-window" && Number.isFinite(el.start) && Number.isFinite(el.end)) {
      value = { start: el.start, end: el.end };
    } else {
      const rawVal = el.value ?? getAttr(el, "value") ?? getAttr(el, "aria-valuenow");
      const n = finiteOrNull(rawVal);
      value = n !== null ? n : rawVal ?? null;
    }
  } else if (kind === "select") {
    const opts = getSelectOptions(el);
    options = opts.map((o) => o.label);
    if (tag === "select") {
      const idx = Number.isInteger(el.selectedIndex) && el.selectedIndex >= 0
        ? el.selectedIndex
        : Math.max(0, opts.findIndex((o) => o.value === String(el.value)));
      value = {
        index: idx,
        value: opts[idx]?.value ?? String(el.value ?? ""),
        label: opts[idx]?.label ?? "",
      };
    } else {
      const activeIdx = opts.findIndex(
        (o) =>
          o.el &&
          (getAttr(o.el, "aria-selected") === "true" ||
            getAttr(o.el, "aria-checked") === "true" ||
            getAttr(o.el, "aria-pressed") === "true" ||
            o.el.classList?.contains?.("active"))
      );
      const idx = activeIdx >= 0 ? activeIdx : Math.max(0, opts.findIndex((o) => o.value === String(el.value ?? "")));
      value = { index: idx, value: opts[idx]?.value ?? "", label: opts[idx]?.label ?? "" };
    }
    min = 0;
    max = Math.max(0, options.length - 1);
    step = 1;
  } else if (kind === "tabs") {
    if (role === "tab") {
      const selected =
        getAttr(el, "aria-selected") === "true" ||
        getAttr(el, "aria-current") === "true" ||
        Boolean(el.classList?.contains?.("active"));
      value = selected;
      activeTab = selected ? truncate(el.textContent || getAttr(el, "aria-label") || getAttr(el, "id") || "", LIMITS.MAX_LABEL_LEN) : null;
    } else {
      const items = getTabItems(el);
      options = items.map((t, i) => truncate(t.textContent || getAttr(t, "aria-label") || `tab_${i}`, LIMITS.MAX_LABEL_LEN));
      let idx = items.findIndex(
        (t) =>
          getAttr(t, "aria-selected") === "true" ||
          getAttr(t, "aria-current") === "true" ||
          Boolean(t.classList?.contains?.("active"))
      );
      if (idx < 0 && items.length > 0) idx = 0;
      activeTab = idx >= 0 ? options[idx] : null;
      value = idx >= 0 ? { index: idx, label: options[idx] } : null;
      min = 0;
      max = Math.max(0, options.length - 1);
      step = 1;
    }
  } else if (kind === "text") {
    value =
      getAttr(el, "contenteditable") === "true"
        ? String(el.textContent ?? "")
        : String(el.value ?? getAttr(el, "value") ?? "");
    min = 0;
    max = finiteOrNull(getAttr(el, "maxlength")) ?? LIMITS.MAX_TEXT_LEN;
    step = 1;
  } else if (kind === "nav") {
    if (tag === "a") {
      value = getAttr(el, "href") || "";
    } else if (hasAttr(el, "data-route")) {
      value = getAttr(el, "data-route");
    } else if (hasAttr(el, "data-mode")) {
      value = getAttr(el, "data-mode");
    } else {
      value = getAttr(el, "aria-current") || null;
    }
  } else if (kind === "camera") {
    if (el.camera && typeof el.camera === "object") {
      value = {
        yaw: finiteOrNull(el.camera.yaw) ?? 0,
        pitch: finiteOrNull(el.camera.pitch) ?? 0,
        zoom: finiteOrNull(el.camera.zoom) ?? 1,
      };
    } else {
      value = { width: el.width ?? 0, height: el.height ?? 0 };
    }
  }

  return { value, min, max, step, options, active_tab: activeTab };
}

function buildDeterministicId(el, label, idx, usedIds) {
  const candidates = [
    getAttr(el, "data-agent-id"),
    getAttr(el, "id"),
    getAttr(el, "name"),
    getAttr(el, "aria-label"),
  ];
  let base = "";
  for (const c of candidates) {
    if (c && c.trim()) {
      const norm = normalizeControlId(c);
      if (norm) {
        base = norm;
        break;
      }
    }
  }
  if (!base) {
    const tag = normalizeControlId(tagOf(el)) || "control";
    const lbl = normalizeControlId(label);
    base = lbl && lbl !== tag ? `${tag}_${lbl}_${idx}` : `${tag}_${idx}`;
    base = base.slice(0, LIMITS.MAX_ID_LEN);
  }
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let suffix = 2;
  while (true) {
    const suffixStr = `-${suffix}`;
    const candidate = `${base.slice(0, LIMITS.MAX_ID_LEN - suffixStr.length)}${suffixStr}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    suffix += 1;
  }
}

function deepQuerySelector(root, selector) {
  if (!root || typeof selector !== "string" || !selector.trim()) return null;
  if (typeof root.querySelector === "function") {
    try {
      const direct = root.querySelector(selector);
      if (direct) return direct;
    } catch {
      return null;
    }
  }
  const visited = new Set();
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || visited.has(cur)) continue;
    visited.add(cur);
    if (cur.shadowRoot && typeof cur.shadowRoot.querySelector === "function") {
      try {
        const hit = cur.shadowRoot.querySelector(selector);
        if (hit) return hit;
      } catch {}
      stack.push(cur.shadowRoot);
    }
    const kids = childElements(cur);
    for (let i = kids.length - 1; i >= 0; i -= 1) {
      stack.push(kids[i]);
    }
  }
  return null;
}

export function createAgentBridge(options = {}) {
  const win = options.window ?? (typeof window !== "undefined" ? window : null);
  const doc = options.document ?? win?.document ?? (typeof document !== "undefined" ? document : null);
  const WebSocketCtor = options.WebSocket ?? win?.WebSocket ?? globalThis.WebSocket;
  const maxLogEntries = clamp(
    Number.isFinite(options.maxLogEntries) ? Math.floor(options.maxLogEntries) : LIMITS.MAX_LOG_ENTRIES,
    0,
    LIMITS.MAX_LOG_ENTRIES
  );
  const onNavigate = typeof options.onNavigate === "function" ? options.onNavigate : null;

  let seq = 0;
  let focusedId = "";
  let lastKey = "";
  let keyPressCount = 0;
  let tvMode = Boolean(options.tvMode);
  let timeScale = 1.0;
  let baselineSnapshot = null;
  const auditLog = [];

  // Clock scaling state (cleanly restorable)
  let clockHooked = false;
  let origRaf = null;
  let origPerfNow = null;
  let realAnchor = 0;
  let virtualAnchor = 0;

  // TV-mode highlight overlay state
  let highlightEl = null;
  let highlightTimer = null;

  // Transport state
  let postMessageListener = null;
  let ws = null;
  let wsUrlCurrent = null;
  let domObserver = null;
  let stateDebounceTimer = null;
  let stateListenersAttached = false;
  let stateEventHandler = null;

  function nowMs() {
    if (origPerfNow) {
      try { return origPerfNow.call(win?.performance || globalThis.performance); } catch {}
    }
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  }

  function recordAudit(action, target, accepted, errorCode = "") {
    seq += 1;
    const entry = {
      seq,
      timestamp: Date.now(),
      action: String(action || ""),
      target: String(target ?? ""),
      accepted: Boolean(accepted),
      error_code: String(errorCode || ""),
    };
    if (maxLogEntries > 0) {
      if (auditLog.length >= maxLogEntries) {
        auditLog.splice(0, auditLog.length - maxLogEntries + 1);
      }
      auditLog.push(entry);
    }
    return entry;
  }

  function currentPageMeta() {
    const loc = win?.location;
    const pathname = String(loc?.pathname ?? "/");
    const search = String(loc?.search ?? "");
    const hash = String(loc?.hash ?? "");
    const route = `${pathname}${search}${hash}`;
    const title = String(doc?.title ?? "");
    const studioAttr = getAttr(doc?.documentElement, "data-studio") || "";
    const activePage = hash ? hash.slice(1) : studioAttr || pathname.replace(/^\/+|\/+$/g, "") || "root";
    const viewport = {
      width: Number(win?.innerWidth ?? doc?.documentElement?.clientWidth ?? 0),
      height: Number(win?.innerHeight ?? doc?.documentElement?.clientHeight ?? 0),
      scrollX: Number(win?.scrollX ?? win?.pageXOffset ?? 0),
      scrollY: Number(win?.scrollY ?? win?.pageYOffset ?? 0),
      dpr: Number(win?.devicePixelRatio ?? 1),
    };
    return { route, pathname, search, hash, title, active_page: activePage, viewport };
  }

  // A canvas page made in Blood tells its own controls and does its own acts
  // (docs/shared/blood_agent.js). Nothing on it is guessed from the HTML.
  function pageAgent() {
    if (typeof doc?.querySelectorAll !== "function") return null;
    for (const el of doc.querySelectorAll("canvas") ?? []) if (el.bloodAgent) return el;
    return null;
  }

  function toldControls(canvas) {
    const r = readBounds(canvas);
    const kx = r.w / (canvas.width || 1), ky = r.h / (canvas.height || 1);
    return (canvas.bloodAgent.now?.controls() ?? []).map((c) => ({
      min: null, max: null, step: null, options: null, active_tab: null,
      ...c,
      kind: KIND_ALIASES[c.kind] || c.kind,
      protocol_kind: c.kind,
      tag: "canvas",
      role: "",
      disabled: !c.enabled,
      focused: focusedId === c.id,
      shadow: false,
      bounds: c.bounds
        ? { x: r.x + c.bounds.x * kx, y: r.y + c.bounds.y * ky, w: c.bounds.w * kx, h: c.bounds.h * ky }
        : { x: 0, y: 0, w: 0, h: 0 },
    }));
  }

  // The act as a line for Blood, or null if there is none for it. A bare key, a drag or a
  // place on the canvas would go round the question whether an act can be undone.
  function actLine(action, raw, c) {
    const quote = (v) => `"${String(v).replace(/[\\"]/g, "\\$&")}"`;
    const on = raw.value ?? raw.on;
    if (action === "click") return `click ${c.id}`;
    if (action === "toggle") return typeof on === "boolean" ? `toggle ${c.id} ${on ? "on" : "off"}` : `click ${c.id}`;
    if (action === "set_value") return `slider ${c.id} ${raw.value ?? raw.time_s}`;
    if (action === "step") return `slider ${c.id} ${Number(c.value) + Number(raw.delta ?? raw.steps ?? 1) * (c.step || 1)}`;
    if (action === "select_option" || action === "select_tab") {
      const name = raw.label ?? raw.value ?? raw.tab;
      return raw.index !== undefined ? `select ${c.id} ${raw.index}` : name === undefined ? null : `choose ${c.id} ${quote(name)}`;
    }
    if (action === "type_text") return `text ${c.id} ${raw.text ?? raw.value ?? ""}`;
    return null;
  }

  function walkControls(root = doc) {
    const results = [];
    const byId = new Map();
    const byElement = new WeakMap();
    if (!root) return { results, byId, byElement };

    const visited = new Set();
    const usedIds = new Set();
    const told = pageAgent();
    let indexCounter = 0;

    function visit(node, inShadow, ancestorHidden) {
      if (!node || visited.has(node) || results.length >= LIMITS.MAX_CONTROLS) return;
      visited.add(node);

      const isElement = node.nodeType === 1 || (typeof node.tagName === "string" && node !== doc);
      let nodeHidden = ancestorHidden;
      if (isElement) {
        if (getAttr(node, "data-bm-agent-internal") === "true") return;
        nodeHidden = readHidden(node, ancestorHidden, win);
        if (node.bloodAgent) {
          for (const descriptor of toldControls(node)) {
            if (results.length >= LIMITS.MAX_CONTROLS) break;
            usedIds.add(descriptor.id);
            results.push(descriptor);
            byId.set(descriptor.id, { el: node, descriptor, told: true });
          }
          return;
        }
        // The buttons for screen readers stand for the same controls, and press as a person.
        if (told && hasAttr(node, "data-key")) return;
        if (isDiscoverable(node)) {
          const kind = classifyElement(node);
          if (kind) {
            const label = readLabel(node, doc);
            const id = buildDeterministicId(node, label, indexCounter, usedIds);
            indexCounter += 1;
            const disabled = readDisabled(node);
            const state = readControlState(node, kind);
            const isFocused = Boolean(doc?.activeElement && doc.activeElement === node) || focusedId === id;
            const descriptor = {
              id,
              kind,
              protocol_kind: PROTOCOL_KIND_MAP[kind] || kind,
              tag: tagOf(node),
              role: String(getAttr(node, "role") || ""),
              label,
              enabled: !disabled,
              disabled,
              hidden: nodeHidden,
              focused: isFocused,
              shadow: inShadow,
              bounds: readBounds(node),
              value: state.value,
              min: state.min,
              max: state.max,
              step: state.step,
              options: state.options,
              active_tab: state.active_tab,
            };
            results.push(descriptor);
            byId.set(id, { el: node, descriptor });
            byElement.set(node, descriptor);
          }
        }
      }

      if (node.shadowRoot) {
        visit(node.shadowRoot, true, nodeHidden);
      }
      for (const child of childElements(node)) {
        visit(child, inShadow, nodeHidden);
        if (results.length >= LIMITS.MAX_CONTROLS) break;
      }
    }

    const startNode = root === doc ? doc.body || doc.documentElement || doc : root;
    visit(startNode, false, false);
    return { results, byId, byElement };
  }

  function discoverControls(root = doc, filter = null) {
    const { results } = walkControls(root);
    if (!filter || typeof filter !== "object") return results;
    return results.filter((c) => {
      if (filter.kind) {
        const want = KIND_ALIASES[String(filter.kind).toLowerCase()] || String(filter.kind).toLowerCase();
        if (c.kind !== want) return false;
      }
      if (filter.includeHidden === false && c.hidden) return false;
      return true;
    });
  }

  function snapshot(opts = {}) {
    const root = opts?.root ?? doc;
    const controls = discoverControls(root, opts);
    const page = currentPageMeta();
    const activeEl = doc?.activeElement;
    if (activeEl && activeEl !== doc?.body && activeEl !== doc?.documentElement) {
      const walked = walkControls(root);
      const found = walked.byElement.get(activeEl);
      if (found) focusedId = found.id;
    }
    return {
      protocol: PROTOCOL_VERSION,
      seq,
      timestamp: Date.now(),
      page,
      active_page: page.active_page,
      focused_id: focusedId,
      last_key: lastKey,
      key_press_count: keyPressCount,
      tv_mode: tvMode,
      time_scale: timeScale,
      control_count: controls.length,
      controls,
    };
  }

  function resolveTarget(target, root = doc) {
    if (target === null || target === undefined || target === "") return null;
    const walked = walkControls(root);
    const key = String(target);
    if (walked.byId.has(key)) return walked.byId.get(key);
    const norm = normalizeControlId(key);
    if (walked.byId.has(norm)) return walked.byId.get(norm);
    const lower = key.trim().toLowerCase();
    for (const entry of walked.byId.values()) {
      if (entry.descriptor.label.toLowerCase() === lower) return entry;
    }
    if (key.startsWith("#") || key.startsWith(".") || key.startsWith("[")) {
      const hit = deepQuerySelector(root, key);
      if (hit) {
        const desc = walked.byElement.get(hit);
        if (desc) return { el: hit, descriptor: desc };
      }
    }
    return null;
  }

  function clearHighlight() {
    if (highlightTimer) {
      clearTimeout(highlightTimer);
      highlightTimer = null;
    }
    if (highlightEl && highlightEl.parentNode) {
      try { highlightEl.parentNode.removeChild(highlightEl); } catch {}
    }
    highlightEl = null;
  }

  function showHighlight(el, labelText, durationMs = 1400) {
    if (!doc || !doc.body || typeof doc.createElement !== "function") return false;
    clearHighlight();
    if (!el) return false;
    const b = readBounds(el);
    const ring = doc.createElement("div");
    ring.setAttribute?.("data-bm-agent-internal", "true");
    ring.setAttribute?.("aria-hidden", "true");
    if (ring.style) {
      ring.style.position = "fixed";
      ring.style.left = `${Math.max(0, b.x - 3)}px`;
      ring.style.top = `${Math.max(0, b.y - 3)}px`;
      ring.style.width = `${Math.max(12, b.w + 6)}px`;
      ring.style.height = `${Math.max(12, b.h + 6)}px`;
      ring.style.border = "2px solid var(--bm-signal, #ff713d)";
      ring.style.boxShadow = "0 0 0 1px rgba(5,6,7,0.85)";
      ring.style.pointerEvents = "none";
      ring.style.zIndex = "2147483646";
      ring.style.boxSizing = "border-box";
    }
    if (labelText) {
      const badge = doc.createElement("div");
      badge.setAttribute?.("data-bm-agent-internal", "true");
      badge.textContent = truncate(labelText, 80);
      if (badge.style) {
        badge.style.position = "absolute";
        badge.style.left = "-2px";
        badge.style.top = "-20px";
        badge.style.padding = "1px 6px";
        badge.style.background = "var(--bm-signal, #ff713d)";
        badge.style.color = "#050607";
        badge.style.font = '600 10px/16px "JetBrains Mono", monospace';
        badge.style.whiteSpace = "nowrap";
      }
      ring.appendChild?.(badge);
    }
    doc.body.appendChild?.(ring);
    highlightEl = ring;
    const dur = clamp(Number.isFinite(durationMs) ? durationMs : 1400, 0, 30000);
    if (dur > 0) {
      highlightTimer = setTimeout(() => {
        clearHighlight();
      }, dur);
      if (typeof highlightTimer?.unref === "function") highlightTimer.unref();
    }
    return true;
  }

  function setTvMode(enabled) {
    tvMode = Boolean(enabled);
    if (!tvMode) clearHighlight();
    return tvMode;
  }

  function setTimeScale(scale) {
    if (!Number.isFinite(scale) || scale <= 0 || scale > 16) {
      return { ok: false, error_code: "out_of_range", time_scale: timeScale };
    }
    if (scale === 1) {
      restoreClock();
      return { ok: true, time_scale: 1.0 };
    }
    const perf = win?.performance || globalThis.performance;
    const currentReal = origPerfNow
      ? origPerfNow.call(perf)
      : perf && typeof perf.now === "function"
        ? perf.now()
        : Date.now();
    if (!clockHooked) {
      realAnchor = currentReal;
      virtualAnchor = currentReal;
      if (win && typeof win.requestAnimationFrame === "function") {
        origRaf = win.requestAnimationFrame;
        win.requestAnimationFrame = (cb) =>
          origRaf.call(win, (realTs) => {
            const vTs = virtualAnchor + (realTs - realAnchor) * timeScale;
            cb(vTs);
          });
      }
      if (perf && typeof perf.now === "function") {
        origPerfNow = perf.now;
        perf.now = () => {
          const r = origPerfNow.call(perf);
          return virtualAnchor + (r - realAnchor) * timeScale;
        };
      }
      clockHooked = true;
    } else {
      virtualAnchor = virtualAnchor + (currentReal - realAnchor) * timeScale;
      realAnchor = currentReal;
    }
    timeScale = scale;
    return { ok: true, time_scale: timeScale };
  }

  function restoreClock() {
    if (clockHooked) {
      if (win && origRaf) {
        win.requestAnimationFrame = origRaf;
      }
      const perf = win?.performance || globalThis.performance;
      if (perf && origPerfNow) {
        perf.now = origPerfNow;
      }
      origRaf = null;
      origPerfNow = null;
      clockHooked = false;
    }
    timeScale = 1.0;
    return timeScale;
  }

  function finishOutcome(actionName, targetId, accepted, errorCode, value, extra = null) {
    const entry = recordAudit(actionName, targetId, accepted, errorCode);
    const page = currentPageMeta();
    const out = {
      seq: entry.seq,
      action: actionName,
      target: String(targetId ?? ""),
      accepted,
      error_code: errorCode || "",
      value: value === undefined ? null : value,
      active_page: page.active_page,
      focused_id: focusedId,
    };
    if (extra && typeof extra === "object") Object.assign(out, extra);
    return out;
  }

  function applySliderValue(el, descriptor, rawValue) {
    if (!Number.isFinite(rawValue)) {
      return { ok: false, error_code: "non_finite_number" };
    }
    let lo = descriptor.min;
    let hi = descriptor.max;
    if (lo !== null && hi !== null && lo > hi) {
      return { ok: false, error_code: "invalid_range" };
    }
    let next = rawValue;
    if (lo !== null && next < lo) next = lo;
    if (hi !== null && next > hi) next = hi;
    const clamped = next !== rawValue;

    const tag = tagOf(el);
    if (tag === "input") {
      el.value = String(next);
    } else {
      el.value = next;
      if (typeof el.setAttribute === "function") {
        el.setAttribute("aria-valuenow", String(next));
      }
      if (typeof el.invalidate === "function") {
        try { el.invalidate(); } catch {}
      }
    }
    dispatchDomEvent(win, el, "input");
    dispatchDomEvent(win, el, "change");
    return { ok: true, value: next, clamped };
  }

  function dispatch(rawAction) {
    if (!rawAction || typeof rawAction !== "object") {
      return finishOutcome("unknown", "", false, "invalid_command", null);
    }
    const rawName = String(rawAction.action ?? rawAction.type ?? rawAction.cmd ?? "").trim().toLowerCase();
    const targetRef = rawAction.target ?? rawAction.id ?? "";

    // Action aliases aligned with bm_agent_control
    const actionMap = {
      click: "click",
      toggle: "toggle",
      set_toggle: "toggle",
      set_value: "set_value",
      slider: "set_value",
      set_slider: "set_value",
      scrub: "set_value",
      scrub_time: "set_value",
      step: "step",
      select_option: "select_option",
      select: "select_option",
      select_tab: "select_tab",
      type_text: "type_text",
      type: "type_text",
      text: "type_text",
      set_text: "type_text",
      navigate: "navigate",
      nav: "navigate",
      scroll: "scroll",
      pointer_drag: "pointer_drag",
      drag: "pointer_drag",
      camera: "pointer_drag",
      orbit_camera: "pointer_drag",
      key: "key",
      key_press: "key",
      focus: "focus",
      highlight: "highlight",
    };
    const action = actionMap[rawName];
    if (!action) {
      return finishOutcome(rawName || "unknown", targetRef, false, "invalid_command", null);
    }

    if (action === "navigate") {
      const dest = rawAction.url ?? rawAction.href ?? rawAction.page ?? rawAction.hash ?? rawAction.target ?? "";
      if (typeof dest !== "string" || !dest.trim() || hasNul(dest)) {
        return finishOutcome("navigate", String(dest), false, "invalid_page", null);
      }
      // Check if dest matches a registered nav button/route in the page before URL parsing
      const navMatch = resolveTarget(dest);
      if (navMatch && (navMatch.descriptor.kind === "nav" || navMatch.descriptor.kind === "tabs") && !dest.includes(":") && !dest.startsWith("/") && !dest.startsWith("#")) {
        if (navMatch.descriptor.disabled) {
          return finishOutcome("navigate", navMatch.descriptor.id, false, "control_disabled", null);
        }
        if (tvMode) showHighlight(navMatch.el, `navigate ${navMatch.descriptor.id}`);
        if (typeof navMatch.el.click === "function") navMatch.el.click();
        else dispatchDomEvent(win, navMatch.el, "click");
        focusedId = navMatch.descriptor.id;
        return finishOutcome("navigate", navMatch.descriptor.id, true, "", dest);
      }

      const check = validateNavigateUrl(dest, win?.location?.href || "http://localhost/");
      if (!check.ok) {
        return finishOutcome("navigate", dest, false, check.error_code, null, { reason: check.reason });
      }
      if (onNavigate) {
        onNavigate(check);
      } else if (check.kind === "hash" && win?.location) {
        win.location.hash = check.hash;
        dispatchDomEvent(win, win, "hashchange");
      } else if (win?.history && typeof win.history.pushState === "function" && !rawAction.reload) {
        try {
          win.history.pushState({}, "", check.pathname + check.search + check.hash);
          dispatchDomEvent(win, win, "popstate");
        } catch {
          if (win?.location && typeof win.location.assign === "function") {
            win.location.assign(check.href);
          }
        }
      } else if (win?.location && typeof win.location.assign === "function") {
        win.location.assign(check.href);
      }
      return finishOutcome("navigate", dest, true, "", check.href);
    }

    if (action === "key") {
      const key = rawAction.key;
      if (typeof key !== "string" || key.length === 0 || key.length > LIMITS.MAX_KEY_LEN || hasNul(key)) {
        return finishOutcome("key", String(key ?? ""), false, "invalid_key", null);
      }
      for (let i = 0; i < key.length; i += 1) {
        const code = key.charCodeAt(i);
        if (code < 32 || code > 126) {
          return finishOutcome("key", key, false, "invalid_key", null);
        }
      }
      // On a page that does its own acts, a key would press as a person.
      if (pageAgent()) return finishOutcome("key", String(targetRef || key), false, "unsupported", null);
      let targetEl = doc?.activeElement || doc || win;
      if (targetRef) {
        const resolved = resolveTarget(targetRef);
        if (!resolved) return finishOutcome("key", targetRef, false, "control_not_found", null);
        if (resolved.descriptor.disabled) return finishOutcome("key", resolved.descriptor.id, false, "control_disabled", null);
        targetEl = resolved.el;
        if (tvMode) showHighlight(targetEl, `key ${key}`);
      }
      const keyInit = {
        key,
        code: rawAction.code || key,
        shiftKey: Boolean(rawAction.shiftKey),
        ctrlKey: Boolean(rawAction.ctrlKey),
        altKey: Boolean(rawAction.altKey),
        metaKey: Boolean(rawAction.metaKey),
        bubbles: true,
        cancelable: true,
        composed: true,
      };
      if (targetEl && typeof targetEl.dispatchEvent === "function") {
        targetEl.dispatchEvent(makeEvent(win, "KeyboardEvent", "keydown", keyInit));
        targetEl.dispatchEvent(makeEvent(win, "KeyboardEvent", "keyup", keyInit));
      }
      lastKey = key;
      keyPressCount += 1;
      return finishOutcome("key", targetRef || key, true, "", key);
    }

    if (action === "scroll") {
      const x = rawAction.x !== undefined ? Number(rawAction.x) : null;
      const y = rawAction.y !== undefined ? Number(rawAction.y) : null;
      const dx = rawAction.dx !== undefined ? Number(rawAction.dx) : null;
      const dy = rawAction.dy !== undefined ? Number(rawAction.dy) : null;
      for (const n of [x, y, dx, dy]) {
        if (n !== null && !Number.isFinite(n)) {
          return finishOutcome("scroll", targetRef, false, "non_finite_number", null);
        }
      }
      const behavior = rawAction.behavior === "smooth" ? "smooth" : "auto";
      let scrollTarget = win;
      let resolvedId = "window";
      if (targetRef) {
        const resolved = resolveTarget(targetRef);
        if (!resolved) return finishOutcome("scroll", targetRef, false, "control_not_found", null);
        scrollTarget = resolved.el;
        resolvedId = resolved.descriptor.id;
        if (tvMode) showHighlight(resolved.el, `scroll ${resolvedId}`);
      }
      if (dx !== null || dy !== null) {
        if (typeof scrollTarget?.scrollBy === "function") {
          scrollTarget.scrollBy({ left: dx ?? 0, top: dy ?? 0, behavior });
        } else if (scrollTarget) {
          if (dx !== null && "scrollLeft" in scrollTarget) scrollTarget.scrollLeft += dx;
          if (dy !== null && "scrollTop" in scrollTarget) scrollTarget.scrollTop += dy;
        }
      } else if (x !== null || y !== null) {
        if (typeof scrollTarget?.scrollTo === "function") {
          scrollTarget.scrollTo({ left: x ?? 0, top: y ?? 0, behavior });
        } else if (scrollTarget) {
          if (x !== null && "scrollLeft" in scrollTarget) scrollTarget.scrollLeft = x;
          if (y !== null && "scrollTop" in scrollTarget) scrollTarget.scrollTop = y;
        }
      } else if (typeof scrollTarget?.scrollIntoView === "function") {
        scrollTarget.scrollIntoView({ behavior, block: "nearest" });
      }
      return finishOutcome("scroll", resolvedId, true, "", { x, y, dx, dy });
    }

    if (action === "highlight") {
      if (rawAction.clear || !targetRef) {
        clearHighlight();
        return finishOutcome("highlight", "", true, "", false);
      }
      const resolved = resolveTarget(targetRef);
      if (!resolved) return finishOutcome("highlight", targetRef, false, "control_not_found", null);
      const shown = showHighlight(
        resolved.el,
        rawAction.label || `${resolved.descriptor.id} (${resolved.descriptor.kind})`,
        rawAction.durationMs
      );
      return finishOutcome("highlight", resolved.descriptor.id, true, "", shown);
    }

    // All remaining actions require a resolved target control
    const resolved = resolveTarget(targetRef);
    if (!resolved) {
      return finishOutcome(action, targetRef, false, "control_not_found", null);
    }
    const { el, descriptor } = resolved;
    if (resolved.told) {
      const line = actLine(action, rawAction, descriptor);
      if (line === null) return finishOutcome(action, descriptor.id, false, "unsupported", null);
      const said = el.bloodAgent.now.act(line);
      if (said.accepted) focusedId = descriptor.id;
      return finishOutcome(action, descriptor.id, said.accepted, said.error_code, null, { page: said });
    }
    if (descriptor.disabled) {
      return finishOutcome(action, descriptor.id, false, "control_disabled", null);
    }

    if (action === "focus") {
      if (tvMode) showHighlight(el, `focus ${descriptor.id}`);
      if (typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch { el.focus(); }
      }
      dispatchDomEvent(win, el, "focus", { bubbles: false });
      focusedId = descriptor.id;
      return finishOutcome("focus", descriptor.id, true, "", readControlState(el, descriptor.kind).value);
    }

    if (action === "click") {
      if (tvMode) showHighlight(el, `click ${descriptor.id}`);
      if (typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch {}
      }
      focusedId = descriptor.id;
      if (typeof el.click === "function") {
        el.click();
      } else {
        dispatchDomEvent(win, el, "click");
      }
      const nextVal = readControlState(el, descriptor.kind).value;
      return finishOutcome("click", descriptor.id, true, "", nextVal);
    }

    if (action === "toggle") {
      const current = Boolean(readControlState(el, "toggle").value);
      const next =
        typeof rawAction.value === "boolean"
          ? rawAction.value
          : typeof rawAction.on === "boolean"
            ? rawAction.on
            : !current;
      if (tvMode) showHighlight(el, `toggle ${descriptor.id}=${next ? "on" : "off"}`);
      const tag = tagOf(el);
      if (tag === "input") {
        el.checked = next;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      } else if (hasAttr(el, "aria-checked") || getAttr(el, "role") === "switch" || getAttr(el, "role") === "checkbox") {
        el.setAttribute?.("aria-checked", String(next));
        if ("checked" in el) el.checked = next;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      } else if (hasAttr(el, "aria-pressed")) {
        el.setAttribute?.("aria-pressed", String(next));
        el.classList?.toggle?.("active", next);
        dispatchDomEvent(win, el, "click");
        dispatchDomEvent(win, el, "change");
      } else if (typeof el.checked === "boolean") {
        el.checked = next;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      } else {
        el.value = next;
        el.classList?.toggle?.("active", next);
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      }
      focusedId = descriptor.id;
      return finishOutcome("toggle", descriptor.id, true, "", next);
    }

    if (action === "set_value") {
      if (tagOf(el) === "bm-signal-window" && typeof el.setRange === "function" && rawAction.start !== undefined && rawAction.end !== undefined) {
        const s = Number(rawAction.start);
        const e = Number(rawAction.end);
        if (!Number.isFinite(s) || !Number.isFinite(e)) {
          return finishOutcome("set_value", descriptor.id, false, "non_finite_number", null);
        }
        const lo = descriptor.min ?? s;
        const hi = descriptor.max ?? e;
        const cs = clamp(Math.min(s, e), lo, hi);
        const ce = clamp(Math.max(s, e), lo, hi);
        el.setRange(cs, ce);
        el.dispatchEvent?.(makeEvent(win, "CustomEvent", "rangeinput", { bubbles: true, composed: true, detail: { start: cs, end: ce, side: "end" } }));
        focusedId = descriptor.id;
        return finishOutcome("set_value", descriptor.id, true, "", { start: cs, end: ce });
      }
      const rawVal = Number(rawAction.value ?? rawAction.time_s);
      const res = applySliderValue(el, descriptor, rawVal);
      if (!res.ok) {
        return finishOutcome("set_value", descriptor.id, false, res.error_code, null);
      }
      if (tvMode) showHighlight(el, `${descriptor.id}=${res.value}`);
      focusedId = descriptor.id;
      return finishOutcome("set_value", descriptor.id, true, "", res.value, { clamped: res.clamped });
    }

    if (action === "step") {
      const delta = Number(rawAction.delta ?? rawAction.steps ?? 1);
      if (!Number.isFinite(delta)) {
        return finishOutcome("step", descriptor.id, false, "non_finite_number", null);
      }
      const stepSize = descriptor.step !== null && descriptor.step > 0 ? descriptor.step : 1;
      const curVal = Number(readControlState(el, descriptor.kind).value ?? descriptor.min ?? 0);
      if (!Number.isFinite(curVal)) {
        return finishOutcome("step", descriptor.id, false, "kind_mismatch", null);
      }
      const res = applySliderValue(el, descriptor, curVal + delta * stepSize);
      if (!res.ok) {
        return finishOutcome("step", descriptor.id, false, res.error_code, null);
      }
      if (tvMode) showHighlight(el, `step ${descriptor.id}=${res.value}`);
      focusedId = descriptor.id;
      return finishOutcome("step", descriptor.id, true, "", res.value, { clamped: res.clamped });
    }

    if (action === "select_option") {
      const opts = getSelectOptions(el);
      if (opts.length === 0) {
        return finishOutcome("select_option", descriptor.id, false, "kind_mismatch", null);
      }
      let idx = -1;
      if (rawAction.index !== undefined && rawAction.index !== null) {
        const n = Number(rawAction.index);
        if (!Number.isInteger(n) || n < 0 || n >= opts.length) {
          return finishOutcome("select_option", descriptor.id, false, "invalid_option_index", null);
        }
        idx = n;
      } else if (rawAction.value !== undefined) {
        const want = String(rawAction.value);
        idx = opts.findIndex((o) => o.value === want || o.label === want);
      } else if (rawAction.label !== undefined) {
        const want = String(rawAction.label).trim().toLowerCase();
        idx = opts.findIndex((o) => o.label.toLowerCase() === want);
      }
      if (idx < 0 || idx >= opts.length) {
        return finishOutcome("select_option", descriptor.id, false, "invalid_option_index", null);
      }
      const chosen = opts[idx];
      if (tvMode) showHighlight(el, `select ${descriptor.id} -> ${chosen.label}`);
      if (tagOf(el) === "select") {
        el.selectedIndex = idx;
        el.value = chosen.value;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      } else if (chosen.el) {
        for (let i = 0; i < opts.length; i += 1) {
          const optEl = opts[i].el;
          if (!optEl) continue;
          const active = i === idx;
          if (hasAttr(optEl, "aria-selected")) optEl.setAttribute("aria-selected", String(active));
          if (hasAttr(optEl, "aria-checked")) optEl.setAttribute("aria-checked", String(active));
          if (hasAttr(optEl, "aria-pressed")) optEl.setAttribute("aria-pressed", String(active));
          optEl.classList?.toggle?.("active", active);
        }
        if (typeof chosen.el.click === "function") chosen.el.click();
        else dispatchDomEvent(win, chosen.el, "click");
        dispatchDomEvent(win, el, "change");
      } else {
        el.value = chosen.value;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
      }
      focusedId = descriptor.id;
      return finishOutcome("select_option", descriptor.id, true, "", {
        index: idx,
        value: chosen.value,
        label: chosen.label,
      });
    }

    if (action === "select_tab") {
      const role = String(getAttr(el, "role") || "").toLowerCase();
      if (role === "tab") {
        const parent = el.parentNode;
        const siblings = parent ? getTabItems(parent) : [el];
        for (const t of siblings) {
          const active = t === el;
          t.setAttribute?.("aria-selected", String(active));
          t.classList?.toggle?.("active", active);
        }
        if (tvMode) showHighlight(el, `tab ${descriptor.label}`);
        if (typeof el.click === "function") el.click();
        else dispatchDomEvent(win, el, "click");
        focusedId = descriptor.id;
        const idx = Math.max(0, siblings.indexOf(el));
        return finishOutcome("select_tab", descriptor.id, true, "", { index: idx, label: descriptor.label });
      }
      const tabs = getTabItems(el);
      if (tabs.length === 0) {
        return finishOutcome("select_tab", descriptor.id, false, "kind_mismatch", null);
      }
      let idx = -1;
      if (rawAction.index !== undefined && rawAction.index !== null) {
        const n = Number(rawAction.index);
        if (!Number.isInteger(n) || n < 0 || n >= tabs.length) {
          return finishOutcome("select_tab", descriptor.id, false, "invalid_option_index", null);
        }
        idx = n;
      } else {
        const want = String(rawAction.tab ?? rawAction.label ?? rawAction.value ?? "").trim().toLowerCase();
        idx = tabs.findIndex(
          (t) =>
            truncate(t.textContent || "", LIMITS.MAX_LABEL_LEN).toLowerCase() === want ||
            String(getAttr(t, "id") || "").toLowerCase() === want ||
            String(getAttr(t, "aria-label") || "").toLowerCase() === want
        );
      }
      if (idx < 0 || idx >= tabs.length) {
        return finishOutcome("select_tab", descriptor.id, false, "invalid_option_index", null);
      }
      const targetTab = tabs[idx];
      if (readDisabled(targetTab)) {
        return finishOutcome("select_tab", descriptor.id, false, "control_disabled", null);
      }
      for (let i = 0; i < tabs.length; i += 1) {
        const active = i === idx;
        tabs[i].setAttribute?.("aria-selected", String(active));
        tabs[i].classList?.toggle?.("active", active);
      }
      const tabLabel = truncate(targetTab.textContent || getAttr(targetTab, "aria-label") || `tab_${idx}`, LIMITS.MAX_LABEL_LEN);
      if (tvMode) showHighlight(targetTab, `tab ${tabLabel}`);
      if (typeof targetTab.click === "function") targetTab.click();
      else dispatchDomEvent(win, targetTab, "click");
      dispatchDomEvent(win, el, "change");
      focusedId = descriptor.id;
      return finishOutcome("select_tab", descriptor.id, true, "", { index: idx, label: tabLabel });
    }

    if (action === "type_text") {
      const text = rawAction.text ?? rawAction.value;
      if (typeof text !== "string" || hasNul(text)) {
        return finishOutcome("type_text", descriptor.id, false, "invalid_text", null);
      }
      if (text.length > LIMITS.MAX_TEXT_LEN) {
        return finishOutcome("type_text", descriptor.id, false, "text_too_long", null);
      }
      const clear = rawAction.append ? false : rawAction.clear !== false;
      const isEditable = getAttr(el, "contenteditable") === "true";
      const prev = isEditable ? String(el.textContent ?? "") : String(el.value ?? "");
      const next = clear ? text : prev + text;
      if (next.length > LIMITS.MAX_TEXT_LEN) {
        return finishOutcome("type_text", descriptor.id, false, "text_too_long", null);
      }
      if (tvMode) showHighlight(el, `type ${descriptor.id}`);
      if (typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch {}
      }
      if (isEditable) el.textContent = next;
      else el.value = next;
      dispatchDomEvent(win, el, "input");
      dispatchDomEvent(win, el, "change");
      focusedId = descriptor.id;
      return finishOutcome("type_text", descriptor.id, true, "", next);
    }

    if (action === "pointer_drag") {
      // Optional Blood camera-rig parameter support
      if (rawAction.yaw !== undefined && rawAction.pitch !== undefined && rawAction.zoom !== undefined) {
        const yaw = Number(rawAction.yaw);
        const pitch = Number(rawAction.pitch);
        const zoom = Number(rawAction.zoom);
        if (!Number.isFinite(yaw) || !Number.isFinite(pitch) || !Number.isFinite(zoom)) {
          return finishOutcome("pointer_drag", descriptor.id, false, "non_finite_number", null);
        }
        if (pitch < LIMITS.CAMERA_MIN_PITCH || pitch > LIMITS.CAMERA_MAX_PITCH || zoom < LIMITS.CAMERA_MIN_ZOOM || zoom > LIMITS.CAMERA_MAX_ZOOM) {
          return finishOutcome("pointer_drag", descriptor.id, false, "out_of_range", null);
        }
        if (tvMode) showHighlight(el, `camera ${descriptor.id}`);
        if (typeof el.setCamera === "function") {
          el.setCamera(yaw, pitch, zoom);
        } else {
          el.camera = { yaw, pitch, zoom };
        }
        el.dispatchEvent?.(makeEvent(win, "CustomEvent", "camerachange", { bubbles: true, composed: true, detail: { yaw, pitch, zoom } }));
        focusedId = descriptor.id;
        return finishOutcome("pointer_drag", descriptor.id, true, "", { yaw, pitch, zoom });
      }

      const b = readBounds(el);
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      let x0 = cx;
      let y0 = cy;
      let x1 = cx;
      let y1 = cy;
      if (rawAction.from && rawAction.to) {
        const norm = Boolean(rawAction.normalized);
        x0 = norm ? b.x + Number(rawAction.from.x) * b.w : Number(rawAction.from.x);
        y0 = norm ? b.y + Number(rawAction.from.y) * b.h : Number(rawAction.from.y);
        x1 = norm ? b.x + Number(rawAction.to.x) * b.w : Number(rawAction.to.x);
        y1 = norm ? b.y + Number(rawAction.to.y) * b.h : Number(rawAction.to.y);
      } else {
        const dx = Number(rawAction.dx ?? 0);
        const dy = Number(rawAction.dy ?? 0);
        x1 = cx + dx;
        y1 = cy + dy;
      }
      if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) {
        return finishOutcome("pointer_drag", descriptor.id, false, "non_finite_number", null);
      }
      const steps = clamp(Number.isInteger(rawAction.steps) ? rawAction.steps : 8, 1, 128);
      const pointerId = Number.isInteger(rawAction.pointerId) ? rawAction.pointerId : 1;
      if (tvMode) showHighlight(el, `drag ${descriptor.id}`);

      const emitPointer = (type, x, y, buttons) => {
        const ev = makeEvent(win, "PointerEvent", type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons,
          pointerId,
          isPrimary: true,
          pointerType: "mouse",
        });
        el.dispatchEvent?.(ev);
      };
      emitPointer("pointerdown", x0, y0, 1);
      for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        emitPointer("pointermove", x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1);
      }
      emitPointer("pointerup", x1, y1, 0);
      emitPointer("lostpointercapture", x1, y1, 0);
      focusedId = descriptor.id;
      return finishOutcome("pointer_drag", descriptor.id, true, "", {
        from: { x: x0, y: y0 },
        to: { x: x1, y: y1 },
        steps,
      });
    }

    return finishOutcome(action, descriptor.id, false, "invalid_command", null);
  }

  function restoreBaseline(baseSnap) {
    if (!baseSnap || !Array.isArray(baseSnap.controls)) return 0;
    let restored = 0;
    for (const c of baseSnap.controls) {
      const resolved = resolveTarget(c.id);
      if (!resolved || resolved.told || resolved.descriptor.disabled) continue;
      const { el, descriptor } = resolved;
      if (c.kind === "slider" || c.kind === "scrubber") {
        if (typeof c.value === "number" && Number.isFinite(c.value)) {
          applySliderValue(el, descriptor, c.value);
          restored += 1;
        }
      } else if (c.kind === "toggle" && typeof c.value === "boolean") {
        const tag = tagOf(el);
        if (tag === "input") el.checked = c.value;
        else if (hasAttr(el, "aria-checked")) el.setAttribute("aria-checked", String(c.value));
        else if (hasAttr(el, "aria-pressed")) el.setAttribute("aria-pressed", String(c.value));
        else if ("checked" in el) el.checked = c.value;
        else el.value = c.value;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
        restored += 1;
      } else if (c.kind === "text" && typeof c.value === "string") {
        if (getAttr(el, "contenteditable") === "true") el.textContent = c.value;
        else el.value = c.value;
        dispatchDomEvent(win, el, "input");
        dispatchDomEvent(win, el, "change");
        restored += 1;
      } else if (c.kind === "select" && c.value && Number.isInteger(c.value.index)) {
        const opts = getSelectOptions(el);
        if (c.value.index >= 0 && c.value.index < opts.length) {
          if (tagOf(el) === "select") {
            el.selectedIndex = c.value.index;
            el.value = opts[c.value.index].value;
          } else {
            el.value = opts[c.value.index].value;
          }
          dispatchDomEvent(win, el, "input");
          dispatchDomEvent(win, el, "change");
          restored += 1;
        }
      } else if (c.kind === "tabs" && c.value && Number.isInteger(c.value.index)) {
        const tabs = getTabItems(el);
        if (c.value.index >= 0 && c.value.index < tabs.length) {
          for (let i = 0; i < tabs.length; i += 1) {
            const active = i === c.value.index;
            tabs[i].setAttribute?.("aria-selected", String(active));
            tabs[i].classList?.toggle?.("active", active);
          }
          restored += 1;
        }
      }
    }
    restoreClock();
    return restored;
  }

  function evaluateUntil(step) {
    if (typeof step.predicate === "function") {
      return Boolean(step.predicate(snapshot(), api));
    }
    if (step.target) {
      const resolved = resolveTarget(step.target);
      if (!resolved) return false;
      const d = resolved.descriptor;
      if (step.hidden !== undefined && d.hidden !== Boolean(step.hidden)) return false;
      if (step.disabled !== undefined && d.disabled !== Boolean(step.disabled)) return false;
      if (step.active_tab !== undefined && d.active_tab !== step.active_tab) return false;
      if (step.equals !== undefined) {
        if (typeof d.value === "object" && d.value !== null && !Array.isArray(d.value)) {
          if (d.value.value !== step.equals && d.value.label !== step.equals && d.value.index !== step.equals) {
            return false;
          }
        } else if (d.value !== step.equals) {
          return false;
        }
      }
      if (step.textContains !== undefined) {
        const hay = String(d.value ?? d.label ?? "");
        if (!hay.includes(String(step.textContains))) return false;
      }
      return true;
    }
    if (step.selector) {
      const hit = deepQuerySelector(doc, step.selector);
      if (!hit) return false;
      if (step.textContains !== undefined && !String(hit.textContent ?? "").includes(String(step.textContains))) {
        return false;
      }
      return true;
    }
    return false;
  }

  async function sleepMs(ms) {
    const wait = clamp(Number(ms) || 0, 0, LIMITS.MAX_WAIT_MS);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  async function runMacro(steps, opts = {}) {
    if (!Array.isArray(steps)) {
      return {
        total: 0,
        executed: 0,
        succeeded: 0,
        failed: 1,
        stopped_early: true,
        snapshots: [],
        outcomes: [finishOutcome("run_macro", "", false, "invalid_command", null)],
      };
    }
    if (steps.length > LIMITS.MAX_MACRO_ACTIONS) {
      return {
        total: steps.length,
        executed: 0,
        succeeded: 0,
        failed: 1,
        stopped_early: true,
        snapshots: [],
        outcomes: [finishOutcome("run_macro", "", false, "too_many_actions", null)],
      };
    }
    const stopOnError = opts.stopOnError !== false;
    const defaultTimeoutMs = clamp(
      Number.isFinite(opts.defaultTimeoutMs) ? opts.defaultTimeoutMs : 5000,
      10,
      LIMITS.MAX_UNTIL_TIMEOUT_MS
    );
    const defaultIntervalMs = clamp(
      Number.isFinite(opts.pollIntervalMs) ? opts.pollIntervalMs : 20,
      5,
      1000
    );

    if (!baselineSnapshot) {
      baselineSnapshot = snapshot();
    }
    const localBaseline = opts.resetToStartOfMacro ? snapshot() : baselineSnapshot;
    const outcomes = [];
    const snapshots = [];
    let executed = 0;
    let succeeded = 0;
    let failed = 0;
    let stoppedEarly = false;

    try {
      for (let i = 0; i < steps.length; i += 1) {
        const step = steps[i];
        const verb = String(step?.action ?? step?.type ?? step?.cmd ?? "").trim().toLowerCase();
        let outcome;

        if (verb === "wait") {
          const ms = Number(step.ms ?? step.durationMs ?? 0);
          if (!Number.isFinite(ms) || ms < 0 || ms > LIMITS.MAX_WAIT_MS) {
            outcome = finishOutcome("wait", "", false, "out_of_range", null);
          } else {
            await sleepMs(ms);
            outcome = finishOutcome("wait", "", true, "", ms);
          }
        } else if (verb === "slow") {
          const scale = step.restore ? 1.0 : Number(step.scale ?? step.factor ?? 1.0);
          const res = setTimeScale(scale);
          outcome = finishOutcome("slow", "", res.ok, res.ok ? "" : res.error_code, res.time_scale);
        } else if (verb === "until") {
          const timeoutMs = clamp(
            Number.isFinite(step.timeoutMs) ? step.timeoutMs : defaultTimeoutMs,
            10,
            LIMITS.MAX_UNTIL_TIMEOUT_MS
          );
          const intervalMs = clamp(
            Number.isFinite(step.intervalMs) ? step.intervalMs : defaultIntervalMs,
            5,
            500
          );
          const deadline = nowMs() + timeoutMs;
          let matched = evaluateUntil(step);
          while (!matched && nowMs() < deadline) {
            await sleepMs(Math.min(intervalMs, Math.max(1, deadline - nowMs())));
            matched = evaluateUntil(step);
          }
          outcome = finishOutcome(
            "until",
            String(step.target || step.selector || "predicate"),
            matched,
            matched ? "" : "timeout",
            matched
          );
        } else if (verb === "snapshot") {
          const snap = snapshot();
          snapshots.push({ label: step.label || `step_${i}`, snapshot: snap });
          outcome = finishOutcome("snapshot", String(step.label || ""), true, "", snap.control_count, {
            snapshot: snap,
          });
        } else if (verb === "reset") {
          const restoredCount = restoreBaseline(localBaseline);
          outcome = finishOutcome("reset", "", true, "", restoredCount);
        } else {
          outcome = dispatch(step);
        }

        executed += 1;
        if (outcome.accepted) succeeded += 1;
        else failed += 1;
        outcomes.push(outcome);

        if (!outcome.accepted && stopOnError) {
          stoppedEarly = i + 1 < steps.length;
          break;
        }
      }
    } finally {
      if (opts.restoreClock !== false && clockHooked) {
        restoreClock();
      }
    }

    return {
      total: steps.length,
      executed,
      succeeded,
      failed,
      stopped_early: stoppedEarly,
      snapshots,
      outcomes,
    };
  }

  function getAuditLog(limit = null) {
    if (limit !== null && limit !== undefined) {
      const n = Math.max(0, Math.floor(Number(limit)));
      return auditLog.slice(-n).map((e) => ({ ...e }));
    }
    return auditLog.map((e) => ({ ...e }));
  }

  function clearAuditLog() {
    auditLog.length = 0;
  }

  function captureBaseline() {
    baselineSnapshot = snapshot();
    return baselineSnapshot;
  }

  async function handleRpc(request) {
    if (!request || typeof request !== "object" || Array.isArray(request)) {
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: RPC_ERRORS.INVALID_REQUEST, message: "Invalid Request" },
      };
    }
    const id = request.id !== undefined ? request.id : null;
    const isNotification = !Object.prototype.hasOwnProperty.call(request, "id");
    if (request.jsonrpc !== "2.0" || typeof request.method !== "string" || !request.method) {
      return isNotification
        ? null
        : {
            jsonrpc: "2.0",
            id,
            error: { code: RPC_ERRORS.INVALID_REQUEST, message: "Invalid JSON-RPC 2.0 request" },
          };
    }

    const params = request.params && typeof request.params === "object" ? request.params : {};
    let result;
    try {
      switch (request.method) {
        case "agent.ping":
          result = {
            ok: true,
            protocol: PROTOCOL_VERSION,
            timestamp: Date.now(),
            tv_mode: tvMode,
            time_scale: timeScale,
            connected: Boolean(ws && ws.readyState === 1),
          };
          break;
        case "agent.snapshot":
          result = snapshot(params);
          break;
        case "agent.list_controls": {
          const controls = discoverControls(doc, params);
          result = {
            protocol: PROTOCOL_VERSION,
            control_count: controls.length,
            controls,
          };
          break;
        }
        case "agent.dispatch":
          result = dispatch(params);
          break;
        // A page made in Blood: read it as text, act by a line, and wait for the outcome once.
        case "agent.read":
        case "agent.rows":
        case "agent.act":
        case "agent.wait": {
          const page = pageAgent()?.bloodAgent;
          if (!page) throw new Error("This page has no controls that tell of themselves");
          if (request.method === "agent.read") result = { text: await page.read(params) };
          else if (request.method === "agent.rows") result = { text: await page.rows(String(params.target ?? ""), Number(params.from) || 0) };
          else if (request.method === "agent.wait") result = await page.wait(Number(params.seq) || 0, params.timeout_ms);
          else result = await page.act(String(params.line ?? ""));
          break;
        }
        case "agent.run_macro": {
          const steps = params.steps ?? params.actions;
          if (!Array.isArray(steps)) {
            return isNotification
              ? null
              : {
                  jsonrpc: "2.0",
                  id,
                  error: { code: RPC_ERRORS.INVALID_PARAMS, message: "Expected params.steps array" },
                };
          }
          result = await runMacro(steps, params.options ?? params);
          break;
        }
        case "agent.audit_log":
          result = { seq, entries: getAuditLog(params.limit) };
          break;
        case "agent.set_tv_mode": {
          const enabled =
            typeof request.params === "boolean"
              ? request.params
              : Boolean(params.enabled ?? params.tv_mode);
          result = { tv_mode: setTvMode(enabled) };
          break;
        }
        default:
          return isNotification
            ? null
            : {
                jsonrpc: "2.0",
                id,
                error: { code: RPC_ERRORS.METHOD_NOT_FOUND, message: `Method not found: ${request.method}` },
              };
      }
    } catch (err) {
      return isNotification
        ? null
        : {
            jsonrpc: "2.0",
            id,
            error: {
              code: RPC_ERRORS.INTERNAL_ERROR,
              message: err?.message || "Internal error",
            },
          };
    }
    return isNotification ? null : { jsonrpc: "2.0", id, result };
  }

  function enablePostMessage(pmOpts = {}) {
    if (!win || typeof win.addEventListener !== "function") {
      throw new Error("postMessage transport requires a Window environment");
    }
    disablePostMessage();

    let origins;
    if (pmOpts.allowedOrigins !== undefined) {
      if (!Array.isArray(pmOpts.allowedOrigins) || pmOpts.allowedOrigins.length === 0) {
        throw new TypeError("allowedOrigins must be a non-empty array of exact origins");
      }
      origins = pmOpts.allowedOrigins;
    } else {
      const selfOrigin = win.location?.origin;
      if (!selfOrigin || selfOrigin === "null") {
        throw new TypeError("Cannot default allowedOrigins for opaque origin; supply exact allowedOrigins");
      }
      origins = [selfOrigin];
    }

    const allowedSet = new Set();
    for (const origin of origins) {
      if (typeof origin !== "string" || !origin.trim() || origin.trim() === "*" || origin.includes("*")) {
        throw new TypeError("Wildcard origin '*' is not permitted");
      }
      let parsed;
      try {
        parsed = new URL(origin);
      } catch {
        throw new TypeError(`Invalid origin: ${origin}`);
      }
      if (parsed.origin !== origin.trim()) {
        throw new TypeError(`Origin must be exact scheme://host[:port]: ${origin}`);
      }
      allowedSet.add(parsed.origin);
    }

    postMessageListener = async (event) => {
      if (!event || !allowedSet.has(event.origin)) return;
      const payload = event.data;
      if (!payload || typeof payload !== "object" || payload.jsonrpc !== "2.0") return;
      const response = await handleRpc(payload);
      if (response && event.source && typeof event.source.postMessage === "function") {
        event.source.postMessage(response, event.origin);
      }
    };
    win.addEventListener("message", postMessageListener);
    return Array.from(allowedSet);
  }

  function disablePostMessage() {
    if (win && postMessageListener && typeof win.removeEventListener === "function") {
      win.removeEventListener("message", postMessageListener);
    }
    postMessageListener = null;
  }

  function scheduleStateNotification() {
    if (!ws || ws.readyState !== 1) return;
    if (stateDebounceTimer) clearTimeout(stateDebounceTimer);
    stateDebounceTimer = setTimeout(() => {
      stateDebounceTimer = null;
      if (!ws || ws.readyState !== 1) return;
      try {
        ws.send(
          JSON.stringify({
            jsonrpc: "2.0",
            method: "agent.state_changed",
            params: { seq, snapshot: snapshot() },
          })
        );
      } catch {}
    }, 120);
    if (typeof stateDebounceTimer?.unref === "function") stateDebounceTimer.unref();
  }

  function attachStateObservers() {
    if (stateListenersAttached) return;
    stateEventHandler = () => scheduleStateNotification();
    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("input", stateEventHandler, true);
      doc.addEventListener("change", stateEventHandler, true);
    }
    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("hashchange", stateEventHandler);
    }
    const ObserverCtor = win?.MutationObserver || globalThis.MutationObserver;
    if (typeof ObserverCtor === "function" && doc?.documentElement) {
      try {
        domObserver = new ObserverCtor(() => scheduleStateNotification());
        domObserver.observe(doc.documentElement, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["value", "disabled", "hidden", "aria-selected", "aria-checked", "aria-pressed", "aria-valuenow"],
        });
      } catch {
        domObserver = null;
      }
    }
    stateListenersAttached = true;
  }

  function detachStateObservers() {
    if (stateDebounceTimer) {
      clearTimeout(stateDebounceTimer);
      stateDebounceTimer = null;
    }
    if (domObserver) {
      try { domObserver.disconnect(); } catch {}
      domObserver = null;
    }
    if (stateListenersAttached && stateEventHandler) {
      if (doc && typeof doc.removeEventListener === "function") {
        doc.removeEventListener("input", stateEventHandler, true);
        doc.removeEventListener("change", stateEventHandler, true);
      }
      if (win && typeof win.removeEventListener === "function") {
        win.removeEventListener("hashchange", stateEventHandler);
      }
    }
    stateEventHandler = null;
    stateListenersAttached = false;
  }

  function connect(wsUrl, connectOpts = {}) {
    const check = validateWsUrl(wsUrl, connectOpts);
    if (!check.ok) {
      recordAudit("connect", String(wsUrl ?? ""), false, check.error_code);
      throw new Error(check.reason);
    }
    if (typeof WebSocketCtor !== "function") {
      recordAudit("connect", check.url, false, "ws_unavailable");
      throw new Error("WebSocket constructor is unavailable in this environment");
    }
    disconnect();
    const socket = new WebSocketCtor(check.url);
    ws = socket;
    wsUrlCurrent = check.url;

    const onOpen = () => {
      if (ws !== socket) return;
      attachStateObservers();
      try {
        socket.send(
          JSON.stringify({
            jsonrpc: "2.0",
            method: "agent.hello",
            params: { protocol: PROTOCOL_VERSION, snapshot: snapshot() },
          })
        );
      } catch {}
    };

    const onMessage = async (event) => {
      if (ws !== socket) return;
      const raw = typeof event?.data === "string" ? event.data : "";
      if (!raw || raw.length > LIMITS.MAX_WS_MESSAGE_BYTES) return;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        try {
          socket.send(
            JSON.stringify({
              jsonrpc: "2.0",
              id: null,
              error: { code: -32700, message: "Parse error" },
            })
          );
        } catch {}
        return;
      }
      const response = await handleRpc(msg);
      if (response && ws === socket && socket.readyState === 1) {
        try { socket.send(JSON.stringify(response)); } catch {}
      }
    };

    const onClose = () => {
      if (ws === socket) {
        detachStateObservers();
        ws = null;
        wsUrlCurrent = null;
      }
    };

    if (typeof socket.addEventListener === "function") {
      socket.addEventListener("open", onOpen);
      socket.addEventListener("message", onMessage);
      socket.addEventListener("close", onClose);
      socket.addEventListener("error", () => {});
    } else {
      socket.onopen = onOpen;
      socket.onmessage = onMessage;
      socket.onclose = onClose;
      socket.onerror = () => {};
    }

    recordAudit("connect", check.url, true, "");
    return socket;
  }

  function disconnect() {
    detachStateObservers();
    if (ws) {
      const prev = ws;
      ws = null;
      wsUrlCurrent = null;
      try { prev.close?.(1000, "agent_bridge_disconnect"); } catch {}
    }
  }

  function applyQueryParams(searchStr = win?.location?.search ?? "") {
    if (!searchStr) return { tv: false, wsConnected: false };
    const params = new URLSearchParams(searchStr);
    let tv = false;
    let wsConnected = false;
    const tvParam = params.get("bm_tv");
    if (tvParam === "1" || tvParam === "true") {
      setTvMode(true);
      tv = true;
    }
    const wsParam = params.get("bm_agent_ws");
    if (wsParam) {
      const check = validateWsUrl(wsParam, { loopbackOnly: true });
      if (check.ok) {
        try {
          connect(check.url, { loopbackOnly: true });
          wsConnected = true;
        } catch {
          wsConnected = false;
        }
      } else {
        recordAudit("connect", wsParam, false, check.error_code);
      }
    }
    return { tv, wsConnected };
  }

  const api = {
    protocol: PROTOCOL_VERSION,
    limits: LIMITS,
    discoverControls,
    snapshot,
    dispatch,
    runMacro,
    getAuditLog,
    clearAuditLog,
    captureBaseline,
    handleRpc,
    enablePostMessage,
    disablePostMessage,
    connect,
    disconnect,
    setTvMode,
    setTimeScale,
    restoreClock,
    applyQueryParams,
    get tvMode() {
      return tvMode;
    },
    get timeScale() {
      return timeScale;
    },
    get connected() {
      return Boolean(ws && ws.readyState === 1);
    },
    get wsUrl() {
      return wsUrlCurrent;
    },
  };

  return api;
}

// Browser singleton auto-installation (strictly gated on browser globals)
let defaultBridge = null;
if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (window.__bmAgent && window.__bmAgent.protocol === PROTOCOL_VERSION) {
    defaultBridge = window.__bmAgent;
  } else {
    defaultBridge = createAgentBridge({ window, document });
    window.__bmAgent = defaultBridge;
    defaultBridge.applyQueryParams(window.location?.search ?? "");
  }
}

export const agentBridge = defaultBridge;
export const discoverControls = (...args) => (defaultBridge ?? createAgentBridge()).discoverControls(...args);
export const snapshot = (...args) => (defaultBridge ?? createAgentBridge()).snapshot(...args);
export const dispatch = (...args) => (defaultBridge ?? createAgentBridge()).dispatch(...args);
export const runMacro = (...args) => (defaultBridge ?? createAgentBridge()).runMacro(...args);
export const getAuditLog = (...args) => (defaultBridge ?? createAgentBridge()).getAuditLog(...args);
export const handleRpc = (...args) => (defaultBridge ?? createAgentBridge()).handleRpc(...args);
export const enablePostMessage = (...args) => (defaultBridge ?? createAgentBridge()).enablePostMessage(...args);
export const disablePostMessage = (...args) => (defaultBridge ?? createAgentBridge()).disablePostMessage(...args);
export const connect = (...args) => (defaultBridge ?? createAgentBridge()).connect(...args);
export const disconnect = (...args) => (defaultBridge ?? createAgentBridge()).disconnect(...args);
export const setTvMode = (...args) => (defaultBridge ?? createAgentBridge()).setTvMode(...args);
export const setTimeScale = (...args) => (defaultBridge ?? createAgentBridge()).setTimeScale(...args);
export const restoreClock = (...args) => (defaultBridge ?? createAgentBridge()).restoreClock(...args);
