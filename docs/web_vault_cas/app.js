(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["crypto_hash", "compress_lz", "merkle_cas", "patch_diff"];
  const MODE_TITLES = ["Crypto Hash", "Compress LZ", "Merkle CAS", "Patch Diff"];
  const C_ALGOS = ["SHA-256", "BLAKE2s-256", "HMAC-SHA256", "HKDF-SHA256"];
  const C_VARIANTS = ["vault-cas-v1", "alpha-block-01", "", "abc"];
  const L_CODECS = ["LZ4F", "Delta+Varint", "Huffman"];
  const L_CORPORA = ["repetitive_log", "monotonic_counters", "skewed_text", "pseudo_random"];
  const M_DRIFTS = ["synced", "minor_2", "diverged_4"];
  const P_PRESETS = ["config_bump", "ring_buf_refactor", "symbol_rename"];
  const P_LINES = {
    0: "  max_depth = 32",
    1: "- timeout_ms = 500",
    2: "+ timeout_ms = 250",
    3: "  verify_crc = true",
    4: "<<<<<<< ours: gc_mode = 'pin'",
    5: ">>>>>>> theirs: gc_mode = 'sweep'",
    6: "+ gc_mode = 'pin'",
    10: "  let cap = 1024u64",
    11: "- let mask = cap",
    12: "+ let mask = cap - 1u64",
    13: "+ let wrap = true",
    14: "<<<<<<< ours: align = 16 | theirs: align = 64",
    15: "  return mask",
    20: "  fn read_slot(i: u32)",
    21: "-   let idx = i",
    22: "+   let slot = i",
    23: "<<<<<<< ours: slot & 7 | theirs: slot % 8",
    24: "  slot",
  };

  const C = {
    bed: "#050607",
    face: "#0e1012",
    raised: "#1b1e21",
    ink: "#f3f2eb",
    sec: "#c5cbcb",
    muted: "#9da7aa",
    rule: "#303539",
    edge: "#687175",
    signal: "#ff713d",
    ok: "#9bd8b2",
    warn: "#f6cb73",
    fault: "#ff8176",
    info: "#9ccbdb",
  };

  const PARAM_IDS = {
    c_algo: 0, algo: 0,
    c_variant: 1, variant: 1,
    c_malformed: 2, malformed: 2,
    c_tamper: 3, tag_tamper: 3,
    c_enc: 4, enc: 4, encoding: 4,
    l_codec: 5, codec: 5,
    l_corpus: 6, corpus: 6,
    l_level: 7, level: 7,
    l_tamper: 8, lz_tamper: 8,
    l_bomb: 9, bomb: 9, zip_bomb: 9,
    m_leaf: 10, leaf: 10,
    m_mutate: 11, mutate: 11,
    m_drift: 12, drift: 12,
    p_preset: 13, preset: 13,
    p_merge: 14, merge: 14,
    p_tamper: 15, patch_tamper: 15,
    p_view: 16, view: 16,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    C_ALGO: 4, C_VAR: 5, C_MAL: 6, C_TMP: 7, C_ENC: 8, C_CT_EQ: 9, C_DIFF_BITS: 10, C_GUARD: 11, C_IN_LEN: 12, C_OUT_LEN: 13,
    L_CODEC: 16, L_CORP: 17, L_LEVEL: 18, L_TMP: 19, L_BOMB: 20, L_SRC: 21, L_DST: 22, L_RATIO: 23, L_ENT: 24, L_OPS: 25, L_CRC_OK: 26, L_BOMB_BLK: 27,
    M_LEAF: 30, M_MUT: 31, M_DRIFT: 32, M_PROOF_OK: 33, M_MISSING: 34, M_PINNED: 35, M_ALIVE: 36, M_GC: 37,
    P_PRESET: 40, P_MERGE: 41, P_TMP: 42, P_VIEW: 43, P_OP_N: 44, P_COPY_N: 45, P_INS_N: 46, P_OUT_N: 47, P_SAV: 48, P_HUNK_N: 49, P_ADD: 50, P_DEL: 51, P_CONF: 52, P_CRC_OK: 53,
    MCP_CMDS: 54, MCP_CODE: 55, MCP_OP: 56, CLICKS: 57,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Crypto Hash, Compress LZ, Merkle CAS, and Patch Diff.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (crypto_hash|compress_lz|merkle_cas|patch_diff or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "merkle_toggle_pin", description: "Toggle GC pin flag on a Merkle leaf (0..7).", inputSchema: { type: "object", properties: { leaf: { type: "number" } }, required: ["leaf"] } },
    { name: "merkle_gc", description: "Reclaim unpinned leaves from the Merkle CAS store.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance studio frame clock by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
  ];

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 58); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function wordsToBytes(words, littleEndian) {
    const out = new Uint8Array(words.length * 4);
    for (let i = 0; i < words.length; i++) {
      const w = words[i] >>> 0;
      const b = i * 4;
      if (littleEndian) {
        out[b] = w & 255; out[b + 1] = (w >>> 8) & 255; out[b + 2] = (w >>> 16) & 255; out[b + 3] = (w >>> 24) & 255;
      } else {
        out[b] = (w >>> 24) & 255; out[b + 1] = (w >>> 16) & 255; out[b + 2] = (w >>> 8) & 255; out[b + 3] = w & 255;
      }
    }
    return out;
  }

  function bytesToHex(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
    return s;
  }

  function bytesToB64Url(bytes) {
    const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let s = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i];
      const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const tri = (a << 16) | (b << 8) | c;
      s += alpha[(tri >>> 18) & 63] + alpha[(tri >>> 12) & 63];
      if (i + 1 < bytes.length) s += alpha[(tri >>> 6) & 63];
      if (i + 2 < bytes.length) s += alpha[tri & 63];
    }
    return s;
  }

  function readCrypto() {
    const t = tel();
    const algo = Math.round(t[TEL.C_ALGO]);
    const variant = Math.round(t[TEL.C_VAR]);
    const le = algo === 1;
    const dWords = new Uint32Array(memory.buffer, wasm.get_c_digest_ptr(), 8);
    const eWords = new Uint32Array(memory.buffer, wasm.get_c_exp_ptr(), 8);
    const dBytes = wordsToBytes(dWords, le);
    const eBytes = wordsToBytes(eWords, le);
    const encB64 = t[TEL.C_ENC] > 0.5;
    const hex = bytesToHex(dBytes);
    const b64url = bytesToB64Url(dBytes);
    return {
      algoId: algo,
      algo: C_ALGOS[algo] || "SHA-256",
      variantId: variant,
      input: C_VARIANTS[variant] !== undefined ? C_VARIANTS[variant] : "",
      inputLen: Math.round(t[TEL.C_IN_LEN]),
      outLen: Math.round(t[TEL.C_OUT_LEN]),
      encoding: encB64 ? "base64url" : "hex",
      encoded: encB64 ? b64url : hex,
      hex,
      b64url,
      expectedHex: bytesToHex(eBytes),
      ctEq: t[TEL.C_CT_EQ] > 0.5,
      diffBits: Math.round(t[TEL.C_DIFF_BITS]),
      tamper: t[TEL.C_TMP] > 0.5,
      malformedGuard: t[TEL.C_GUARD] > 0.5,
      crc: hex32(wasm.get_c_crc()),
    };
  }

  function readCompress() {
    const t = tel();
    const codec = Math.round(t[TEL.L_CODEC]);
    const corpus = Math.round(t[TEL.L_CORP]);
    const sizes = Array.from(new Uint32Array(memory.buffer, wasm.get_l_sizes_ptr(), 3));
    const ratios = Array.from(new Float32Array(memory.buffer, wasm.get_l_ratios_ptr(), 3)).map((r) => +r.toFixed(3));
    const hist = Array.from(new Uint32Array(memory.buffer, wasm.get_l_hist_ptr(), 16));
    return {
      codecId: codec,
      codec: L_CODECS[codec] || "LZ4F",
      corpusId: corpus,
      corpus: L_CORPORA[corpus] || "repetitive_log",
      level: Math.round(t[TEL.L_LEVEL]),
      srcBytes: Math.round(t[TEL.L_SRC]),
      dstBytes: Math.round(t[TEL.L_DST]),
      ratio: +t[TEL.L_RATIO].toFixed(3),
      entropyBpB: +t[TEL.L_ENT].toFixed(2),
      ops: Math.round(t[TEL.L_OPS]),
      tamper: t[TEL.L_TMP] > 0.5,
      crcOk: t[TEL.L_CRC_OK] > 0.5,
      bombBlocked: t[TEL.L_BOMB_BLK] > 0.5,
      crc: hex32(wasm.get_l_crc()),
      codecSizes: sizes,
      codecRatios: ratios,
      histogram: hist,
    };
  }

  function readMerkle() {
    const t = tel();
    const treeA = new Uint32Array(memory.buffer, wasm.get_m_tree_a_ptr(), 15 * 8);
    const pins = new Uint32Array(memory.buffer, wasm.get_m_pin_ptr(), 8);
    const alive = new Uint32Array(memory.buffer, wasm.get_m_alive_ptr(), 8);
    const diffs = new Uint32Array(memory.buffer, wasm.get_m_diff_ptr(), 8);
    const pathRaw = new Uint32Array(memory.buffer, wasm.get_m_path_ptr(), 6);
    const nodeTags = [];
    for (let i = 0; i < 15; i++) nodeTags.push((treeA[i * 8] >>> 0).toString(16).padStart(8, "0"));
    const leaves = [];
    for (let i = 0; i < 8; i++) {
      leaves.push({
        index: i,
        tag: nodeTags[7 + i],
        pinned: pins[i] === 1,
        alive: alive[i] === 1,
        diff: diffs[i],
      });
    }
    const proofPath = [];
    for (let lvl = 0; lvl < 3; lvl++) {
      const sib = pathRaw[lvl * 2];
      proofPath.push({ level: lvl, siblingNode: sib, direction: pathRaw[lvl * 2 + 1] === 1 ? "R" : "L", tag: nodeTags[sib] });
    }
    return {
      leafSel: Math.round(t[TEL.M_LEAF]),
      mutate: t[TEL.M_MUT] > 0.5,
      driftId: Math.round(t[TEL.M_DRIFT]),
      drift: M_DRIFTS[Math.round(t[TEL.M_DRIFT])] || "synced",
      proofOk: t[TEL.M_PROOF_OK] > 0.5,
      missingCount: Math.round(t[TEL.M_MISSING]),
      pinnedCount: Math.round(t[TEL.M_PINNED]),
      aliveCount: Math.round(t[TEL.M_ALIVE]),
      gcReclaimed: Math.round(t[TEL.M_GC]),
      rootCrc: hex32(wasm.get_m_root_crc()),
      peerRootCrc: hex32(wasm.get_m_peer_crc()),
      trustedRootCrc: hex32(wasm.get_m_trust_crc()),
      nodeTags,
      leaves,
      proofPath,
    };
  }

  function readPatch() {
    const t = tel();
    const opN = Math.round(t[TEL.P_OP_N]);
    const hunkN = Math.round(t[TEL.P_HUNK_N]);
    const opsRaw = new Uint32Array(memory.buffer, wasm.get_p_ops_ptr(), 8 * 4);
    const hunksRaw = new Uint32Array(memory.buffer, wasm.get_p_hunks_ptr(), 8 * 4);
    const ops = [];
    for (let i = 0; i < opN; i++) {
      const b = i * 4;
      ops.push({ kind: opsRaw[b] === 1 ? "COPY" : "INSERT", srcOff: opsRaw[b + 1], len: opsRaw[b + 2], tag: hex32(opsRaw[b + 3]) });
    }
    const hunks = [];
    for (let i = 0; i < hunkN; i++) {
      const b = i * 4;
      const tagCode = hunksRaw[b];
      hunks.push({
        kind: tagCode === 0 ? "CTX" : tagCode === 1 ? "DEL" : tagCode === 2 ? "ADD" : "CONFLICT",
        oldLine: hunksRaw[b + 1],
        newLine: hunksRaw[b + 2],
        text: P_LINES[hunksRaw[b + 3]] || "...",
      });
    }
    return {
      magic: "BPD1",
      presetId: Math.round(t[TEL.P_PRESET]),
      preset: P_PRESETS[Math.round(t[TEL.P_PRESET])] || "config_bump",
      mergeConflictMode: t[TEL.P_MERGE] > 0.5,
      tamper: t[TEL.P_TMP] > 0.5,
      viewMode: t[TEL.P_VIEW] > 0.5 ? "ops" : "split",
      opCount: opN,
      copyOps: Math.round(t[TEL.P_COPY_N]),
      insertOps: Math.round(t[TEL.P_INS_N]),
      outBytes: Math.round(t[TEL.P_OUT_N]),
      savingsPct: Math.round(t[TEL.P_SAV]),
      hunkCount: hunkN,
      addLines: Math.round(t[TEL.P_ADD]),
      delLines: Math.round(t[TEL.P_DEL]),
      conflicts: Math.round(t[TEL.P_CONF]),
      crcOk: t[TEL.P_CRC_OK] > 0.5,
      crc: hex32(wasm.get_p_crc()),
      ops,
      hunks,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "crypto_hash",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: +t[TEL.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()),
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mcpCommands: Math.round(t[TEL.MCP_CMDS]),
      mcpCode: Math.round(t[TEL.MCP_CODE]),
      clicks: Math.round(t[TEL.CLICKS]),
      crypto: readCrypto(),
      compress: readCompress(),
      merkle: readMerkle(),
      patch: readPatch(),
    };
  }

  function resolveParamId(k) {
    if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
    const key = String(k || "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, key) ? PARAM_IDS[key] : -1;
  }

  function setParam(id, value) {
    if (!wasm) return false;
    const pid = resolveParamId(id);
    if (pid < 0) return false;
    const ok = wasm.set_param(pid, Number(value)) !== 0;
    syncDom();
    render();
    return ok;
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(4901);
    else if (action === "c_enc") wasm.set_param(4, t[TEL.C_ENC] > 0.5 ? 0 : 1);
    else if (action === "c_tamper") wasm.set_param(3, t[TEL.C_TMP] > 0.5 ? 0 : 1);
    else if (action === "c_malformed") wasm.set_param(2, t[TEL.C_MAL] > 0.5 ? 0 : 1);
    else if (action === "l_tamper") wasm.set_param(8, t[TEL.L_TMP] > 0.5 ? 0 : 1);
    else if (action === "l_bomb") wasm.set_param(9, t[TEL.L_BOMB] > 0.5 ? 0 : 1);
    else if (action === "m_mutate") wasm.set_param(11, t[TEL.M_MUT] > 0.5 ? 0 : 1);
    else if (action === "m_pin") wasm.merkle_toggle_pin(payload === undefined ? Math.round(t[TEL.M_LEAF]) : Number(payload));
    else if (action === "m_gc") wasm.merkle_gc();
    else if (action === "m_restore") wasm.merkle_restore();
    else if (action === "p_merge") wasm.set_param(14, t[TEL.P_MERGE] > 0.5 ? 0 : 1);
    else if (action === "p_tamper") wasm.set_param(15, t[TEL.P_TMP] > 0.5 ? 0 : 1);
    else if (action === "p_view") wasm.set_param(16, t[TEL.P_VIEW] > 0.5 ? 0 : 1);
    syncDom();
    render();
    return snapshot();
  }

  function callMcp(reqInput) {
    if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
    let rawStr = "";
    let req = null;
    try {
      rawStr = typeof reqInput === "string" ? reqInput : JSON.stringify(reqInput);
      req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput;
    } catch {
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
    }
    const len = writeBytes(wasm.get_mcp_buf_ptr(), rawStr, 1024);
    const parseCode = wasm.mcp_parse_buf(len);
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "vault_cas_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {};
      const name = p.name || "";
      const a = p.arguments || {};
      if (name === "get_state") {
        wasm.mcp_exec(6, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "set_mode") {
        const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
        wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "set_param") {
        const pid = resolveParamId(a.id);
        const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value));
        result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
      } else if (name === "merkle_toggle_pin") {
        wasm.mcp_exec(8, Number(a.leaf || 0), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readMerkle()) }] };
      } else if (name === "merkle_gc") {
        wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readMerkle()) }] };
      } else if (name === "step") {
        wasm.mcp_exec(4, 0, Number(a.dt || 0.04));
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "reset") {
        wasm.mcp_exec(5, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else {
        wasm.mcp_exec(99, 0, 0);
        const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
        const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
        return errObj;
      }
    } else {
      const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}`, parseCode } };
      const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
      return errObj;
    }
    syncDom();
    render();
    const resp = { jsonrpc: "2.0", id, result };
    const out = $("mcp-out");
    if (out) out.textContent = JSON.stringify(resp, null, 2);
    return resp;
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`);
      if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `${C_ALGOS[Math.round(t[TEL.C_ALGO])]} / ${t[TEL.C_CT_EQ] > 0.5 ? "ct_eq OK" : "MISMATCH"}`);
    setText("k1-v", `${Math.round(t[TEL.L_DST])}/${Math.round(t[TEL.L_SRC])}B / ${t[TEL.L_ENT].toFixed(2)}b`);
    setText("k2-v", `${t[TEL.M_PROOF_OK] > 0.5 ? "PROOF OK" : "TAMPER"} / miss=${Math.round(t[TEL.M_MISSING])}`);
    setText("k3-v", `${Math.round(t[TEL.P_OP_N])} ops / ${t[TEL.P_CONF] > 0.5 ? "CONFLICT" : "CLEAN"}`);

    setVal("ctl-c-algo", Math.round(t[TEL.C_ALGO]));
    setVal("ctl-c-var", Math.round(t[TEL.C_VAR]));
    const encB64 = t[TEL.C_ENC] > 0.5;
    setText("btn-c-enc", `Encode: ${encB64 ? "Base64URL" : "Hex"}`);
    const ctmp = t[TEL.C_TMP] > 0.5;
    setText("btn-c-tmp", `Tag Flip: ${ctmp ? "ON" : "OFF"}`);
    toggleClass("btn-c-tmp", "ok", !ctmp); toggleClass("btn-c-tmp", "fault", ctmp);
    const cmal = t[TEL.C_MAL] > 0.5;
    setText("btn-c-mal", `Malformed Guard: ${cmal ? "ON" : "OFF"}`);
    toggleClass("btn-c-mal", "ok", !cmal); toggleClass("btn-c-mal", "warn", cmal);

    setVal("ctl-l-codec", Math.round(t[TEL.L_CODEC]));
    setVal("ctl-l-corp", Math.round(t[TEL.L_CORP]));
    setText("v-l-lvl", String(Math.round(t[TEL.L_LEVEL]))); setVal("ctl-l-lvl", Math.round(t[TEL.L_LEVEL]));
    const ltmp = t[TEL.L_TMP] > 0.5;
    setText("btn-l-tmp", `CRC32C Tamper: ${ltmp ? "ON" : "OFF"}`);
    toggleClass("btn-l-tmp", "ok", !ltmp); toggleClass("btn-l-tmp", "fault", ltmp);
    const lbomb = t[TEL.L_BOMB] > 0.5;
    setText("btn-l-bomb", `Zip-Bomb Guard: ${lbomb ? "ON" : "OFF"}`);
    toggleClass("btn-l-bomb", "ok", !lbomb); toggleClass("btn-l-bomb", "fault", lbomb);

    setText("v-m-leaf", String(Math.round(t[TEL.M_LEAF]))); setVal("ctl-m-leaf", Math.round(t[TEL.M_LEAF]));
    setVal("ctl-m-drift", Math.round(t[TEL.M_DRIFT]));
    const mmut = t[TEL.M_MUT] > 0.5;
    setText("btn-m-mut", `Mutate Leaf: ${mmut ? "ON" : "OFF"}`);
    toggleClass("btn-m-mut", "ok", !mmut); toggleClass("btn-m-mut", "fault", mmut);

    setVal("ctl-p-preset", Math.round(t[TEL.P_PRESET]));
    const pmrg = t[TEL.P_MERGE] > 0.5;
    setText("btn-p-mrg", `3-Way Merge: ${pmrg ? "CONFLICT" : "AUTO"}`);
    toggleClass("btn-p-mrg", "ok", !pmrg); toggleClass("btn-p-mrg", "warn", pmrg);
    const ptmp = t[TEL.P_TMP] > 0.5;
    setText("btn-p-tmp", `CRC32C Tamper: ${ptmp ? "ON" : "OFF"}`);
    toggleClass("btn-p-tmp", "ok", !ptmp); toggleClass("btn-p-tmp", "fault", ptmp);
    const pview = t[TEL.P_VIEW] > 0.5;
    setText("btn-p-view", `View: ${pview ? "Ops" : "Split"}`);
  }

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    const imports = WebAssembly.Module.imports(mod);
    const exportsList = WebAssembly.Module.exports(mod);
    importCount = imports.length;
    exportCount = exportsList.length;
    wasmBytes = bytes.byteLength || bytes.length || 0;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(4901);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot,
    dispatch,
    setParam,
    listTools: () => TOOLS.slice(),
    callMcp,
    _attachWasm: attachWasm,
  };
  if (typeof globalThis !== "undefined") globalThis.__bloodmagic = api;
  if (typeof window !== "undefined") window.__bloodmagic = api;

  function resize() {
    if (!stage) return;
    const rect = stage.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.floor(rect.width));
    H = Math.max(260, Math.floor(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }

  function drawGridBg() {
    ctx.fillStyle = C.bed;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function drawCrypto() {
    const c = readCrypto();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CRYPTO HASH  ·  ${c.algo}  ·  INPUT "${c.input}" (${c.inputLen} B)  ·  ${c.encoding.toUpperCase()}`, 16, 26);
    ctx.fillStyle = c.ctEq ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`ct_eq=${c.ctEq ? "MATCH" : "MISMATCH"}   diff_bits=${c.diffBits}   guard=${c.malformedGuard ? "BLOCKED (INVALID_INPUT)" : "OK"}   crc32c=${c.crc}`, 16, 44);

    const px = 16, py = 62, pw = W - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, 108);
    ctx.strokeStyle = c.ctEq ? C.rule : C.fault; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, 107);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`DIGEST (${c.outLen} chars, ${c.encoding})`, px + 14, py + 20);
    ctx.fillStyle = C.signal; ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(c.encoded.slice(0, 64), px + 14, py + 44);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("EXPECTED (ct_eq target)", px + 14, py + 70);
    ctx.fillStyle = c.ctEq ? C.ok : C.fault;
    ctx.fillText(c.expectedHex.slice(0, 64), px + 14, py + 92);

    // 256-bit digest matrix (8 words x 32 bits)
    const my = py + 124, mh = H - my - 36;
    ctx.fillStyle = C.face; ctx.fillRect(px, my, pw, mh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, my + 0.5, pw - 1, mh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("256-BIT DIGEST BITMAP  (8 × 32-BIT WORDS, HIGHLIGHTED = FLIPPED BIT)", px + 14, my + 20);

    const gx = px + 14, gy = my + 32, gw = pw - 28, gh = Math.max(80, mh - 50);
    const cw = gw / 32, rh = gh / 8;
    for (let w = 0; w < 8; w++) {
      const hexW = c.hex.slice(w * 8, w * 8 + 8);
      const expW = c.expectedHex.slice(w * 8, w * 8 + 8);
      const v = parseInt(hexW, 16) >>> 0;
      const ev = parseInt(expW, 16) >>> 0;
      for (let b = 0; b < 32; b++) {
        const bit = (v >>> (31 - b)) & 1;
        const diff = ((v ^ ev) >>> (31 - b)) & 1;
        ctx.fillStyle = diff ? C.fault : bit ? C.info : "#15191c";
        ctx.fillRect(gx + b * cw + 1, gy + w * rh + 1, Math.max(2, cw - 2), Math.max(4, rh - 2));
      }
    }
    if (c.malformedGuard) {
      ctx.fillStyle = "rgba(38,18,17,0.9)";
      ctx.fillRect(px + 20, my + mh * 0.35, pw - 40, 48);
      ctx.strokeStyle = C.warn; ctx.strokeRect(px + 20.5, my + mh * 0.35 + 0.5, pw - 41, 47);
      ctx.fillStyle = C.warn; ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText("GUARD ACTIVE: InvalidHex / InvalidBase64 / InvalidPadding rejected before decode", px + 36, my + mh * 0.35 + 29);
    }
  }

  function drawCompress() {
    const l = readCompress();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`COMPRESS LZ  ·  ${l.codec}  ·  CORPUS ${l.corpus}  ·  LEVEL ${l.level}`, 16, 26);
    ctx.fillStyle = l.crcOk && !l.bombBlocked ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`src=${l.srcBytes}B   dst=${l.dstBytes}B   ratio=${(l.ratio * 100).toFixed(1)}%   entropy=${l.entropyBpB.toFixed(2)} bits/B   ops=${l.ops}   crc=${l.crcOk ? "OK" : "BAD"}   bomb=${l.bombBlocked ? "BLOCKED" : "OK"}`, 16, 44);

    // Ratio comparison bars for all 3 codecs
    const px = 16, py = 62, pw = W - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, 152);
    ctx.strokeStyle = l.crcOk ? C.rule : C.fault; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, 151);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("COMPRESSION RATIO BY CODEC  (LOWER = BETTER, 100% = RAW)", px + 14, py + 20);
    for (let i = 0; i < 3; i++) {
      const y = py + 38 + i * 36;
      const ratio = l.codecRatios[i];
      const active = i === l.codecId;
      ctx.fillStyle = active ? C.ink : C.sec;
      ctx.fillText(L_CODECS[i], px + 14, y + 14);
      const bx = px + 130, bw = pw - 260;
      ctx.fillStyle = C.raised; ctx.fillRect(bx, y + 2, bw, 18);
      const fw = Math.min(bw, Math.max(8, Math.floor((ratio / 1.25) * bw)));
      ctx.fillStyle = active ? (ratio > 1.0 ? C.warn : C.signal) : "#4b595e";
      ctx.fillRect(bx, y + 2, fw, 18);
      ctx.fillStyle = active ? C.ok : C.muted;
      ctx.fillText(`${l.codecSizes[i]}B (${(ratio * 100).toFixed(0)}%)`, bx + bw + 12, y + 15);
    }

    // Nibble histogram
    const hy = py + 168, hh = H - hy - 34;
    ctx.fillStyle = C.face; ctx.fillRect(px, hy, pw, hh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, hy + 0.5, pw - 1, hh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`SYMBOL HISTOGRAM  (0x0..0xF)  ·  SHANNON ENTROPY = ${l.entropyBpB.toFixed(2)} bits/byte  ·  CRC32C ${l.crc}`, px + 14, hy + 20);
    const maxH = Math.max(1, ...l.histogram);
    const bx = px + 18, bw = (pw - 36) / 16;
    const baseY = hy + hh - 24;
    const barMax = Math.max(24, hh - 62);
    for (let i = 0; i < 16; i++) {
      const h = Math.floor((l.histogram[i] / maxH) * barMax);
      ctx.fillStyle = l.bombBlocked ? C.fault : C.info;
      ctx.fillRect(bx + i * bw + 3, baseY - h, Math.max(4, bw - 6), h);
      ctx.fillStyle = C.muted;
      ctx.fillText(i.toString(16).toUpperCase(), bx + i * bw + bw * 0.35, hy + hh - 8);
    }
    if (l.bombBlocked) {
      ctx.fillStyle = "rgba(38,18,17,0.92)";
      ctx.fillRect(px + 20, hy + 38, pw - 40, 40);
      ctx.strokeStyle = C.fault; ctx.strokeRect(px + 20.5, hy + 38.5, pw - 41, 39);
      ctx.fillStyle = C.fault; ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText("ZIP-BOMB GUARD: Declared output > max_output_bytes limit (decode aborted)", px + 36, hy + 63);
    }
  }

  function drawMerkle() {
    const m = readMerkle();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MERKLE CAS  ·  LEAF #${m.leafSel} PROOF  ·  ROOT ${m.rootCrc}  ·  ${m.proofOk ? "VERIFIED" : "TAMPER DETECTED"}`, 16, 26);
    ctx.fillStyle = m.proofOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`peer=${m.peerRootCrc}   missing=${m.missingCount}   pinned=${m.pinnedCount}/8   alive=${m.aliveCount}/8   gc_reclaimed=${m.gcReclaimed}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, th = H - py - 96;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, th);
    ctx.strokeStyle = m.proofOk ? C.rule : C.fault; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, th - 1);

    const proofNodes = new Set(m.proofPath.map((p) => p.siblingNode));
    const pathSet = new Set([7 + m.leafSel]);
    let cur = 7 + m.leafSel;
    while (cur > 0) { cur = (cur - 1) >> 1; pathSet.add(cur); }

    const pos = [];
    const levels = [1, 2, 4, 8];
    let idx = 0;
    for (let lv = 0; lv < 4; lv++) {
      const cnt = levels[lv];
      const ly = py + 32 + lv * ((th - 64) / 3);
      for (let k = 0; k < cnt; k++) {
        pos[idx++] = { x: px + ((k + 0.5) / cnt) * pw, y: ly };
      }
    }

    for (let i = 0; i < 7; i++) {
      for (const ch of [i * 2 + 1, i * 2 + 2]) {
        const hi = pathSet.has(i) && pathSet.has(ch);
        ctx.strokeStyle = hi ? (m.proofOk ? C.signal : C.fault) : "#2a3136";
        ctx.lineWidth = hi ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(pos[i].x, pos[i].y); ctx.lineTo(pos[ch].x, pos[ch].y); ctx.stroke();
      }
    }
    ctx.lineWidth = 1;

    for (let i = 0; i < 15; i++) {
      const isLeaf = i >= 7;
      const lf = isLeaf ? m.leaves[i - 7] : null;
      const nw = isLeaf ? Math.min(82, pw / 9.2) : 92, nh = 34;
      const x = pos[i].x - nw * 0.5, y = pos[i].y - nh * 0.5;
      const onPath = pathSet.has(i);
      const isSib = proofNodes.has(i);
      ctx.fillStyle = isLeaf && !lf.alive ? "#111315" : onPath ? "#281711" : isSib ? "#122129" : C.raised;
      ctx.fillRect(x, y, nw, nh);
      ctx.strokeStyle = isLeaf && lf.diff === 2 ? C.fault : isLeaf && lf.diff === 1 ? C.warn : onPath ? C.signal : isSib ? C.info : C.rule;
      ctx.strokeRect(x + 0.5, y + 0.5, nw - 1, nh - 1);
      ctx.fillStyle = isLeaf && !lf.alive ? C.muted : C.ink; ctx.font = MONO_SM;
      const lbl = isLeaf ? `L${i - 7}${lf.pinned ? "*" : ""}${lf.alive ? "" : " gc"}` : i === 0 ? "ROOT" : `N${i}`;
      ctx.fillText(lbl, x + 6, y + 13);
      ctx.fillStyle = onPath ? C.signal : isSib ? C.info : C.muted;
      ctx.fillText(m.nodeTags[i].slice(0, 8), x + 6, y + 27);
    }

    const by = py + th + 10;
    ctx.fillStyle = C.face; ctx.fillRect(px, by, pw, 54);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, by + 0.5, pw - 1, 53);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    const ptxt = m.proofPath.map((p) => `[L${p.level} sib=N${p.siblingNode}(${p.direction}) ${p.tag}]`).join("  ->  ");
    ctx.fillText(`PROOF PATH: ${ptxt}`, px + 12, by + 22);
    ctx.fillStyle = C.muted;
    ctx.fillText(`* = pinned   yellow border = missing on peer (${m.drift})   red border = mutated leaf`, px + 12, by + 42);
  }

  function drawPatch() {
    const p = readPatch();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PATCH DIFF  ·  ${p.magic} (${p.preset})  ·  ${p.opCount} OPS (${p.savingsPct}% SAVED)  ·  ${p.conflicts ? "CONFLICT" : "AUTO-MERGE OK"}`, 16, 26);
    ctx.fillStyle = p.crcOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`copy=${p.copyOps}   insert=${p.insertOps}   out=${p.outBytes}B   hunks=${p.hunkCount} (+${p.addLines} -${p.delLines} conf=${p.conflicts})   crc32c=${p.crcOk ? "OK" : "TAMPER"}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph = H - py - 32;
    const showSplit = p.viewMode === "split";
    const opsH = showSplit ? Math.floor(ph * 0.44) : ph;

    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, opsH);
    ctx.strokeStyle = p.crcOk ? C.rule : C.fault; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, opsH - 1);
    ctx.fillStyle = C.raised; ctx.fillRect(px + 1, py + 1, pw - 2, 24);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText(`BPD1 BINARY DELTA STREAM  (magic=0x42504431  crc32c=${p.crc})`, px + 12, py + 17);

    const rowH = Math.min(28, (opsH - 34) / Math.max(1, p.ops.length));
    for (let i = 0; i < p.ops.length; i++) {
      const o = p.ops[i];
      const ry = py + 30 + i * rowH;
      ctx.fillStyle = o.kind === "COPY" ? "rgba(156,203,219,0.14)" : "rgba(155,216,178,0.14)";
      ctx.fillRect(px + 6, ry, pw - 12, rowH - 3);
      ctx.fillStyle = o.kind === "COPY" ? C.info : C.ok;
      ctx.fillText(`#${i} ${o.kind.padEnd(6, " ")}   src_off=${String(o.srcOff).padStart(4, " ")}   len=${String(o.len).padStart(3, " ")}B   tag=${o.tag}`, px + 14, ry + rowH * 0.62);
      const bw = Math.min(220, Math.floor((o.len / Math.max(1, p.outBytes)) * 320));
      ctx.fillStyle = o.kind === "COPY" ? C.info : C.signal;
      ctx.fillRect(px + pw - 240, ry + 5, Math.max(6, bw), Math.max(6, rowH - 13));
    }

    if (showSplit) {
      const hy = py + opsH + 10, hh = ph - opsH - 10;
      ctx.fillStyle = C.face; ctx.fillRect(px, hy, pw, hh);
      ctx.strokeStyle = p.conflicts ? C.warn : C.rule; ctx.strokeRect(px + 0.5, hy + 0.5, pw - 1, hh - 1);
      ctx.fillStyle = C.raised; ctx.fillRect(px + 1, hy + 1, pw - 2, 24);
      ctx.fillStyle = C.ink;
      ctx.fillText(`MYERS UNIFIED DIFF & 3-WAY MERGE  (${p.conflicts ? "CONFLICT MARKERS" : "CLEAN"})`, px + 12, hy + 17);
      const hRow = Math.min(28, (hh - 34) / Math.max(1, p.hunks.length));
      for (let i = 0; i < p.hunks.length; i++) {
        const hk = p.hunks[i];
        const ry = hy + 30 + i * hRow;
        if (hk.kind === "ADD") { ctx.fillStyle = "rgba(155,216,178,0.12)"; ctx.fillRect(px + 6, ry, pw - 12, hRow - 2); }
        else if (hk.kind === "DEL") { ctx.fillStyle = "rgba(255,129,118,0.14)"; ctx.fillRect(px + 6, ry, pw - 12, hRow - 2); }
        else if (hk.kind === "CONFLICT") { ctx.fillStyle = "rgba(246,203,115,0.18)"; ctx.fillRect(px + 6, ry, pw - 12, hRow - 2); }
        ctx.fillStyle = hk.kind === "ADD" ? C.ok : hk.kind === "DEL" ? C.fault : hk.kind === "CONFLICT" ? C.warn : C.sec;
        ctx.fillText(`${String(hk.oldLine || "-").padStart(2, " ")}:${String(hk.newLine || "-").padStart(2, " ")}  ${hk.text}`, px + 14, ry + hRow * 0.65);
      }
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawCrypto();
    else if (mode === 1) drawCompress();
    else if (mode === 2) drawMerkle();
    else drawPatch();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    bindSel("ctl-c-algo", "c_algo");
    bindSel("ctl-c-var", "c_variant");
    $("btn-c-enc").addEventListener("click", () => dispatch("c_enc"));
    $("btn-c-tmp").addEventListener("click", () => dispatch("c_tamper"));
    $("btn-c-mal").addEventListener("click", () => dispatch("c_malformed"));

    bindSel("ctl-l-codec", "l_codec");
    bindSel("ctl-l-corp", "l_corpus");
    bind("ctl-l-lvl", "l_level");
    $("btn-l-tmp").addEventListener("click", () => dispatch("l_tamper"));
    $("btn-l-bomb").addEventListener("click", () => dispatch("l_bomb"));

    bind("ctl-m-leaf", "m_leaf");
    bindSel("ctl-m-drift", "m_drift");
    $("btn-m-mut").addEventListener("click", () => dispatch("m_mutate"));
    $("btn-m-pin").addEventListener("click", () => dispatch("m_pin"));
    $("btn-m-gc").addEventListener("click", () => dispatch("m_gc"));
    $("btn-m-rst").addEventListener("click", () => dispatch("m_restore"));

    bindSel("ctl-p-preset", "p_preset");
    $("btn-p-mrg").addEventListener("click", () => dispatch("p_merge"));
    $("btn-p-tmp").addEventListener("click", () => dispatch("p_tamper"));
    $("btn-p-view").addEventListener("click", () => dispatch("p_view"));

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("vault_cas_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      attachWasm(bytes);
      const urlMode = new URLSearchParams(window.location.search).get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
