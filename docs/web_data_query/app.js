(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["fulltext_bm25", "btree_mvcc", "sql_engine", "json_query"];
  const MODE_TITLES = ["Fulltext BM25", "B+Tree MVCC", "SQL Engine", "JSON Query"];
  const FT_QUERIES = ["index query", "btree mvcc", "crc wal", "the indexing", "sql queries", "json and index"];
  const FT_TERMS = ["index", "query", "btree", "wal", "mvcc", "crc", "sql", "json", "the", "and", "indexing", "queries"];
  const FT_DOCS = [
    { title: "Inverted Index & Query Planner", snippet: "Builds the inverted index and routes each query with BM25F title weights." },
    { title: "B+Tree MVCC Page Format", snippet: "Stores btree pages with mvcc version chains and an index header." },
    { title: "WAL Checksums & CRC32C", snippet: "Guards every wal frame with Castagnoli crc checks and recovery." },
    { title: "Indexing Pipelines & Stemmers", snippet: "Normalizes indexing tokens and the json sidecar metadata." },
    { title: "SQL Execution & Queries", snippet: "Plans sql joins and filters queries with safe null guards." },
    { title: "JSON Path & Diff Engine", snippet: "Evaluates json path expressions with index lookup and query diff." },
    { title: "MVCC Snapshot GC & WAL", snippet: "Reclaims stale mvcc rows after the wal checkpoint and crc pass." },
    { title: "Hybrid SQL + JSON Index", snippet: "Unifies sql predicates, json fields, btree keys, and index scans." },
  ];
  const SQL_PRESETS = [
    { label: "INNER JOIN users + depts", sql: "SELECT u.id, d.id, u.score, d.budget FROM users u INNER JOIN depts d ON u.dept = d.id", cols: ["user_id", "dept_id", "score", "budget"] },
    { label: "LEFT JOIN users + depts", sql: "SELECT u.id, d.id, u.score, d.budget FROM users u LEFT JOIN depts d ON u.dept = d.id", cols: ["user_id", "dept_id", "score", "budget"] },
    { label: "GROUP BY dept HAVING cnt >= 2", sql: "SELECT dept_id, COUNT(*), SUM(score), budget FROM users GROUP BY dept_id HAVING COUNT(*) >= 2", cols: ["dept_id", "cnt", "sum_score", "budget"] },
    { label: "SAFE DIV (budget / score)", sql: "SELECT u.id, u.score, d.budget, d.budget / u.score FROM users u INNER JOIN depts d ON u.dept = d.id", cols: ["user_id", "score", "budget", "ratio"] },
    { label: "LIKE 'eng%' + NULL filter", sql: "SELECT u.id, u.dept, u.score, u.active FROM users u WHERE region LIKE 'eng%' AND score IS NOT NULL", cols: ["user_id", "dept_id", "score", "active"] },
    { label: "SELECT * WHERE score >= 100", sql: "SELECT u.id, u.dept, u.score, u.active FROM users u WHERE u.score >= 100", cols: ["user_id", "dept_id", "score", "active"] },
  ];
  const JSON_FILTERS = ["$", "$.runtime.*", "$.secrets.*", ".[] | select(.changed)", "$.metrics"];
  const JSON_VARIANTS = ["rollout_v2", "secret_rotate", "rollback_v1"];
  const JSON_KEYS = [
    { key: "service", secret: false },
    { key: "version", secret: false },
    { key: "region", secret: false },
    { key: "replicas", secret: false },
    { key: "latency_ms", secret: false },
    { key: "api_key", secret: true },
    { key: "token", secret: true },
    { key: "auth_secret", secret: true },
    { key: "status", secret: false },
    { key: "tier", secret: false },
  ];
  const DIFF_LABELS = ["SAME", "ADDED", "REMOVED", "CHANGED", "SKIP"];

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
    f_query: 0, query: 0,
    f_stem: 1, stem: 1,
    f_stop: 2, stopword: 2, stopwords: 2,
    f_k1: 3, k1: 3,
    f_b: 4, b: 4,
    b_key: 5, ins_key: 5, key: 5,
    b_lo: 6, lo: 6, range_lo: 6,
    b_hi: 7, hi: 7, range_hi: 7,
    b_prefix: 8, prefix: 8,
    b_snap: 9, snap: 9, snapshot: 9,
    b_tamper: 10, tamper: 10,
    s_preset: 11, preset: 11, sql_preset: 11,
    s_order: 12, order: 12, order_desc: 12,
    s_limit: 13, limit: 13,
    s_div0: 14, div0_guard: 14,
    s_null: 15, null_safe: 15,
    j_filter: 16, filter: 16, json_filter: 16,
    j_redact: 17, redact: 17,
    j_variant: 18, variant: 18,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    F_QUERY: 4, F_STEM: 5, F_STOP: 6, F_K1: 7, F_B: 8, F_HITS: 9, F_TERMS: 10, F_AVGDL: 11, F_TOP: 12,
    B_COUNT: 16, B_TX: 17, B_SNAP: 18, B_LO: 19, B_HI: 20, B_PREFIX: 21, B_KEY: 22, B_TAMPER: 23,
    B_LIVE: 24, B_RHITS: 25, B_HEIGHT: 26, B_NODES: 27, B_LEAVES: 28, B_GC: 29, B_CRC_OK: 30, B_BAD_IDX: 31,
    S_PRESET: 32, S_ORDER: 33, S_LIMIT: 34, S_DIV0_G: 35, S_NULL_S: 36,
    S_OUT_N: 37, S_SCAN_N: 38, S_JOIN_N: 39, S_FILT_N: 40, S_GRP_N: 41, S_DIV0_H: 42, S_NULL_H: 43, S_LIKE_H: 44,
    J_FILTER: 46, J_REDACT: 47, J_VARIANT: 48, J_ADDED: 49, J_REMOVED: 50, J_CHANGED: 51, J_REDACTED: 52, J_MATCHED: 53,
    MCP_CMDS: 54, MCP_CODE: 55, MCP_OP: 56, CLICKS: 57,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Fulltext BM25, B+Tree MVCC, SQL Engine, and JSON Query.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (fulltext_bm25|btree_mvcc|sql_engine|json_query or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "btree_insert", description: "Insert a versioned key into the MVCC B+Tree.", inputSchema: { type: "object", properties: { key: { type: "number" } }, required: ["key"] } },
    { name: "btree_gc", description: "Reclaim dead MVCC rows older than snapshot tx.", inputSchema: { type: "object", properties: {} } },
    { name: "sql_run", description: "Run a preset SQL query (0..5).", inputSchema: { type: "object", properties: { preset: { type: "number" } }, required: ["preset"] } },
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

  function decodeMatchedTerms(mask) {
    const terms = [];
    for (let i = 0; i < FT_TERMS.length; i++) {
      if ((mask & (1 << i)) !== 0) terms.push(FT_TERMS[i]);
    }
    return terms;
  }

  function jsonValText(k, v, redacted) {
    if (v === 0) return "—";
    if (redacted) return "[REDACTED]";
    if (k === 0) return '"core-api"';
    if (k === 1) return `"v${v}.0"`;
    if (k === 2) return v === 1 ? '"us-east"' : '"us-west"';
    if (k === 3) return String(v);
    if (k === 4) return `${v}ms`;
    if (k === 5) return `"k_${v}x9"`;
    if (k === 6) return `"t_${v}q4"`;
    if (k === 7) return `"s_${v}z7"`;
    if (k === 8) return v === 1 ? '"ok"' : '"rotate"';
    return v === 1 ? '"std"' : '"pro"';
  }

  function readFulltext() {
    const t = tel();
    const scores = new Float32Array(memory.buffer, wasm.get_f_scores_ptr(), 8);
    const order = new Uint32Array(memory.buffer, wasm.get_f_order_ptr(), 8);
    const masks = new Uint32Array(memory.buffer, wasm.get_f_mask_ptr(), 8);
    const thits = new Uint32Array(memory.buffer, wasm.get_f_thit_ptr(), 8);
    const dlens = new Uint32Array(memory.buffer, wasm.get_f_dlen_ptr(), 8);
    const q = Math.round(t[TEL.F_QUERY]);
    const hits = [];
    for (let r = 0; r < 8; r++) {
      const idx = order[r];
      const sc = +scores[idx].toFixed(3);
      if (sc > 0.001) {
        hits.push({
          docId: idx,
          title: FT_DOCS[idx].title,
          snippet: FT_DOCS[idx].snippet,
          score: sc,
          titleHit: thits[idx] === 1,
          docLen: dlens[idx],
          matchedTerms: decodeMatchedTerms(masks[idx]),
        });
      }
    }
    return {
      queryId: q,
      query: FT_QUERIES[q] || FT_QUERIES[0],
      stem: t[TEL.F_STEM] > 0.5,
      stopwords: t[TEL.F_STOP] > 0.5,
      k1: +t[TEL.F_K1].toFixed(2),
      b: +t[TEL.F_B].toFixed(2),
      docCount: 8,
      activeTerms: Math.round(t[TEL.F_TERMS]),
      avgdl: +t[TEL.F_AVGDL].toFixed(2),
      hitCount: Math.round(t[TEL.F_HITS]),
      topScore: +t[TEL.F_TOP].toFixed(3),
      hits,
    };
  }

  function readBtree() {
    const t = tel();
    const count = Math.round(t[TEL.B_COUNT]);
    const live = Math.round(t[TEL.B_LIVE]);
    const raw = new Uint32Array(memory.buffer, wasm.get_b_rows_ptr(), 24 * 6);
    const leafRaw = new Uint32Array(memory.buffer, wasm.get_b_leaf_ptr(), live);
    const rows = [];
    for (let i = 0; i < count; i++) {
      const b = i * 6;
      const flags = raw[b + 5];
      rows.push({
        key: raw[b],
        val: raw[b + 1],
        txMin: raw[b + 2],
        txMax: raw[b + 3],
        crc: hex32(raw[b + 4]),
        visible: (flags & 1) !== 0,
        inRange: (flags & 2) !== 0,
        crcBad: (flags & 4) !== 0,
      });
    }
    return {
      rowCount: count,
      liveCount: live,
      curTx: Math.round(t[TEL.B_TX]),
      snapTx: Math.round(t[TEL.B_SNAP]),
      rangeLo: Math.round(t[TEL.B_LO]),
      rangeHi: Math.round(t[TEL.B_HI]),
      prefix: Math.round(t[TEL.B_PREFIX]),
      targetKey: Math.round(t[TEL.B_KEY]),
      rangeHits: Math.round(t[TEL.B_RHITS]),
      height: Math.round(t[TEL.B_HEIGHT]),
      nodes: Math.round(t[TEL.B_NODES]),
      leaves: Math.round(t[TEL.B_LEAVES]),
      gcReclaimed: Math.round(t[TEL.B_GC]),
      tamper: t[TEL.B_TAMPER] > 0.5,
      crcOk: t[TEL.B_CRC_OK] > 0.5,
      badIdx: Math.round(t[TEL.B_BAD_IDX]),
      leafKeys: Array.from(leafRaw),
      rows,
    };
  }

  function readSql() {
    const t = tel();
    const preset = Math.round(t[TEL.S_PRESET]);
    const outN = Math.round(t[TEL.S_OUT_N]);
    const raw = new Int32Array(memory.buffer, wasm.get_s_out_ptr(), 12 * 5);
    const meta = SQL_PRESETS[preset] || SQL_PRESETS[0];
    const rows = [];
    for (let i = 0; i < outN; i++) {
      const b = i * 5;
      const flags = raw[b + 4];
      rows.push({
        c0: raw[b],
        c1: raw[b + 1],
        c2: raw[b + 2],
        c3: raw[b + 3],
        nullVal: (flags & 1) !== 0,
        div0Guarded: (flags & 2) !== 0,
        leftNull: (flags & 4) !== 0,
        likeHit: (flags & 8) !== 0,
      });
    }
    return {
      preset,
      label: meta.label,
      sql: meta.sql,
      cols: meta.cols,
      orderDesc: t[TEL.S_ORDER] > 0.5,
      limit: Math.round(t[TEL.S_LIMIT]),
      div0Guard: t[TEL.S_DIV0_G] > 0.5,
      nullSafe: t[TEL.S_NULL_S] > 0.5,
      plan: {
        scanRows: Math.round(t[TEL.S_SCAN_N]),
        joinRows: Math.round(t[TEL.S_JOIN_N]),
        filterRows: Math.round(t[TEL.S_FILT_N]),
        groupRows: Math.round(t[TEL.S_GRP_N]),
        outRows: outN,
      },
      guards: {
        div0Hits: Math.round(t[TEL.S_DIV0_H]),
        nullHits: Math.round(t[TEL.S_NULL_H]),
        likeHits: Math.round(t[TEL.S_LIKE_H]),
      },
      rows,
    };
  }

  function readJson() {
    const t = tel();
    const filt = Math.round(t[TEL.J_FILTER]);
    const variant = Math.round(t[TEL.J_VARIANT]);
    const left = new Uint32Array(memory.buffer, wasm.get_j_left_ptr(), 10);
    const right = new Uint32Array(memory.buffer, wasm.get_j_right_ptr(), 10);
    const diff = new Uint32Array(memory.buffer, wasm.get_j_diff_ptr(), 10);
    const red = new Uint32Array(memory.buffer, wasm.get_j_redact_ptr(), 10);
    const entries = [];
    for (let k = 0; k < 10; k++) {
      const cls = diff[k];
      if (cls === 4) continue;
      entries.push({
        key: JSON_KEYS[k].key,
        secret: JSON_KEYS[k].secret,
        redacted: red[k] === 1,
        diffCode: cls,
        diffName: DIFF_LABELS[cls] || "SAME",
        leftText: jsonValText(k, left[k], red[k] === 1),
        rightText: jsonValText(k, right[k], red[k] === 1),
      });
    }
    return {
      filterId: filt,
      filter: JSON_FILTERS[filt] || "$",
      redact: t[TEL.J_REDACT] > 0.5,
      variantId: variant,
      variant: JSON_VARIANTS[variant] || "rollout_v2",
      added: Math.round(t[TEL.J_ADDED]),
      removed: Math.round(t[TEL.J_REMOVED]),
      changed: Math.round(t[TEL.J_CHANGED]),
      redactedCount: Math.round(t[TEL.J_REDACTED]),
      matchedCount: Math.round(t[TEL.J_MATCHED]),
      crc: hex32(wasm.get_j_crc()),
      entries,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "fulltext_bm25",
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
      fulltext: readFulltext(),
      btree: readBtree(),
      sql: readSql(),
      json: readJson(),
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
    else if (action === "reset") wasm.init_studio(4801);
    else if (action === "f_stem") wasm.set_param(1, t[TEL.F_STEM] > 0.5 ? 0 : 1);
    else if (action === "f_stop") wasm.set_param(2, t[TEL.F_STOP] > 0.5 ? 0 : 1);
    else if (action === "btree_insert") wasm.btree_insert(payload === undefined ? Math.round(t[TEL.B_KEY]) : Number(payload));
    else if (action === "btree_delete") wasm.btree_delete(payload === undefined ? Math.round(t[TEL.B_KEY]) : Number(payload));
    else if (action === "btree_gc") wasm.btree_gc();
    else if (action === "b_tamper") wasm.btree_toggle_tamper();
    else if (action === "s_order") wasm.set_param(12, t[TEL.S_ORDER] > 0.5 ? 0 : 1);
    else if (action === "s_div0") wasm.set_param(14, t[TEL.S_DIV0_G] > 0.5 ? 0 : 1);
    else if (action === "s_null") wasm.set_param(15, t[TEL.S_NULL_S] > 0.5 ? 0 : 1);
    else if (action === "j_redact") wasm.set_param(17, t[TEL.J_REDACT] > 0.5 ? 0 : 1);
    else if (action === "j_variant") wasm.json_cycle_variant();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "data_query_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "btree_insert") {
        wasm.mcp_exec(8, Number(a.key || 27), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readBtree()) }] };
      } else if (name === "btree_gc") {
        wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readBtree()) }] };
      } else if (name === "sql_run") {
        wasm.mcp_exec(10, Number(a.preset || 0), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readSql()) }] };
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

    setText("k0-v", `${Math.round(t[TEL.F_HITS])} hits / ${t[TEL.F_TOP].toFixed(2)}`);
    setText("k1-v", `h=${Math.round(t[TEL.B_HEIGHT])} / ${t[TEL.B_CRC_OK] > 0.5 ? "CRC OK" : "BAD"}`);
    setText("k2-v", `${Math.round(t[TEL.S_OUT_N])} rows / d0=${Math.round(t[TEL.S_DIV0_H])}`);
    setText("k3-v", `+${Math.round(t[TEL.J_ADDED])} -${Math.round(t[TEL.J_REMOVED])} ~${Math.round(t[TEL.J_CHANGED])}`);

    setVal("ctl-f-query", Math.round(t[TEL.F_QUERY]));
    const fstem = t[TEL.F_STEM] > 0.5;
    setText("btn-f-stem", `Stem: ${fstem ? "ON" : "OFF"}`);
    toggleClass("btn-f-stem", "ok", fstem);
    const fstop = t[TEL.F_STOP] > 0.5;
    setText("btn-f-stop", `Stopwords: ${fstop ? "ON" : "OFF"}`);
    toggleClass("btn-f-stop", "ok", fstop);
    setText("v-f-k1", t[TEL.F_K1].toFixed(1)); setVal("ctl-f-k1", t[TEL.F_K1]);
    setText("v-f-b", t[TEL.F_B].toFixed(2)); setVal("ctl-f-b", t[TEL.F_B]);

    const btmp = t[TEL.B_TAMPER] > 0.5;
    setText("btn-b-tmp", `CRC32C Tamper: ${btmp ? "ON" : "OFF"}`);
    toggleClass("btn-b-tmp", "ok", !btmp);
    toggleClass("btn-b-tmp", "fault", btmp);
    setText("v-b-key", String(Math.round(t[TEL.B_KEY]))); setVal("ctl-b-key", Math.round(t[TEL.B_KEY]));
    const snapEl = $("ctl-b-snap");
    if (snapEl) snapEl.max = String(Math.max(1, Math.round(t[TEL.B_TX])));
    setText("v-b-snap", String(Math.round(t[TEL.B_SNAP]))); setVal("ctl-b-snap", Math.round(t[TEL.B_SNAP]));
    setText("v-b-lo", String(Math.round(t[TEL.B_LO]))); setVal("ctl-b-lo", Math.round(t[TEL.B_LO]));
    setText("v-b-hi", String(Math.round(t[TEL.B_HI]))); setVal("ctl-b-hi", Math.round(t[TEL.B_HI]));
    setText("v-b-pref", String(Math.round(t[TEL.B_PREFIX]))); setVal("ctl-b-pref", Math.round(t[TEL.B_PREFIX]));

    setVal("ctl-s-preset", Math.round(t[TEL.S_PRESET]));
    const sord = t[TEL.S_ORDER] > 0.5;
    setText("btn-s-ord", `Order: ${sord ? "DESC" : "ASC"}`);
    const sdiv = t[TEL.S_DIV0_G] > 0.5;
    setText("btn-s-div0", `Div-0 Guard: ${sdiv ? "ON" : "OFF"}`);
    toggleClass("btn-s-div0", "ok", sdiv);
    toggleClass("btn-s-div0", "fault", !sdiv);
    const snull = t[TEL.S_NULL_S] > 0.5;
    setText("btn-s-null", `NULL Safe: ${snull ? "ON" : "OFF"}`);
    toggleClass("btn-s-null", "ok", snull);
    toggleClass("btn-s-null", "fault", !snull);
    setText("v-s-lim", String(Math.round(t[TEL.S_LIMIT]))); setVal("ctl-s-lim", Math.round(t[TEL.S_LIMIT]));

    setVal("ctl-j-filt", Math.round(t[TEL.J_FILTER]));
    const jred = t[TEL.J_REDACT] > 0.5;
    setText("btn-j-red", `Redact Secrets: ${jred ? "ON" : "OFF"}`);
    toggleClass("btn-j-red", "ok", jred);
    toggleClass("btn-j-red", "fault", !jred);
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
    wasm.init_studio(4801);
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

  function drawHighlightedSnippet(text, terms, x, y, maxW) {
    const words = text.split(" ");
    const termSet = new Set(terms.map((s) => s.toLowerCase()));
    let cx = x;
    ctx.font = MONO_SM;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const clean = w.toLowerCase().replace(/[^a-z0-9]/g, "");
      const match = termSet.has(clean) || (termSet.has("index") && clean.startsWith("index")) || (termSet.has("query") && clean.startsWith("quer"));
      const tw = ctx.measureText(w).width;
      if (cx + tw > x + maxW) break;
      if (match) {
        ctx.fillStyle = "rgba(255,113,61,0.28)";
        ctx.fillRect(cx - 2, y - 10, tw + 4, 13);
        ctx.fillStyle = C.signal;
      } else {
        ctx.fillStyle = C.sec;
      }
      ctx.fillText(w, cx, y);
      cx += tw + 6;
    }
  }

  function drawFulltext() {
    const f = readFulltext();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`FULLTEXT BM25F  ·  QUERY "${f.query}"  ·  ${f.hitCount}/${f.docCount} HITS  ·  TOP ${f.topScore.toFixed(2)}`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`docs=${f.docCount}   terms=${f.activeTerms}   avgdl=${f.avgdl.toFixed(1)}   stem=${f.stem ? "ON" : "OFF"}   stopwords=${f.stopwords ? "ON" : "OFF"}   k1=${f.k1.toFixed(1)}   b=${f.b.toFixed(2)}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    const maxScore = Math.max(0.5, f.topScore);
    const maxRows = Math.min(6, Math.max(1, f.hits.length));
    const cardH = Math.min(72, Math.floor((H - py - 38) / maxRows) - 6);
    if (f.hits.length === 0) {
      ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, 80);
      ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, 79);
      ctx.fillStyle = C.muted; ctx.fillText("No documents matched active query terms.", px + 14, py + 44);
      return;
    }
    for (let i = 0; i < maxRows; i++) {
      const h = f.hits[i];
      const ry = py + i * (cardH + 6);
      ctx.fillStyle = C.face; ctx.fillRect(px, ry, pw, cardH);
      ctx.strokeStyle = i === 0 ? C.signal : C.rule; ctx.strokeRect(px + 0.5, ry + 0.5, pw - 1, cardH - 1);
      ctx.fillStyle = i === 0 ? C.signal : C.info;
      ctx.fillRect(px, ry, 4, cardH);

      const barW = Math.floor((h.score / maxScore) * Math.min(180, pw * 0.24));
      ctx.fillStyle = C.raised; ctx.fillRect(px + pw - 200, ry + 12, 184, 10);
      ctx.fillStyle = i === 0 ? C.signal : C.ok; ctx.fillRect(px + pw - 200, ry + 12, barW, 10);

      ctx.font = DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText(`#${i + 1} [D${h.docId}] ${h.title}`, px + 14, ry + 21);
      ctx.font = MONO_SM; ctx.fillStyle = C.ok;
      ctx.fillText(`score=${h.score.toFixed(3)}  dl=${h.docLen}${h.titleHit ? "  [TITLE]" : ""}`, px + pw - 200, ry + 38);
      drawHighlightedSnippet(h.snippet, h.matchedTerms, px + 14, ry + Math.min(cardH - 14, 48), pw - 230);
    }
  }

  function drawBtree() {
    const b = readBtree();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`B+TREE MVCC  ·  TX ${b.curTx} (SNAP ${b.snapTx})  ·  HEIGHT ${b.height}  ·  NODES ${b.nodes} (${b.leaves} LEAVES)`, 16, 26);
    ctx.fillStyle = b.crcOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`live=${b.liveCount}   versions=${b.rowCount}   range=[${b.rangeLo},${b.rangeHi}] hits=${b.rangeHits}   prefix=${b.prefix === 0 ? "ALL" : b.prefix + "x"}   gc=${b.gcReclaimed}   crc=${b.crcOk ? "OK" : "TAMPER"}`, 16, 44);

    // Top: visual B+Tree root + leaf pages
    const px = 16, py = 58, pw = W - 32, th = 148;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, th);
    ctx.strokeStyle = b.crcOk ? C.rule : C.fault; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, th - 1);
    const leafChunks = [];
    for (let i = 0; i < b.leafKeys.length; i += 4) leafChunks.push(b.leafKeys.slice(i, i + 4));
    if (leafChunks.length === 0) leafChunks.push([]);
    const rw = Math.min(360, pw - 40), rx = px + (pw - rw) * 0.5, ry = py + 16;
    if (b.height >= 2) {
      ctx.fillStyle = C.raised; ctx.fillRect(rx, ry, rw, 28);
      ctx.strokeStyle = C.signal; ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, 27);
      const pivots = leafChunks.slice(1).map((c) => c[0]).join(" | ") || "root";
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(`ROOT INTERNAL: [${pivots}]`, rx + 12, ry + 18);
    }
    const gap = 10, lw = Math.min(200, (pw - 24 - gap * (leafChunks.length - 1)) / leafChunks.length);
    const startX = px + (pw - (lw * leafChunks.length + gap * (leafChunks.length - 1))) * 0.5;
    const ly = b.height >= 2 ? py + 84 : py + 56;
    for (let c = 0; c < leafChunks.length; c++) {
      const lx = startX + c * (lw + gap);
      if (b.height >= 2) {
        ctx.strokeStyle = C.edge; ctx.beginPath();
        ctx.moveTo(px + pw * 0.5, ry + 28); ctx.lineTo(lx + lw * 0.5, ly); ctx.stroke();
      }
      ctx.fillStyle = C.bed; ctx.fillRect(lx, ly, lw, 42);
      ctx.strokeStyle = C.info; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, 41);
      ctx.fillStyle = C.info; ctx.font = MONO_SM;
      ctx.fillText(`LEAF ${c}`, lx + 8, ly + 15);
      ctx.fillStyle = C.ink;
      ctx.fillText(leafChunks[c].length ? leafChunks[c].join(" · ") : "(empty)", lx + 8, ly + 33);
    }

    // Bottom: MVCC versioned rows table
    const ty = py + th + 12, bh = H - ty - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, ty, pw, bh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, ty + 0.5, pw - 1, bh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("MVCC VERSION LOG  (KEY  ·  VAL  ·  TX_MIN..TX_MAX  ·  STATUS  ·  CRC32C)", px + 12, ty + 18);
    const maxR = Math.min(10, b.rows.length);
    const rowH = Math.min(24, (bh - 34) / Math.max(1, maxR));
    for (let i = 0; i < maxR; i++) {
      const r = b.rows[i];
      const y = ty + 28 + i * rowH;
      if (r.crcBad) { ctx.fillStyle = "rgba(255,129,118,0.22)"; ctx.fillRect(px + 6, y, pw - 12, rowH - 2); }
      else if (r.visible && r.inRange) { ctx.fillStyle = "rgba(155,216,178,0.12)"; ctx.fillRect(px + 6, y, pw - 12, rowH - 2); }
      ctx.strokeStyle = r.crcBad ? C.fault : r.visible ? "#25382c" : "#1c2024";
      ctx.strokeRect(px + 6.5, y + 0.5, pw - 13, rowH - 3);
      ctx.fillStyle = r.crcBad ? C.fault : r.visible ? C.ok : C.muted;
      const st = r.crcBad ? "CRC_BAD" : r.visible ? (r.inRange ? "VIS+RNG" : "VISIBLE") : "OLD/DEAD";
      ctx.fillText(`k=${r.key}   v=${r.val}   tx=[${r.txMin}..${r.txMax || "inf"}]   ${st}`, px + 14, y + rowH * 0.68);
      ctx.fillStyle = r.crcBad ? C.fault : C.muted;
      ctx.fillText(r.crc, px + pw - 96, y + rowH * 0.68);
    }
  }

  function drawSql() {
    const s = readSql();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SQL ENGINE  ·  ${s.label}  ·  ${s.orderDesc ? "DESC" : "ASC"}  ·  LIMIT ${s.limit}`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(s.sql.slice(0, 108), 16, 44);

    // Logical plan pipeline strip
    const px = 16, py = 58, pw = W - 32;
    const stages = [
      ["SCAN", s.plan.scanRows, C.info],
      ["JOIN", s.plan.joinRows, C.ok],
      ["FILTER", s.plan.filterRows, C.warn],
      ["GROUP", s.plan.groupRows, C.signal],
      ["OUT", s.plan.outRows, C.ok],
    ];
    const sw = (pw - 32) / 5;
    for (let i = 0; i < 5; i++) {
      const sx = px + i * (sw + 8);
      ctx.fillStyle = C.face; ctx.fillRect(sx, py, sw, 48);
      ctx.strokeStyle = stages[i][2]; ctx.strokeRect(sx + 0.5, py + 0.5, sw - 1, 47);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(stages[i][0], sx + 10, py + 18);
      ctx.fillStyle = stages[i][2]; ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillText(`${stages[i][1]} rows`, sx + 10, py + 39);
    }

    // Guard counters strip
    ctx.fillStyle = C.face; ctx.fillRect(px, py + 58, pw, 28);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 58.5, pw - 1, 27);
    ctx.font = MONO_SM;
    ctx.fillStyle = s.guards.div0Hits > 0 ? C.warn : C.ok;
    ctx.fillText(`div0_guard=${s.div0Guard ? "ON" : "OFF"} (hits=${s.guards.div0Hits})`, px + 12, py + 76);
    ctx.fillStyle = s.guards.nullHits > 0 ? C.info : C.muted;
    ctx.fillText(`null_safe=${s.nullSafe ? "ON" : "OFF"} (hits=${s.guards.nullHits})`, px + 240, py + 76);
    ctx.fillStyle = s.guards.likeHits > 0 ? C.ok : C.muted;
    ctx.fillText(`like_hits=${s.guards.likeHits}`, px + 470, py + 76);

    // Result grid
    const ty = py + 98, th = H - ty - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, ty, pw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, ty + 0.5, pw - 1, th - 1);
    const cw = pw / 4;
    ctx.fillStyle = C.raised; ctx.fillRect(px + 1, ty + 1, pw - 2, 26);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    for (let c = 0; c < 4; c++) ctx.fillText(s.cols[c].toUpperCase(), px + c * cw + 14, ty + 18);
    const rowH = Math.min(34, (th - 34) / Math.max(1, s.rows.length));
    for (let i = 0; i < s.rows.length; i++) {
      const r = s.rows[i];
      const ry = ty + 30 + i * rowH;
      if (r.div0Guarded) { ctx.fillStyle = "rgba(246,203,115,0.14)"; ctx.fillRect(px + 4, ry, pw - 8, rowH - 2); }
      else if (r.leftNull) { ctx.fillStyle = "rgba(156,203,219,0.12)"; ctx.fillRect(px + 4, ry, pw - 8, rowH - 2); }
      ctx.strokeStyle = "#1f2428"; ctx.strokeRect(px + 4.5, ry + 0.5, pw - 9, rowH - 3);
      const vals = [
        String(r.c0),
        r.leftNull ? "NULL" : String(r.c1),
        r.nullVal && !s.nullSafe ? "NULL" : String(r.c2),
        r.div0Guarded ? (s.div0Guard ? "NULL [DIV0]" : "ERR_DIV0") : r.leftNull ? "NULL" : String(r.c3),
      ];
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = vals[c].includes("ERR") ? C.fault : vals[c].includes("NULL") ? C.warn : C.sec;
        ctx.fillText(vals[c], px + c * cw + 14, ry + rowH * 0.65);
      }
    }
  }

  function drawJson() {
    const j = readJson();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`JSON QUERY  ·  FILTER "${j.filter}"  ·  SNAPSHOT ${j.variant}  ·  ${j.redact ? "REDACT ON" : "RAW"}`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`matched=${j.matchedCount}   added=${j.added}   removed=${j.removed}   changed=${j.changed}   redacted=${j.redactedCount}   crc32c=${j.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, th = H - py - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, th - 1);

    ctx.fillStyle = C.raised; ctx.fillRect(px + 1, py + 1, pw - 2, 26);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText("KEY", px + 14, py + 18);
    ctx.fillText("BASELINE (LEFT)", px + Math.floor(pw * 0.25), py + 18);
    ctx.fillText("TARGET (RIGHT)", px + Math.floor(pw * 0.54), py + 18);
    ctx.fillText("DIFF STATUS", px + Math.floor(pw * 0.82), py + 18);

    if (j.entries.length === 0) {
      ctx.fillStyle = C.muted;
      ctx.fillText("No fields matched the active JSONPath / jq-lite filter.", px + 14, py + 58);
      return;
    }
    const rowH = Math.min(34, (th - 34) / Math.max(1, j.entries.length));
    for (let i = 0; i < j.entries.length; i++) {
      const e = j.entries[i];
      const ry = py + 30 + i * rowH;
      const col = e.diffCode === 1 ? C.ok : e.diffCode === 2 ? C.fault : e.diffCode === 3 ? C.warn : C.muted;
      if (e.diffCode !== 0) {
        ctx.fillStyle = e.diffCode === 1 ? "rgba(155,216,178,0.12)" : e.diffCode === 2 ? "rgba(255,129,118,0.14)" : "rgba(246,203,115,0.12)";
        ctx.fillRect(px + 4, ry, pw - 8, rowH - 2);
      }
      ctx.strokeStyle = "#1f2428"; ctx.strokeRect(px + 4.5, ry + 0.5, pw - 9, rowH - 3);
      ctx.fillStyle = e.secret ? C.signal : C.ink;
      ctx.fillText(e.key + (e.secret ? " *" : ""), px + 14, ry + rowH * 0.65);
      ctx.fillStyle = e.redacted ? C.info : C.sec;
      ctx.fillText(e.leftText, px + Math.floor(pw * 0.25), ry + rowH * 0.65);
      ctx.fillText(e.rightText, px + Math.floor(pw * 0.54), ry + rowH * 0.65);
      ctx.fillStyle = col;
      ctx.fillText(e.diffName, px + Math.floor(pw * 0.82), ry + rowH * 0.65);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawFulltext();
    else if (mode === 1) drawBtree();
    else if (mode === 2) drawSql();
    else drawJson();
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

    bindSel("ctl-f-query", "f_query");
    $("btn-f-stem").addEventListener("click", () => dispatch("f_stem"));
    $("btn-f-stop").addEventListener("click", () => dispatch("f_stop"));
    bind("ctl-f-k1", "f_k1");
    bind("ctl-f-b", "f_b");

    $("btn-b-ins").addEventListener("click", () => dispatch("btree_insert"));
    $("btn-b-del").addEventListener("click", () => dispatch("btree_delete"));
    $("btn-b-gc").addEventListener("click", () => dispatch("btree_gc"));
    $("btn-b-tmp").addEventListener("click", () => dispatch("b_tamper"));
    bind("ctl-b-key", "b_key");
    bind("ctl-b-snap", "b_snap");
    bind("ctl-b-lo", "b_lo");
    bind("ctl-b-hi", "b_hi");
    bind("ctl-b-pref", "b_prefix");

    bindSel("ctl-s-preset", "s_preset");
    $("btn-s-ord").addEventListener("click", () => dispatch("s_order"));
    $("btn-s-div0").addEventListener("click", () => dispatch("s_div0"));
    $("btn-s-null").addEventListener("click", () => dispatch("s_null"));
    bind("ctl-s-lim", "s_limit");

    bindSel("ctl-j-filt", "j_filter");
    $("btn-j-red").addEventListener("click", () => dispatch("j_redact"));
    $("btn-j-var").addEventListener("click", () => dispatch("j_variant"));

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
      const resp = await fetch("data_query_studio.wasm");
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
