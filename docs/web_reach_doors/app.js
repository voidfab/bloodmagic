(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["pairing", "doors", "wake", "blobs"];
  const MODE_TITLES = ["PAIRING & CUSTODY", "DOORS & BACKPRESSURE", "WAKE & PRESENCE", "MERKLE BLOBS"];
  const ROLES = ["client", "brain", "agent_signer"];
  const INV_STATES = ["Active", "Redeemed", "Expired", "LockedOut", "Revoked"];
  const APP_STATES = ["Pending", "Approved", "Denied", "Expired", "LockedOut"];
  const KEY_STATES = ["Active", "Rotating", "Retired", "Revoked"];
  const P_ERRS = ["Ok", "WrongCode", "LockedOut", "Expired", "AlreadyRedeemed", "AttestRequired", "CodeUnverified", "Revoked"];
  const PEER_TAGS = ["peer-a", "peer-b", "peer-c", "peer-d"];
  const DOOR_KINDS = ["WebTransport", "WebRTC", "Relay"];
  const DOOR_CLOSE = {
    0: "Ok", 4101: "PeerSeatCap", 4102: "PoolExhausted", 4103: "InvalidOrigin",
    4104: "UnsupportedVersion", 4105: "DatagramCap", 4106: "WindowExhausted",
    4107: "Revoked", 4108: "InvalidFrame", 4109: "IdleTimeout",
  };
  const WAKE_STATUS = ["Idle", "Accepted", "ReplayDuplicate", "BelowFloor", "ClockSkew", "InvalidMac"];
  const PRES_STATES = ["Online", "Idle", "Sleeping", "Offline"];
  const MAC_PROFILES = ["All-Zero (Invalid)", "Unicast [REDACTED]", "Broadcast (Invalid)"];

  const OFF = {
    P_INV_STATE: 1024, P_INV_EXP: 1056, P_REQ_STATE: 1088, P_KEY_STATE: 1120,
    D_SEATS: 2048, D_WIN_INFLIGHT: 2112, D_WIN_EVENT: 2240, D_CLOSE_HIT: 2368,
    W_WOL_HDR: 4096, W_REPLAY_HIST: 4224, W_PRES_STATE: 4352, W_PRES_AGE: 4384, W_PRES_HB: 4416,
    B_CHUNK_ST: 6144, B_LEAF_H: 6208, B_NODE_H: 6272, B_PROOF_H: 6336, B_PROOF_SIDE: 6368, B_LRU_SLOTS: 6400,
  };

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, FRAMING_ONLY: 6, MCP_CMDS: 7, MCP_CODE: 8,
    P_PRESET: 16, P_ROLE: 17, P_ATTEST: 18, P_SENS: 19, P_MAX_ATT: 20, P_GRACE_S: 21, P_CLOCK_S: 22,
    P_INV_CNT: 23, P_INV_ACTIVE: 24, P_INV_REDEEMED: 25, P_INV_LOCKED: 26,
    P_REQ_CNT: 27, P_REQ_STATE: 28, P_REQ_VERIFIED: 29,
    P_KEY_CNT: 30, P_KEY_ACTIVE_GEN: 31, P_KEY_ROTATING: 32, P_KEY_REVOKED: 33, P_KEY_RETIRED: 34,
    P_LAST_ERR: 35, P_EVALS: 36,
    D_PRESET: 40, D_TRANSPORT: 41, D_MAX_SEATS: 42, D_PEER_CAP: 43, D_IDLE_TTL_S: 44,
    D_WIN_CAP: 45, D_PKT_BYTES: 46, D_ICE_LITE: 47, D_CLOCK_S: 48,
    D_ACTIVE_SEATS: 49, D_TOTAL_ACQ: 50, D_TOTAL_REL: 51, D_TOTAL_EXP: 52, D_TOTAL_EVICT: 53,
    D_REJ_PEER: 54, D_REJ_FULL: 55, D_INFLIGHT: 56, D_AVAIL_CRED: 57, D_STALL_CNT: 58,
    D_SENT_PKTS: 59, D_ACKED_B: 60, D_LAST_CLOSE: 61, D_HANDSHAKE_OK: 62, D_EVALS: 63,
    W_PRESET: 64, W_MAC_VALID: 65, W_SKEW_MS: 66, W_IDLE_S: 67, W_SLEEP_S: 68, W_OFFLINE_S: 69,
    W_CLOCK_S: 70, W_WOL_LEN: 71, W_WOL_BUILT: 72, W_HIGHEST_SEQ: 73, W_WIN_LO: 74, W_WIN_HI: 75,
    W_FLOOR_SEQ: 76, W_ACCEPTED: 77, W_REJECTED: 78, W_LAST_STATUS: 79,
    W_CNT_ONLINE: 80, W_CNT_IDLE: 81, W_CNT_SLEEP: 82, W_CNT_OFFLINE: 83, W_DELTAS: 84, W_HIST_LEN: 85, W_EVALS: 86,
    B_PRESET: 88, B_PACK_KB: 89, B_CHUNK_KB: 90, B_PROOF_IDX: 91, B_TAMPER: 92, B_LRU_CAP_KB: 93,
    B_CHUNK_CNT: 94, B_RX_CHUNKS: 95, B_DUP_CHUNKS: 96, B_REJ_CHUNKS: 97, B_COMPLETE: 98,
    B_NEXT_MISS_START: 99, B_NEXT_MISS_CNT: 100, B_ROOT_H0: 101, B_ROOT_H1: 102,
    B_PROOF_DEPTH: 103, B_PROOF_OK: 104, B_LRU_USED_KB: 105, B_LRU_ENTRIES: 106, B_LRU_EVICTIONS: 107,
    B_PACK_SEQ: 108, B_EVALS: 109,
  };

  const PARAM_IDS = {
    pairing_preset: 0, pairing_role: 1, pairing_attest: 2, pairing_sens: 3, pairing_max_att: 4, pairing_grace: 5,
    doors_preset: 10, doors_transport: 11, doors_max_seats: 12, doors_peer_cap: 13, doors_idle_ttl: 14,
    doors_win_cap: 15, doors_pkt_bytes: 16, doors_ice_lite: 17,
    wake_preset: 20, wake_mac_valid: 21, wake_skew_ms: 22, wake_idle_s: 23, wake_sleep_s: 24, wake_offline_s: 25,
    blobs_preset: 30, blobs_pack_kb: 31, blobs_chunk_kb: 32, blobs_proof_idx: 33, blobs_tamper: 34, blobs_lru_cap: 35,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Reach Doors snapshot with framing_only:true and [REDACTED] credentials.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (pairing|doors|wake|blobs or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "pairing_action", description: "Run pairing/custody action (1=mint, 2=redeem, 3=revoke_inv, 4=submit_req, 5=verify_code, 6=approve_deny, 7=rotate_key, 8=revoke_key, 9=retire_clock).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "doors_action", description: "Run doors/backpressure action (1=acquire, 2=reclaim_idle, 3=evict_peer, 4=release, 5=send_pkt, 6=ack_bytes).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "wake_action", description: "Run wake/presence action (1=build_wol, 2=send_seq, 3=replay_last, 4=ooo_stale_skew, 5=advance_floor, 6=heartbeat, 7=tick_presence).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "blobs_action", description: "Run merkle blobs action (1=transfer_next, 2=resume_all, 3=tamper_reject, 4=lru_put, 5=reset_transfer).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "step", description: "Advance studio frame clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
  ];

  let wasm = null;
  let memory = null;
  let basePtr = 0;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let edges = "square";
  let reducedMotion = false;

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 112); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readPairing() {
    const g = gU32();
    const icnt = g[G.P_INV_CNT];
    const invRaw = u32(OFF.P_INV_STATE, 8);
    const invExp = u32(OFF.P_INV_EXP, 8);
    const invites = [];
    for (let i = 0; i < icnt; i++) {
      const v = invRaw[i];
      invites.push({
        invite_id: `inv-${String(i + 1).padStart(2, "0")}`,
        state: INV_STATES[v & 7] || "Active",
        role: ROLES[(v >> 4) & 3] || "client",
        failed_attempts: (v >> 8) & 15,
        max_attempts: (v >> 12) & 15,
        attest_required: ((v >> 16) & 1) === 1,
        sensitive: ((v >> 17) & 1) === 1,
        expires_at_s: invExp[i],
        short_code: "[REDACTED]",
        secret_token: "[REDACTED]",
      });
    }
    const rcnt = g[G.P_REQ_CNT];
    const reqRaw = u32(OFF.P_REQ_STATE, 6);
    const requests = [];
    for (let i = 0; i < rcnt; i++) {
      const v = reqRaw[i];
      requests.push({
        req_id: `req-${String(i + 1).padStart(2, "0")}`,
        state: APP_STATES[v & 7] || "Pending",
        role: ROLES[(v >> 4) & 3] || "client",
        code_verified: ((v >> 8) & 1) === 1,
        failed_attempts: (v >> 12) & 15,
        attest_required: ((v >> 16) & 1) === 1,
        expected_code: "[REDACTED]",
      });
    }
    const kcnt = g[G.P_KEY_CNT];
    const keyRaw = u32(OFF.P_KEY_STATE, 8);
    const keys = [];
    for (let i = 0; i < kcnt; i++) {
      const v = keyRaw[i];
      keys.push({
        key_id: `custody-k${(v >> 4) & 255}`,
        generation: (v >> 4) & 255,
        state: KEY_STATES[v & 7] || "Active",
        grace_rem_s: (v >> 12) & 65535,
        nonce: "[REDACTED]",
      });
    }
    return {
      framing_only: true,
      preset: g[G.P_PRESET],
      role: g[G.P_ROLE], roleName: ROLES[g[G.P_ROLE]] || "client",
      peerAttested: g[G.P_ATTEST] !== 0,
      sensitiveGrant: g[G.P_SENS] !== 0,
      maxAttempts: g[G.P_MAX_ATT],
      graceSec: g[G.P_GRACE_S],
      clockSec: g[G.P_CLOCK_S],
      activeInvites: g[G.P_INV_ACTIVE],
      redeemedInvites: g[G.P_INV_REDEEMED],
      lockedInvites: g[G.P_INV_LOCKED],
      latestReqState: APP_STATES[g[G.P_REQ_STATE]] || "Pending",
      latestReqVerified: g[G.P_REQ_VERIFIED] !== 0,
      activeKeyGen: g[G.P_KEY_ACTIVE_GEN],
      rotatingKeys: g[G.P_KEY_ROTATING],
      revokedKeys: g[G.P_KEY_REVOKED],
      retiredKeys: g[G.P_KEY_RETIRED],
      lastError: P_ERRS[g[G.P_LAST_ERR]] || "Ok",
      redactedSnapshot: {
        framing_only: true,
        attest_domain: "reach.attest.v1",
        short_code: "[REDACTED]",
        secret_token: "[REDACTED]",
        active_key: `custody-k${g[G.P_KEY_ACTIVE_GEN]}`,
        invites_active: g[G.P_INV_ACTIVE],
      },
      invites, requests, keys,
      evals: g[G.P_EVALS],
    };
  }

  function readDoors() {
    const g = gU32();
    const rawSeats = u32(OFF.D_SEATS, 16);
    const seats = rawSeats.map((s, idx) => ({
      slot: idx,
      active: (s & 1) !== 0,
      peer_tag: PEER_TAGS[(s >> 2) & 3] || "peer-a",
      door_kind: DOOR_KINDS[(s >> 6) & 3] || "WebTransport",
      idle_s: (s >> 10) & 1023,
      seat_id: (s >> 20) & 4095,
    }));
    const transport = g[G.D_TRANSPORT] % 2;
    const handshakeFrame = transport === 0
      ? {
          framing_only: true,
          kind: "wt_door_open",
          magic: "RWO1/RWA1",
          alpn: "reach/door/1",
          max_datagram_bytes: g[G.D_PKT_BYTES],
          origin_hash_u64: "0x7f3a19c2e804b115",
          keepalive_ms: 15000,
          candidate_endpoint: "[REDACTED]",
        }
      : {
          framing_only: true,
          kind: "rtc_door_offer",
          magic: "RRO1/RRA1",
          ice_lite: g[G.D_ICE_LITE] !== 0,
          dtls_fingerprint_len: 32,
          sctp_ordered: true,
          sctp_max_message_size: 262144,
          channel_label: "reach-door-v1",
          candidate_endpoint: "[REDACTED]",
          ice_ufrag: "[REDACTED]",
          ice_pwd: "[REDACTED]",
        };
    const closeCode = g[G.D_LAST_CLOSE];
    return {
      framing_only: true,
      preset: g[G.D_PRESET],
      transport, transportName: transport === 0 ? "WebTransport" : "WebRTC",
      maxSeats: g[G.D_MAX_SEATS],
      peerCap: g[G.D_PEER_CAP],
      idleTtlSec: g[G.D_IDLE_TTL_S],
      winCapBytes: g[G.D_WIN_CAP],
      pktBytes: g[G.D_PKT_BYTES],
      iceLite: g[G.D_ICE_LITE] !== 0,
      clockSec: g[G.D_CLOCK_S],
      activeSeats: g[G.D_ACTIVE_SEATS],
      totalAcquired: g[G.D_TOTAL_ACQ],
      totalReleased: g[G.D_TOTAL_REL],
      totalExpired: g[G.D_TOTAL_EXP],
      totalEvicted: g[G.D_TOTAL_EVICT],
      rejectedPeerCap: g[G.D_REJ_PEER],
      rejectedPoolFull: g[G.D_REJ_FULL],
      inflightBytes: g[G.D_INFLIGHT],
      availableCredit: g[G.D_AVAIL_CRED],
      stallCount: g[G.D_STALL_CNT],
      sentPkts: g[G.D_SENT_PKTS],
      ackedBytes: g[G.D_ACKED_B],
      lastCloseCode: closeCode,
      lastCloseName: DOOR_CLOSE[closeCode] || "Unknown",
      handshakeOk: g[G.D_HANDSHAKE_OK] !== 0,
      handshakeFrame,
      seats,
      winInflight: f32(OFF.D_WIN_INFLIGHT, 32),
      winEvents: u32(OFF.D_WIN_EVENT, 32),
      closeHits: u32(OFF.D_CLOSE_HIT, 10),
      evals: g[G.D_EVALS],
    };
  }

  function readWake() {
    const g = gU32();
    const wlo = g[G.W_WIN_LO] >>> 0;
    const whi = g[G.W_WIN_HI] >>> 0;
    const windowBits = [];
    for (let i = 0; i < 64; i++) {
      const bit = i < 32 ? ((wlo >>> i) & 1) : ((whi >>> (i - 32)) & 1);
      windowBits.push(bit === 1);
    }
    const histLen = g[G.W_HIST_LEN];
    const histRaw = u32(OFF.W_REPLAY_HIST, 32);
    const replayHistory = [];
    for (let i = 0; i < histLen; i++) {
      const r = histRaw[i];
      replayHistory.push({ seq: r & 65535, statusCode: (r >> 16) & 15, status: WAKE_STATUS[(r >> 16) & 15] || "Idle" });
    }
    const pSt = u32(OFF.W_PRES_STATE, 8);
    const pAge = u32(OFF.W_PRES_AGE, 8);
    const pHb = u32(OFF.W_PRES_HB, 8);
    const peers = [];
    for (let i = 0; i < 8; i++) {
      peers.push({
        peer_tag: `node-${i}`,
        stateCode: pSt[i],
        state: PRES_STATES[pSt[i]] || "Offline",
        elapsed_s: pAge[i],
        heartbeats: pHb[i],
      });
    }
    return {
      framing_only: true,
      preset: g[G.W_PRESET],
      macProfile: g[G.W_MAC_VALID],
      macProfileLabel: MAC_PROFILES[g[G.W_MAC_VALID]] || MAC_PROFILES[1],
      wolPacket: {
        framing_only: true,
        len_bytes: g[G.W_WOL_LEN],
        sync_prefix: g[G.W_WOL_LEN] === 102 ? "6x 0xFF" : "REJECTED",
        mac_repeats: g[G.W_WOL_LEN] === 102 ? 16 : 0,
        mac: "[REDACTED]",
        built_count: g[G.W_WOL_BUILT],
      },
      wakePacket: {
        framing_only: true,
        alpn: "reach/wake/1",
        signing_domain: "reach.wake.v1",
        magic: "RWKP",
        seq: g[G.W_HIGHEST_SEQ],
        nonce: "[REDACTED]",
        relay_endpoint: "[REDACTED]",
      },
      maxClockSkewMs: g[G.W_SKEW_MS],
      idleAfterSec: g[G.W_IDLE_S],
      sleepAfterSec: g[G.W_SLEEP_S],
      offlineAfterSec: g[G.W_OFFLINE_S],
      clockSec: g[G.W_CLOCK_S],
      highestSeq: g[G.W_HIGHEST_SEQ],
      minSeqFloor: g[G.W_FLOOR_SEQ],
      windowLoHex: hex32(wlo),
      windowHiHex: hex32(whi),
      windowBits,
      acceptedCount: g[G.W_ACCEPTED],
      rejectedCount: g[G.W_REJECTED],
      lastStatus: WAKE_STATUS[g[G.W_LAST_STATUS]] || "Idle",
      counts: {
        online: g[G.W_CNT_ONLINE],
        idle: g[G.W_CNT_IDLE],
        sleeping: g[G.W_CNT_SLEEP],
        offline: g[G.W_CNT_OFFLINE],
      },
      deltas: g[G.W_DELTAS],
      wolStruct: u32(OFF.W_WOL_HDR, 22),
      replayHistory,
      peers,
      evals: g[G.W_EVALS],
    };
  }

  function readBlobs() {
    const g = gU32();
    const cnt = g[G.B_CHUNK_CNT];
    const chSt = u32(OFF.B_CHUNK_ST, 16);
    const leafH = u32(OFF.B_LEAF_H, 16);
    const nodeH = u32(OFF.B_NODE_H, 16);
    const prH = u32(OFF.B_PROOF_H, 8);
    const prSide = u32(OFF.B_PROOF_SIDE, 8);
    const depth = g[G.B_PROOF_DEPTH];
    const proofSteps = [];
    for (let i = 0; i < depth; i++) {
      proofSteps.push({ level: i, side: prSide[i] === 1 ? "right" : "left", sibling: hex32(prH[i]) });
    }
    const lruRaw = u32(OFF.B_LRU_SLOTS, 6);
    const lruSlots = lruRaw.map((lv, idx) => ({
      slot: idx,
      valid: (lv & 1) !== 0,
      pack_name: (lv & 1) !== 0 ? `asset-pack-${(lv >> 4) & 255}` : "--",
      size_kb: (lv >> 12) & 255,
      last_use: (lv >> 20) & 4095,
    }));
    return {
      framing_only: true,
      alpn: "reach/blobs/1",
      preset: g[G.B_PRESET],
      packKb: g[G.B_PACK_KB],
      chunkKb: g[G.B_CHUNK_KB],
      chunkCount: cnt,
      receivedChunks: g[G.B_RX_CHUNKS],
      duplicateChunks: g[G.B_DUP_CHUNKS],
      rejectedChunks: g[G.B_REJ_CHUNKS],
      complete: g[G.B_COMPLETE] !== 0,
      nextMissingRange: g[G.B_NEXT_MISS_CNT] > 0 ? { start_chunk: g[G.B_NEXT_MISS_START], count: g[G.B_NEXT_MISS_CNT] } : null,
      rootHashHex: `${hex32(g[G.B_ROOT_H0])}${hex32(g[G.B_ROOT_H1]).slice(2)}`,
      proofIdx: g[G.B_PROOF_IDX],
      proofDepth: depth,
      tamperMode: g[G.B_TAMPER] !== 0,
      proofVerified: g[G.B_PROOF_OK] !== 0,
      proofSteps,
      chunkStates: chSt.slice(0, cnt),
      leafHashes: leafH.slice(0, cnt).map(hex32),
      internalNodes: nodeH.map(hex32),
      lruCapKb: g[G.B_LRU_CAP_KB],
      lruUsedKb: g[G.B_LRU_USED_KB],
      lruEntries: g[G.B_LRU_ENTRIES],
      lruEvictions: g[G.B_LRU_EVICTIONS],
      lruSlots,
      evals: g[G.B_EVALS],
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const g = gU32();
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      framing_only: true,
      studio: "reach_doors_studio",
      milestone: 61,
      mode, modeName: MODES[mode] || "pairing",
      frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +t[G.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
      pairing: readPairing(), doors: readDoors(), wake: readWake(), blobs: readBlobs(),
    };
  }

  function setEdges(shape) {
    edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
    if (typeof document !== "undefined") {
      document.documentElement.dataset.edges = edges;
      for (const k of ["square", "chamfered", "rounded"]) toggleClass(`btn-edge-${k}`, "active", k === edges);
    }
    render();
    return edges;
  }

  function setReducedMotion(on) {
    reducedMotion = Boolean(on);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.reducedMotion = String(reducedMotion);
      setText("btn-motion", `Motion: ${reducedMotion ? "Reduced" : "Live"}`);
      toggleClass("btn-motion", "warn", reducedMotion);
    }
    if (reducedMotion && wasm) wasm.set_run(0);
    syncDom();
    return reducedMotion;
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
    syncDom(); render();
    return ok;
  }

  function setMode(m) {
    if (!wasm) return 0;
    const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
    const out = wasm.set_mode(idx < 0 ? 0 : idx);
    syncDom(); render();
    return out;
  }

  function step(dt) {
    if (!wasm) return 0;
    const h = wasm.step_studio(Number(dt) || 0.02);
    syncDom(); render();
    return h;
  }

  function runAction(domain, act, arg) {
    if (!wasm) return null;
    if (domain === "pairing") wasm.pairing_action(act, arg || 0);
    else if (domain === "doors") wasm.doors_action(act, arg || 0);
    else if (domain === "wake") wasm.wake_action(act, arg || 0);
    else if (domain === "blobs") wasm.blobs_action(act, arg || 0);
    syncDom(); render();
    return snapshot();
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const g = gU32();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(g[G.RUN] !== 0 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(6100);
    else if (action === "p_attest") wasm.set_param(2, g[G.P_ATTEST] !== 0 ? 0 : 1);
    else if (action === "p_sens") wasm.set_param(3, g[G.P_SENS] !== 0 ? 0 : 1);
    else if (action === "d_icelite") wasm.set_param(17, g[G.D_ICE_LITE] !== 0 ? 0 : 1);
    else if (action === "b_tamper") wasm.set_param(34, g[G.B_TAMPER] !== 0 ? 0 : 1);
    syncDom(); render();
    return snapshot();
  }

  function callTool(name, args) {
    return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
  }

  function callMcp(reqInput) {
    if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
    let req;
    try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
    catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "reach_doors_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "pairing_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readPairing()) }] }; }
      else if (name === "doors_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readDoors()) }] }; }
      else if (name === "wake_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readWake()) }] }; }
      else if (name === "blobs_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readBlobs()) }] }; }
      else if (name === "step") { wasm.mcp_exec(4, 0, Number(a.dt || 0.02)); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "reset") { wasm.mcp_exec(5, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else { wasm.mcp_exec(99, 0, 0); const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } }; const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2); return e; }
    } else {
      const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
      const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2);
      return e;
    }
    syncDom(); render();
    const resp = { jsonrpc: "2.0", id, result };
    const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(resp, null, 2);
    return resp;
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const g = gU32();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", g[G.RUN] !== 0 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `inv=${g[G.P_INV_ACTIVE]}act/${g[G.P_INV_REDEEMED]}red · k${g[G.P_KEY_ACTIVE_GEN]} · [REDACTED]`);
    setText("k1-v", `seats=${g[G.D_ACTIVE_SEATS]}/${g[G.D_MAX_SEATS]} · ${g[G.D_TRANSPORT] === 0 ? "WT" : "RTC"} · cred=${g[G.D_AVAIL_CRED]}B`);
    setText("k2-v", `wol=${g[G.W_WOL_LEN]}B · seq=${g[G.W_HIGHEST_SEQ]} · on=${g[G.W_CNT_ONLINE]} slp=${g[G.W_CNT_SLEEP]}`);
    setText("k3-v", `rx=${g[G.B_RX_CHUNKS]}/${g[G.B_CHUNK_CNT]} · proof=${g[G.B_PROOF_OK] ? "OK" : "FAIL"} · evict=${g[G.B_LRU_EVICTIONS]}`);

    // Mode 0 controls
    setVal("ctl-p-preset", String(g[G.P_PRESET]));
    setVal("ctl-p-role", String(g[G.P_ROLE]));
    setVal("ctl-p-maxatt", String(g[G.P_MAX_ATT])); setText("v-p-maxatt", String(g[G.P_MAX_ATT]));
    setVal("ctl-p-grace", String(g[G.P_GRACE_S])); setText("v-p-grace", `${g[G.P_GRACE_S]} s`);
    const pAtt = g[G.P_ATTEST] !== 0; setText("btn-p-attest", `Peer Attested: ${pAtt ? "ON" : "OFF"}`); toggleClass("btn-p-attest", "ok", pAtt); toggleClass("btn-p-attest", "warn", !pAtt);
    const pSens = g[G.P_SENS] !== 0; setText("btn-p-sens", `Sensitive Grant: ${pSens ? "ON" : "OFF"}`); toggleClass("btn-p-sens", "warn", pSens);

    // Mode 1 controls
    setVal("ctl-d-preset", String(g[G.D_PRESET]));
    setVal("ctl-d-tr", String(g[G.D_TRANSPORT]));
    setVal("ctl-d-maxs", String(g[G.D_MAX_SEATS])); setText("v-d-maxs", String(g[G.D_MAX_SEATS]));
    setVal("ctl-d-pcap", String(g[G.D_PEER_CAP])); setText("v-d-pcap", String(g[G.D_PEER_CAP]));
    setVal("ctl-d-ttl", String(g[G.D_IDLE_TTL_S])); setText("v-d-ttl", `${g[G.D_IDLE_TTL_S]} s`);
    setVal("ctl-d-wcap", String(g[G.D_WIN_CAP])); setText("v-d-wcap", `${g[G.D_WIN_CAP]} B`);
    setVal("ctl-d-pkt", String(g[G.D_PKT_BYTES])); setText("v-d-pkt", `${g[G.D_PKT_BYTES]} B`);
    const iceL = g[G.D_ICE_LITE] !== 0; setText("btn-d-icelite", `ICE-Lite: ${iceL ? "ON" : "OFF"}`); toggleClass("btn-d-icelite", "ok", iceL);

    // Mode 2 controls
    setVal("ctl-w-preset", String(g[G.W_PRESET]));
    setVal("ctl-w-mac", String(g[G.W_MAC_VALID]));
    setVal("ctl-w-skew", String(g[G.W_SKEW_MS])); setText("v-w-skew", `${g[G.W_SKEW_MS]} ms`);
    setVal("ctl-w-idle", String(g[G.W_IDLE_S])); setText("v-w-idle", `${g[G.W_IDLE_S]} s`);
    setVal("ctl-w-sleep", String(g[G.W_SLEEP_S])); setText("v-w-sleep", `${g[G.W_SLEEP_S]} s`);
    setVal("ctl-w-off", String(g[G.W_OFFLINE_S])); setText("v-w-off", `${g[G.W_OFFLINE_S]} s`);

    // Mode 3 controls
    setVal("ctl-b-preset", String(g[G.B_PRESET]));
    setVal("ctl-b-ck", String(g[G.B_CHUNK_KB]));
    setVal("ctl-b-pack", String(g[G.B_PACK_KB])); setText("v-b-pack", `${g[G.B_PACK_KB]} KB`);
    setVal("ctl-b-pidx", String(g[G.B_PROOF_IDX])); setText("v-b-pidx", `#${g[G.B_PROOF_IDX]}`);
    setVal("ctl-b-lru", String(g[G.B_LRU_CAP_KB])); setText("v-b-lru", `${g[G.B_LRU_CAP_KB]} KB`);
    const tamp = g[G.B_TAMPER] !== 0; setText("btn-b-tamper", `Tamper Mode: ${tamp ? "ON" : "OFF"}`); toggleClass("btn-b-tamper", "fault", tamp);
  }

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    const imports = WebAssembly.Module.imports(mod);
    const exportsList = WebAssembly.Module.exports(mod);
    importCount = imports.length; exportCount = exportsList.length;
    wasmBytes = bytes.byteLength || bytes.length || 0;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports; memory = wasm.memory;
    basePtr = wasm.get_base_ptr();
    wasm.init_studio(6100);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, runAction,
    setEdges, setReducedMotion, listTools: () => TOOLS.slice(), callTool, callMcp, _attachWasm: attachWasm,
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
  function boxPath(x, y, w, h, r) {
    ctx.beginPath();
    if (edges === "rounded" && ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(r || 6, w / 2, h / 2));
    else if (edges === "chamfered") {
      const c = Math.min(r || 6, w / 2, h / 2);
      ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.closePath();
    } else ctx.rect(x, y, w, h);
  }
  function panel(x, y, w, h, fill, stroke) { boxPath(x, y, w, h, 6); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.stroke(); }
  function drawGridBg() {
    ctx.fillStyle = C.bed; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518"; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x < W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function drawPairing() {
    const p = readPairing();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PAIRING & CUSTODY (bm_reach_pairing)  ·  ACTIVE=${p.activeInvites}  REDEEMED=${p.redeemedInvites}  KEY=k${p.activeKeyGen}  ERR=${p.lastError.toUpperCase()}`, 16, 26);
    ctx.fillStyle = p.lastError === "Ok" ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`clock=${p.clockSec}s  role=${p.roleName}  attested=${p.peerAttested}  nearby=${p.latestReqState}(code_verified=${p.latestReqVerified})  framing_only=true`, 16, 44);

    // Top Left: One-Use InviteRegistry
    const ty = 56, th = Math.floor((H - 126) * 0.52), lw = Math.floor((W - 40) * 0.54);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("ONE-USE INVITEREGISTRY (short_code=[REDACTED] · secret_token=[REDACTED])", 28, ty + 18);
    const rh = Math.min(26, (th - 34) / Math.max(1, p.invites.length));
    p.invites.forEach((inv, i) => {
      const y = ty + 34 + i * rh;
      const col = inv.state === "Active" ? C.ok : inv.state === "Redeemed" ? C.info : inv.state === "LockedOut" || inv.state === "Revoked" ? C.fault : C.warn;
      ctx.fillStyle = col; ctx.fillText(`[${inv.state.padEnd(9, " ")}]`, 28, y);
      ctx.fillStyle = C.ink; ctx.fillText(`${inv.invite_id} ${inv.role.padEnd(12, " ")} att=${inv.failed_attempts}/${inv.max_attempts}`, 112, y);
      ctx.fillStyle = inv.attest_required ? C.warn : C.muted;
      ctx.fillText(`${inv.attest_required ? "ATTEST" : "STD   "} exp=${inv.expires_at_s}s`, lw - 124, y);
    });

    // Top Right: NearbyApprovalQueue
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("NEARBY APPROVAL QUEUE (OWNER GATE · expected_code=[REDACTED])", rx + 12, ty + 18);
    p.requests.forEach((rq, i) => {
      const y = ty + 36 + i * Math.min(30, (th - 40) / Math.max(1, p.requests.length));
      const col = rq.state === "Approved" ? C.ok : rq.state === "Pending" ? C.warn : C.fault;
      ctx.fillStyle = col; ctx.fillText(`[${rq.state.padEnd(9, " ")}]`, rx + 12, y);
      ctx.fillStyle = C.ink; ctx.fillText(`${rq.req_id} ${rq.role}`, rx + 96, y);
      ctx.fillStyle = rq.code_verified ? C.ok : C.fault;
      ctx.fillText(rq.code_verified ? "CODE:OK" : `CODE:WAIT(${rq.failed_attempts})`, rx + rw - 102, y);
    });

    // Bottom Left: CustodyLedger Key Lifecycle
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`CUSTODYLEDGER (ACTIVE=k${p.activeKeyGen} · ROTATING=${p.rotatingKeys} · RETIRED=${p.retiredKeys} · REVOKED=${p.revokedKeys})`, 28, by + 18);
    const kh = Math.min(24, (bh - 34) / Math.max(1, p.keys.length));
    p.keys.forEach((k, i) => {
      const y = by + 34 + i * kh;
      const col = k.state === "Active" ? C.ok : k.state === "Rotating" ? C.warn : k.state === "Revoked" ? C.fault : C.muted;
      ctx.fillStyle = col; ctx.fillText(`[${k.state.padEnd(8, " ")}]`, 28, y);
      ctx.fillStyle = C.ink; ctx.fillText(`${k.key_id.padEnd(12, " ")} gen=${k.generation}`, 106, y);
      ctx.fillStyle = C.muted; ctx.fillText(k.state === "Rotating" ? `grace=${k.grace_rem_s}s` : `nonce=${k.nonce}`, lw - 120, y);
    });

    // Bottom Right: Redacted JSON Inspector
    panel(rx, by, rw, bh, C.face, C.warn);
    ctx.fillStyle = C.warn; ctx.fillText('REDACTED SNAPSHOT ("framing_only":true · [REDACTED])', rx + 12, by + 18);
    const lines = JSON.stringify(p.redactedSnapshot, null, 2).split("\n");
    lines.forEach((line, i) => {
      const y = by + 34 + i * 14;
      if (y < by + bh - 8) {
        ctx.fillStyle = line.includes("[REDACTED]") ? C.ok : line.includes("framing_only") ? C.warn : C.info;
        ctx.fillText(line, rx + 12, y);
      }
    });
  }

  function drawDoors() {
    const d = readDoors();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`DOORS & BACKPRESSURE (bm_reach_doors)  ·  ${d.transportName.toUpperCase()}  ·  SEATS=${d.activeSeats}/${d.maxSeats}  ·  CLOSE=${d.lastCloseCode} (${d.lastCloseName})`, 16, 26);
    ctx.fillStyle = d.lastCloseCode === 0 ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`inflight=${d.inflightBytes}/${d.winCapBytes}B  avail_credit=${d.availableCredit}B  stalls(4106)=${d.stallCount}  rej_peer=${d.rejectedPeerCap}  rej_full=${d.rejectedPoolFull}`, 16, 44);

    // Top Left: DoorSeatPool Grid
    const ty = 56, th = Math.floor((H - 126) * 0.48), lw = Math.floor((W - 40) * 0.54);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`DOORSEATPOOL (${d.activeSeats}/${d.maxSeats} ACTIVE · PEER_CAP=${d.peerCap} · IDLE_TTL=${d.idleTtlSec}s)`, 28, ty + 18);
    const cols = 4, rows = 4;
    const cw = (lw - 32) / cols, ch = (th - 36) / rows;
    for (let i = 0; i < 16; i++) {
      const s = d.seats[i];
      const cx = 28 + (i % cols) * cw, cy = ty + 28 + Math.floor(i / cols) * ch;
      const inCap = i < d.maxSeats;
      ctx.fillStyle = !inCap ? "#101214" : s.active ? "rgba(155,216,178,0.18)" : "#161a1e";
      ctx.fillRect(cx + 2, cy + 2, cw - 6, ch - 6);
      ctx.strokeStyle = !inCap ? "#22262a" : s.active ? C.ok : C.rule;
      ctx.strokeRect(cx + 2, cy + 2, cw - 6, ch - 6);
      ctx.fillStyle = !inCap ? "#454e54" : s.active ? C.ink : C.muted;
      ctx.fillText(!inCap ? "LOCKED" : s.active ? `#${s.seat_id} ${s.peer_tag}` : `slot ${i}`, cx + 7, cy + ch * 0.46);
      if (inCap && s.active) {
        ctx.fillStyle = s.idle_s >= d.idleTtlSec - 15 ? C.warn : C.info;
        ctx.fillText(`${s.door_kind === "WebTransport" ? "WT" : "RTC"} idle=${s.idle_s}s`, cx + 7, cy + ch * 0.78);
      }
    }

    // Top Right: WebTransport vs WebRTC Handshake Frame (Redacted)
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, d.handshakeOk ? C.info : C.fault);
    ctx.fillStyle = C.info; ctx.fillText(`${d.transportName.toUpperCase()} HANDSHAKE FRAME (REDACTED ICE/ENDPOINTS)`, rx + 12, ty + 18);
    const flines = JSON.stringify(d.handshakeFrame, null, 2).split("\n");
    flines.forEach((line, i) => {
      const y = ty + 34 + i * 13.5;
      if (y < ty + th - 6) {
        ctx.fillStyle = line.includes("[REDACTED]") ? C.ok : line.includes("framing_only") ? C.warn : C.sec;
        ctx.fillText(line, rx + 12, y);
      }
    });

    // Bottom: RelayDoorWindow Credit / Backpressure Trace
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, d.stallCount > 0 ? C.warn : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`RELAYDOORWINDOW BACKPRESSURE TRACE (green=send, cyan=ack recovery, red=4106 WindowExhausted / 4105 DatagramCap · cap=${d.winCapBytes}B)`, 28, by + 18);
    const gx = 28, gy = by + 28, gw = W - 56, gh = bh - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const bw = gw / 32;
    const evCols = ["#242a30", C.ok, C.info, C.fault, C.warn];
    for (let i = 0; i < 32; i++) {
      const frac = Math.min(1, d.winInflight[i] / Math.max(1, d.winCapBytes));
      const h = Math.max(4, frac * (gh - 8));
      ctx.fillStyle = evCols[d.winEvents[i]] || C.ok;
      ctx.fillRect(gx + i * bw + 2, gy + gh - h, Math.max(4, bw - 4), h);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`sent=${d.sentPkts} pkts · acked=${d.ackedBytes}B · acquired=${d.totalAcquired} · expired=${d.totalExpired} · evicted=${d.totalEvicted}`, gx, gy + gh + 12);
  }

  function drawWake() {
    const w = readWake();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`WAKE & PRESENCE (bm_reach_wake)  ·  WOL=${w.wolPacket.len_bytes}B (MAC=[REDACTED])  ·  SEQ=${w.highestSeq}  ·  STATUS=${w.lastStatus.toUpperCase()}`, 16, 26);
    ctx.fillStyle = w.lastStatus === "Accepted" ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`accepted=${w.acceptedCount}  rejected=${w.rejectedCount}  floor=${w.minSeqFloor}  Online=${w.counts.online} Idle=${w.counts.idle} Sleeping=${w.counts.sleeping} Offline=${w.counts.offline}  deltas=${w.deltas}`, 16, 44);

    // Top Left: 102-Byte WoL Magic Packet & WakePacket Framing
    const ty = 56, th = Math.floor((H - 126) * 0.44), lw = Math.floor((W - 40) * 0.48);
    panel(16, ty, lw, th, C.face, w.wolPacket.len_bytes === 102 ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`102B WOL MAGIC PACKET (6x 0xFF + 16x MAC [REDACTED]) · ${w.wolPacket.len_bytes}B`, 28, ty + 18);
    const cellW = (lw - 32) / 11, cellH = 22;
    for (let i = 0; i < 22; i++) {
      const cx = 28 + (i % 11) * cellW, cy = ty + 28 + Math.floor(i / 11) * (cellH + 6);
      const isSync = i < 6;
      const valid = w.wolPacket.len_bytes === 102;
      ctx.fillStyle = !valid ? "rgba(255,129,118,0.22)" : isSync ? "rgba(255,113,61,0.26)" : "rgba(155,216,178,0.18)";
      ctx.fillRect(cx + 1, cy, cellW - 3, cellH);
      ctx.strokeStyle = !valid ? C.fault : isSync ? C.signal : C.ok;
      ctx.strokeRect(cx + 1, cy, cellW - 3, cellH);
      ctx.fillStyle = C.ink;
      ctx.fillText(!valid ? "ERR" : isSync ? "FF" : `M${i - 5}`, cx + 4, cy + 14);
    }
    ctx.fillStyle = C.info;
    ctx.fillText(`WakePacket: magic=${w.wakePacket.magic} domain=${w.wakePacket.signing_domain} nonce=${w.wakePacket.nonce}`, 28, ty + th - 12);

    // Top Right: 64-Slot WakeReplayGuard Bitmap
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`64-SLOT WAKEREPLAYGUARD (hi=${w.highestSeq} floor=${w.minSeqFloor} lo=${w.windowLoHex} hi=${w.windowHiHex})`, rx + 12, ty + 18);
    const bw = (rw - 24) / 16, bh0 = Math.min(22, (th - 56) / 4);
    for (let i = 0; i < 64; i++) {
      const bx = rx + 12 + (i % 16) * bw, by0 = ty + 28 + Math.floor(i / 16) * (bh0 + 4);
      const seen = w.windowBits[i];
      ctx.fillStyle = seen ? C.ok : "#181c20";
      ctx.fillRect(bx + 1, by0, bw - 3, bh0);
      ctx.strokeStyle = i === 0 ? C.signal : "#2a3036";
      ctx.strokeRect(bx + 1, by0, bw - 3, bh0);
      if (i % 4 === 0) { ctx.fillStyle = seen ? "#090b0c" : C.muted; ctx.fillText(String(i), bx + 3, by0 + bh0 * 0.7); }
    }
    const lastHist = w.replayHistory.slice(-6).map((x) => `#${x.seq}:${x.statusCode === 1 ? "OK" : "REJ"}`).join(" ");
    ctx.fillStyle = C.sec; ctx.fillText(`recent: ${lastHist || "--"}`, rx + 12, ty + th - 10);

    // Bottom: PresenceTable (Online / Idle / Sleeping / Offline)
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`PRESENCETABLE (idle>=${w.idleAfterSec}s · sleep>=${w.sleepAfterSec}s · offline>=${w.offlineAfterSec}s · clock=${w.clockSec}s)`, 28, by + 18);
    const prh = (bh - 34) / 8;
    const pCols = [C.ok, C.warn, C.info, C.fault];
    w.peers.forEach((peer, i) => {
      const y = by + 30 + i * prh;
      const col = pCols[peer.stateCode] || C.muted;
      ctx.fillStyle = C.ink; ctx.fillText(peer.peer_tag, 28, y + prh * 0.65);
      ctx.fillStyle = col; ctx.fillText(peer.state.padEnd(9, " "), 88, y + prh * 0.65);
      const barX = 162, barW = W - 340;
      ctx.fillStyle = "#161a1e"; ctx.fillRect(barX, y + 3, barW, Math.max(8, prh - 8));
      const frac = Math.min(1, peer.elapsed_s / Math.max(1, w.offlineAfterSec + 60));
      ctx.fillStyle = col; ctx.fillRect(barX, y + 3, Math.max(4, frac * barW), Math.max(8, prh - 8));
      ctx.fillStyle = C.muted; ctx.fillText(`age=${peer.elapsed_s}s  hb=${peer.heartbeats}`, barX + barW + 12, y + prh * 0.65);
    });
  }

  function drawBlobs() {
    const b = readBlobs();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MERKLE BLOBS (bm_reach_blobs)  ·  RX=${b.receivedChunks}/${b.chunkCount} (${b.complete ? "COMPLETE" : "RESUMING"})  ·  PROOF #${b.proofIdx}=${b.proofVerified ? "VERIFIED" : "TAMPER REJECTED"}`, 16, 26);
    ctx.fillStyle = b.proofVerified ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`root=${b.rootHashHex}  depth=${b.proofDepth}  rej=${b.rejectedChunks}  dup=${b.duplicateChunks}  LRU=${b.lruUsedKb}/${b.lruCapKb}KB (evict=${b.lruEvictions})`, 16, 44);

    // Top Left: Resumable ChunkTransfer & BlobHaveBitset
    const ty = 56, th = Math.floor((H - 126) * 0.5), lw = Math.floor((W - 40) * 0.52);
    panel(16, ty, lw, th, C.face, b.complete ? C.ok : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`CHUNKTRANSFER & BLOBHAVEBITSET (${b.packKb}KB / ${b.chunkKb}KB = ${b.chunkCount} chunks)`, 28, ty + 18);
    const cols = 4, rows = 4;
    const cw = (lw - 32) / cols, ch = (th - 54) / rows;
    for (let i = 0; i < 16; i++) {
      const cx = 28 + (i % cols) * cw, cy = ty + 28 + Math.floor(i / cols) * ch;
      const active = i < b.chunkCount;
      const st = active ? b.chunkStates[i] : -1;
      const sel = active && i === b.proofIdx;
      ctx.fillStyle = !active ? "#101214" : st === 1 ? "rgba(155,216,178,0.22)" : st === 2 ? "rgba(255,129,118,0.28)" : st === 3 ? "rgba(156,203,219,0.22)" : "#171b1f";
      ctx.fillRect(cx + 2, cy + 2, cw - 6, ch - 6);
      ctx.strokeStyle = sel ? C.signal : !active ? "#202428" : st === 1 ? C.ok : st === 2 ? C.fault : st === 3 ? C.info : C.rule;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(cx + 2, cy + 2, cw - 6, ch - 6);
      ctx.lineWidth = 1;
      ctx.fillStyle = !active ? "#424a50" : C.ink;
      ctx.fillText(active ? `#${i} ${st === 1 ? "OK" : st === 2 ? "BAD" : st === 3 ? "DUP" : "MISS"}` : "--", cx + 7, cy + ch * 0.48);
      if (active) {
        ctx.fillStyle = C.muted;
        ctx.fillText(b.leafHashes[i].slice(2, 10), cx + 7, cy + ch * 0.8);
      }
    }
    ctx.fillStyle = C.info;
    const mr = b.nextMissingRange ? `next_missing_range: start=#${b.nextMissingRange.start_chunk} count=${b.nextMissingRange.count}` : "next_missing_range: NONE (100% Verified)";
    ctx.fillText(mr, 28, ty + th - 10);

    // Top Right: MerkleTree Inclusion Proof Inspector
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, b.proofVerified ? C.ok : C.fault);
    ctx.fillStyle = b.proofVerified ? C.ok : C.fault;
    ctx.fillText(`MERKLETREE INCLUSION PROOF (chunk #${b.proofIdx} · ${b.proofVerified ? "VALID" : "TAMPER REJECTED"})`, rx + 12, ty + 18);
    ctx.fillStyle = C.sec;
    ctx.fillText(`leaf[${b.proofIdx}] = ${b.leafHashes[b.proofIdx] || "--"}  ${b.tamperMode ? "(XOR 0x00ff00ff TAMPER!)" : "(clean)"}`, rx + 12, ty + 38);
    b.proofSteps.forEach((stepObj, i) => {
      const y = ty + 58 + i * 24;
      ctx.fillStyle = C.info;
      ctx.fillText(`L${stepObj.level} sibling (${stepObj.side.padEnd(5, " ")}) = ${stepObj.sibling}`, rx + 12, y);
    });
    ctx.fillStyle = b.proofVerified ? C.ok : C.fault;
    ctx.fillText(`expected root = ${b.rootHashHex}`, rx + 12, ty + th - 14);

    // Bottom: BlobStore Bounded LRU Cache & Eviction
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, b.lruEvictions > 0 ? C.warn : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`BLOBSTORE BOUNDED LRU CACHE (${b.lruUsedKb}/${b.lruCapKb} KB · entries=${b.lruEntries}/6 · evictions=${b.lruEvictions})`, 28, by + 18);
    const sw = (W - 56) / 6, sh = bh - 46;
    b.lruSlots.forEach((slot, i) => {
      const sx = 28 + i * sw, sy = by + 28;
      ctx.fillStyle = slot.valid ? "rgba(156,203,219,0.14)" : "#131619";
      ctx.fillRect(sx + 2, sy, sw - 6, sh);
      ctx.strokeStyle = slot.valid ? C.info : "#252b30";
      ctx.strokeRect(sx + 2, sy, sw - 6, sh);
      ctx.fillStyle = slot.valid ? C.ink : C.muted;
      ctx.fillText(`slot ${i}: ${slot.pack_name}`, sx + 8, sy + 20);
      ctx.fillStyle = slot.valid ? C.ok : "#566066";
      ctx.fillText(slot.valid ? `${slot.size_kb} KB · use#${slot.last_use}` : "empty", sx + 8, sy + 40);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawPairing();
    else if (mode === 1) drawDoors();
    else if (mode === 2) drawWake();
    else drawBlobs();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   framing_only=true   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    for (const k of ["square", "chamfered", "rounded"]) $(`btn-edge-${k}`).addEventListener("click", () => setEdges(k));
    $("btn-motion").addEventListener("click", () => setReducedMotion(!reducedMotion));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.02));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    // Mode 0
    bindSel("ctl-p-preset", "pairing_preset"); bindSel("ctl-p-role", "pairing_role");
    bind("ctl-p-maxatt", "pairing_max_att"); bind("ctl-p-grace", "pairing_grace");
    $("btn-p-attest").addEventListener("click", () => dispatch("p_attest"));
    $("btn-p-sens").addEventListener("click", () => dispatch("p_sens"));
    $("btn-p-mint").addEventListener("click", () => runAction("pairing", 1, 0));
    $("btn-p-redeem").addEventListener("click", () => runAction("pairing", 2, 0));
    $("btn-p-bad").addEventListener("click", () => runAction("pairing", 2, 1));
    $("btn-p-revoke").addEventListener("click", () => runAction("pairing", 3, 0));
    $("btn-p-submit").addEventListener("click", () => runAction("pairing", 4, 0));
    $("btn-p-verify").addEventListener("click", () => runAction("pairing", 5, 0));
    $("btn-p-approve").addEventListener("click", () => runAction("pairing", 6, 0));
    $("btn-p-deny").addEventListener("click", () => runAction("pairing", 6, 1));
    $("btn-p-rotate").addEventListener("click", () => runAction("pairing", 7, 0));
    $("btn-p-revkey").addEventListener("click", () => runAction("pairing", 8, 0));
    $("btn-p-clock").addEventListener("click", () => runAction("pairing", 9, 0));

    // Mode 1
    bindSel("ctl-d-preset", "doors_preset"); bindSel("ctl-d-tr", "doors_transport");
    bind("ctl-d-maxs", "doors_max_seats"); bind("ctl-d-pcap", "doors_peer_cap");
    bind("ctl-d-ttl", "doors_idle_ttl"); bind("ctl-d-wcap", "doors_win_cap"); bind("ctl-d-pkt", "doors_pkt_bytes");
    $("btn-d-icelite").addEventListener("click", () => dispatch("d_icelite"));
    $("btn-d-acq0").addEventListener("click", () => runAction("doors", 1, 0));
    $("btn-d-acq1").addEventListener("click", () => runAction("doors", 1, 1));
    $("btn-d-reclaim").addEventListener("click", () => runAction("doors", 2, 0));
    $("btn-d-evict").addEventListener("click", () => runAction("doors", 3, 0));
    $("btn-d-rel").addEventListener("click", () => runAction("doors", 4, 0));
    $("btn-d-send").addEventListener("click", () => runAction("doors", 5, 3));
    $("btn-d-ack").addEventListener("click", () => runAction("doors", 6, 0));
    $("btn-d-stall").addEventListener("click", () => runAction("doors", 5, 16));

    // Mode 2
    bindSel("ctl-w-preset", "wake_preset"); bindSel("ctl-w-mac", "wake_mac_valid");
    bind("ctl-w-skew", "wake_skew_ms"); bind("ctl-w-idle", "wake_idle_s");
    bind("ctl-w-sleep", "wake_sleep_s"); bind("ctl-w-off", "wake_offline_s");
    $("btn-w-wol").addEventListener("click", () => runAction("wake", 1, 0));
    $("btn-w-send").addEventListener("click", () => runAction("wake", 2, 1));
    $("btn-w-replay").addEventListener("click", () => runAction("wake", 3, 0));
    $("btn-w-ooo").addEventListener("click", () => runAction("wake", 4, 0));
    $("btn-w-stale").addEventListener("click", () => runAction("wake", 4, 1));
    $("btn-w-skew").addEventListener("click", () => runAction("wake", 4, 2));
    $("btn-w-floor").addEventListener("click", () => runAction("wake", 5, 0));
    $("btn-w-hb").addEventListener("click", () => runAction("wake", 6, 4));
    $("btn-w-tick").addEventListener("click", () => runAction("wake", 7, 30));

    // Mode 3
    bindSel("ctl-b-preset", "blobs_preset"); bindSel("ctl-b-ck", "blobs_chunk_kb");
    bind("ctl-b-pack", "blobs_pack_kb"); bind("ctl-b-pidx", "blobs_proof_idx"); bind("ctl-b-lru", "blobs_lru_cap");
    $("btn-b-tamper").addEventListener("click", () => dispatch("b_tamper"));
    $("btn-b-next").addEventListener("click", () => runAction("blobs", 1, 0));
    $("btn-b-resume").addEventListener("click", () => runAction("blobs", 2, 0));
    $("btn-b-inj").addEventListener("click", () => runAction("blobs", 3, 0));
    $("btn-b-put").addEventListener("click", () => runAction("blobs", 4, 0));
    $("btn-b-clr").addEventListener("click", () => runAction("blobs", 5, 0));

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      if (!reducedMotion) wasm.step_studio(dt);
      render();
      if ((gU32()[G.FRAME] % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    const qs = new URLSearchParams(window.location.search);
    const qEdges = qs.get("edges"); if (qEdges) setEdges(qEdges);
    if (qs.get("reduced") === "1") setReducedMotion(true);
    try {
      const resp = await fetch("reach_doors_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      attachWasm(await resp.arrayBuffer());
      const urlMode = qs.get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
      if (reducedMotion) wasm.set_run(0);
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, framing_only: true, protocolVersion: "2024-11-05", studio: "reach_doors_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
