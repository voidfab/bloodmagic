// Generic Blood surface ABI. The module owns its state, input mapping and RGBA pixels.
let canvas = globalThis.document?.querySelector("canvas[data-blood]");
// A page without a status line opens all the same. This one stays out of the page until a failure needs it.
const status = globalThis.document?.querySelector("[role=status]") ?? globalThis.document?.createElement("p");
const encoder = new TextEncoder();
const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");

// An optional 64-bit request packs two unsigned 32-bit words, offset
// and length. A server may ignore Range and return the whole asset.
async function read(url, signal, range = 0n, started, size, ready, progress) {
  const start = Number(range >> 32n), count = Number(range & 0xffffffffn);
  const span = count && `${start}-${start + count - 1}`;
  // Keep partial responses out of the whole-file cache. Some development
  // servers treat a browser's automatic If-Range as a 304 for the wrong slice.
  const response = await (started ?? fetch(url, count
    ? { signal, cache: "no-store", headers: { Range: "bytes=" + span } }
    : { signal }));
  if (!response.ok) throw new Error(`${url} (${response.status})`);
  if (count && response.status !== 200 && (response.status !== 206 ||
      !response.headers.get("Content-Range")?.startsWith("bytes " + span + "/"))) throw new Error("Unexpected byte range");
  // An optional prefix and the complete file come from one response.
  // If the full file arrives before the next frame, skip the preview.
  const preview = !count && size > 0 && size <= 16777216;
  let body = response;
  if ((preview || progress) && response.body && globalThis.TransformStream) {
    const prefix = preview && new Uint8Array(size);
    const length = response.headers.has("Content-Encoding") ? 0 : Number(response.headers.get("Content-Length"));
    let n = 0, received = 0;
    const tap = new TransformStream({ transform(chunk, output) {
      progress?.(received += chunk.length, length, chunk);
      if (prefix && n < size) {
        const part = chunk.subarray(0, size - n);
        prefix.set(part, n);
        n += part.length;
        if (n === size) requestAnimationFrame(() => ready(prefix));
      }
      output.enqueue(chunk);
    } });
    body = new Response(response.body.pipeThrough(tap));
  }
  const data = new Uint8Array(await body.arrayBuffer());
  if (count && response.status === 206 && data.length !== count) throw new Error("Incomplete byte range");
  return data;
}

// A module may send a file over a one-shot, same-origin MessagePort.
// File contents and the associated view never enter navigation history.
export function handoff(spec, file, fail) {
  const url = new URL(spec.url, location.href);
  if (url.origin !== location.origin) return fail();
  const child = window.open(url.href, "_blank");
  if (!child) return fail();
  const cancel = () => { clearTimeout(timer); removeEventListener("message", deliver); removeEventListener("pagehide", cancel); };
  function deliver(e) {
    if (e.source !== child || e.origin !== url.origin || e.data !== spec.protocol || e.ports.length !== 1) return;
    try {
      if (child.location.pathname !== url.pathname) return fail();
      e.ports[0].postMessage({ ...spec.body, file });
    } catch { fail(); }
    finally { e.ports[0].close(); cancel(); }
  }
  const timer = setTimeout(() => { cancel(); fail(); }, 60000);
  addEventListener("message", deliver);
  addEventListener("pagehide", cancel);
}

// Optional WebGPU stage. The module describes each call as data, in order, and picks every
// size, format and shader. This code links references, keeps results and submits passes.
//   plan   { size: [w, h], hide: true to blank the canvas while it builds, calls: [[target, method, ...args]], passes: [[method, ...args, steps?]] }
//   frame  { place: [x, y, w, h, top, right, bottom, left], write: [[call, offset, slot, n]],
//            run: [pass], read: [call, w, h] }
//   target is "device", "queue", "context" or the index of an earlier call. An argument may hold
//   { $: call | "device" | "canvas" }, { bytes: [slot, n, tag] }, { text: [url | bytes] } or
//   { encode: [pass] }. Blood fills a slot's bytes on request. A call repeated in the next plan
//   keeps its result, so equal objects that must stay separate need different labels.
// Only the methods below are ever called, and only on the device, its queue, the canvas context
// and objects the plan made. Anything else is reported to Blood as an error.
const STAGE_METHODS = {
  device: ["createTexture", "createSampler", "createBuffer", "createShaderModule", "createBindGroupLayout",
    "createPipelineLayout", "createBindGroup", "createRenderPipelineAsync", "createComputePipelineAsync"],
  queue: ["writeBuffer", "submit"],
  context: ["configure"],
  made: ["createView", "getBindGroupLayout"],
  encoder: ["beginRenderPass", "beginComputePass"],
  pass: ["setPipeline", "setBindGroup", "setIndexBuffer", "draw", "drawIndexed", "dispatchWorkgroups"],
};
function createStage(sheet, api, id, bytes, send) {
  const UNAVAILABLE = 0, READY = 1, LOST = 2, BUILT = 3, ERROR = 4, SHOWN = 5, HIDDEN = 6;
  const context = sheet.getContext("webgpu"), sources = new Map(), decoder = new TextDecoder();
  let timing = false;
  let device, kept = new Map(), plan, busy = true, reading = 0, closed = false, serial = 0, placed;
  const tell = (kind, text = "") => (kind === ERROR && console.error(`GPU stage: ${text}`), send(encoder.encode(text), (p, n) => api.gpu_event(id, kind, p, n)));
  const take = (size, fill) => size && send(new Uint8Array(size), (p, n) =>
    JSON.parse(decoder.decode(bytes(p, fill(id, p, n)))));
  const load = ([slot, size]) => send(new Uint8Array(size), (p, n) => {
    if (api.gpu_bytes(id, slot, p, n) !== size) throw new Error("Stage data mismatch");
    return bytes(p, n).slice();
  });
  const source = part => {
    if (typeof part !== "string") return decoder.decode(load(part.bytes));
    if (!sources.has(part)) sources.set(part, read(part).then(data => decoder.decode(data)));
    return sources.get(part);
  };

  const permit = (kind, method) => {
    if (!STAGE_METHODS[kind].includes(method)) throw new Error(`Stage method not allowed: ${kind}.${method}`);
  };
  const review = passes => {
    for (const [method, , steps] of passes) {
      permit("encoder", method);
      for (const [step] of steps) permit("pass", step);
    }
    return passes;
  };
  const made = (results, at) => {
    if (!Number.isInteger(at) || at < 0 || at >= results.length) throw new Error(`Stage object missing: ${at}`);
    return results[at];
  };

  async function open() {
    const adapter = context && await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    const opened = await adapter?.requestDevice();
    if (closed) return opened?.destroy();
    if (!opened) throw new Error("");
    device = opened;
    device.addEventListener("uncapturederror", e => { if (device === opened) tell(ERROR, e.error.message); });
    device.lost.then(info => {
      if (closed || device !== opened) return;
      device = plan = undefined;
      kept = new Map();
      busy = true;
      timing = false;
      reading++;
      sheet.style.cssText = "visibility:hidden";
      placed = undefined;
      if (tell(LOST, info.message)) start(5);
    });
    tell(READY, navigator.gpu.getPreferredCanvasFormat());
    busy = false;
  }
  // Right after a loss the browser may have no device to give, so ask again, once a second.
  const start = (tries = 0) => open().catch(e => tries ? setTimeout(start, 1000, tries - 1) : tell(UNAVAILABLE, e.message));

  async function link(value, results) {
    const each = v => link(v, results);
    if (Array.isArray(value)) return Promise.all(value.map(each));
    if (!value || typeof value !== "object") return value;
    if ("$" in value) return value.$ === "device" ? device : made(results, value.$);
    if (value.bytes) return load(value.bytes);
    if (value.text) return (await Promise.all(value.text.map(source))).join("\n");
    if (value.encode) return [encode(await each(review(value.encode)))];
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (v?.$ === "canvas") Object.defineProperty(out, key, { enumerable: true, get: () => context.getCurrentTexture().createView() });
      else out[key] = await each(v);
    }
    return out;
  }
  function encode(passes) {
    const commands = device.createCommandEncoder();
    for (const [method, description, steps] of passes) {
      const pass = commands[method](description);
      for (const [step, ...values] of steps) pass[step](...values);
      pass.end();
    }
    return commands.finish();
  }

  async function build(next) {
    const owner = device, results = [], keys = [], fresh = new Map(), hosts = { device, queue: device.queue, context };
    // Calls are compared by meaning: a reference is the call behind it, bytes are their tag.
    const name = (_, v) => v?.bytes ? v.bytes.slice(1) : typeof v?.$ === "number" ? { $: keys[v.$] } : v;
    JSON.stringify(next.calls, (_, v) => { v?.text?.forEach(source); return v; });
    if (next.hide) { sheet.style.cssText = "visibility:hidden"; placed = undefined; }
    owner.pushErrorScope("validation");
    let failure;
    try {
      for (const [target, method, ...args] of next.calls) {
        const known = typeof target === "string" && Object.hasOwn(hosts, target);
        permit(known ? target : "made", method);
        const text = JSON.stringify([typeof target === "number" ? { $: target } : target, method, args], name);
        let entry = fresh.get(text) ?? kept.get(text);
        if (!entry) {
          const host = known ? hosts[target] : await made(results, target), linked = await link(args, results);
          if (device !== owner) return;
          entry = { key: `${serial}.${keys.length}`, value: host[method](...linked) };
          entry.value?.catch?.(() => {});
        }
        fresh.set(text, entry);
        keys.push(entry.key);
        results.push(entry.value);
      }
      next.results = await Promise.all(results);
      next.linked = await link(review(next.passes), next.results);
    } catch (e) { failure = e; }
    if (device !== owner) return;
    const invalid = await owner.popErrorScope().catch(() => null);
    if (device !== owner) return;
    failure ??= invalid;
    const [old, live] = failure ? [fresh, kept] : [kept, fresh];
    for (const [text, entry] of old) {
      if (!live.has(text)) Promise.resolve(entry.value).then(v => v?.destroy?.(), () => {});
    }
    if (!failure) { kept = fresh; plan = next; }
    tell(failure ? ERROR : BUILT, failure?.message);
  }

  async function copy([call, w, h], owner, ticket) {
    const row = Math.ceil(w / 64) * 256;
    const buffer = owner.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const commands = owner.createCommandEncoder();
    commands.copyTextureToBuffer({ texture: made(plan.results, call) }, { buffer, bytesPerRow: row }, [w, h]);
    owner.queue.submit([commands.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    if (closed || device !== owner || ticket !== reading) { buffer.destroy(); return; }
    const from = new Uint8Array(buffer.getMappedRange()), pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) pixels.set(from.subarray(y * row, y * row + w * 4), y * w * 4);
    buffer.destroy();
    send(pixels, (p, n) => api.gpu_pixels(id, w, h, p, n));
  }

  function frame() {
    try { step(); } catch (e) { tell(ERROR, e.message); }
  }
  function step() {
    if (busy) return;
    const next = take(api.gpu_plan_size(id, devicePixelRatio), api.gpu_plan);
    if (next) {
      const owner = device;
      busy = true;
      serial++;
      build(next).finally(() => { if (device === owner) busy = false; });
      return;
    }
    const now = plan && take(api.gpu_frame_size(id), api.gpu_frame);
    if (!now) return;
    if (String(now.place) !== placed) {
      placed = String(now.place);
      const [x, y, w, h, ...clip] = now.place ?? [];
      sheet.style.cssText = now.place ? `left:${x}px;top:${y}px;width:${w}px;height:${h}px;clip-path:inset(${clip.map(v => `${v}px`).join(" ")})` : "visibility:hidden";
    }
    for (const [call, offset, ...slot] of now.write ?? []) device.queue.writeBuffer(made(plan.results, call), offset, load(slot));
    if (now.run?.length) {
      // Sized with the first frame, so the old picture stays up until there is a new one.
      if (sheet.width !== plan.size[0] || sheet.height !== plan.size[1]) [sheet.width, sheet.height] = plan.size;
      const from = performance.now(), queue = device.queue;
      queue.submit([encode(now.run.map(i => made(plan.linked, i)))]);
      if (api.gpu_time && !timing) {
        const owner = device;
        timing = true;
        queue.onSubmittedWorkDone().catch(() => {}).finally(() => {
          if (device === owner) {
            timing = false;
            if (!closed) api.gpu_time(id, performance.now() - from);
          }
        });
      }
    }
    if (now.read) {
      const owner = device, ticket = ++reading;
      copy(now.read, owner, ticket).catch(e => { if (!closed && device === owner && ticket === reading) tell(ERROR, e.message); });
    }
  }
  new IntersectionObserver(seen => tell(seen.at(-1).isIntersecting ? SHOWN : HIDDEN)).observe(sheet.parentElement);
  // At page start the module falls back at once. A browser that has WebGPU may still find a device after 1, 3 or 8 seconds.
  const later = waits => setTimeout(() => closed || open().catch(() => waits.length && later(waits)), waits.shift());
  open().catch(e => {
    tell(UNAVAILABLE, e.message);
    if (context && navigator.gpu) later([1000, 2000, 5000]);
  });
  return { frame, close() { closed = true; device?.destroy(); } };
}

// Optional sound on the audio thread. A module that exports audio_start also runs in an
// AudioWorklet, from the same bytes, so a note does not wait for a frame. Blood decides what the
// two messages between its copies hold: audio_events fills the one to the audio thread,
// audio_report the one that comes back to audio_played.
// Only the calls below are ever made there. Blood is told when the thread is ready, and when it
// cannot start or stops; the buffers in run() then play instead.
const AUDIO_CALLS = ["audio_start", "audio_apply", "audio_render", "audio_report"];
const AUDIO_LIMIT = 65536;
// This function is sent to the audio thread as text, so it can use nothing outside itself.
function audioThread() {
  registerProcessor("blood-audio", class extends AudioWorkletProcessor {
    constructor({ processorOptions: { wasm, calls, limit } }) {
      super();
      this.port.onmessage = ({ data }) => this.guard(() => {
        if (data instanceof ArrayBuffer) { this.spare.push(data); return; }
        this.bytes(this.inbox, data.length).set(data);
        if (!this.call.audio_apply(this.id, this.inbox, data.length)) throw new Error("Audio message refused");
      });
      this.guard(() => {
        const { exports } = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { blood_present_rgba() {} } });
        exports.__wasm_call_ctors?.();
        this.call = Object.fromEntries(calls.map(name => [name, exports[name]]));
        this.memory = exports.memory;
        [this.inbox, this.outbox] = [0, 0].map(() => exports.blood_alloc(limit, 16) >>> 0);
        this.id = this.call.audio_start(sampleRate);
        if (!this.id) throw new Error("Audio did not start");
        // Reports travel in these buffers, which come back, so a block makes no new ones.
        this.spare = Array.from({ length: 8 }, () => new ArrayBuffer(limit));
        this.turn = 0;
        this.limit = limit;
        this.port.postMessage("");
      });
    }
    guard(work) {
      if (this.closed) return;
      try { work(); } catch (e) { this.closed = true; this.port.postMessage(e.message || "Audio stopped"); }
    }
    bytes(p, n) { return new Uint8Array(this.memory.buffer, p, n); }
    process(_, [[left, right]]) {
      this.guard(() => {
        const n = left.length;
        if (n * 8 > this.limit || !this.call.audio_render(this.id, currentTime, this.outbox, n * 2)) throw new Error("Audio stopped");
        if (this.view?.buffer !== this.memory.buffer || this.view.length !== n * 2) {
          this.view = new Float32Array(this.memory.buffer, this.outbox, n * 2);
          this.halves = [this.view.subarray(0, n), this.view.subarray(n)];
        }
        left.set(this.halves[0]);
        right.set(this.halves[1]);
        if (++this.turn % 4 || !this.spare.length) return;
        const size = this.call.audio_report(this.id, this.outbox, this.limit);
        if (!size) return;
        const buffer = this.spare.pop();
        new Uint8Array(buffer).set(this.bytes(this.outbox, size));
        this.port.postMessage([buffer, size], [buffer]);
      });
      return !this.closed;
    }
  });
}
function createSpeaker(device, out, wasm, api, id, send) {
  const UNAVAILABLE = 0, READY = 1, LOST = 2;
  let node, ready = false, closed = false;
  const outbox = api.blood_alloc(AUDIO_LIMIT, 16) >>> 0;
  const tell = (kind, text = "") => send(encoder.encode(text), (p, n) => api.audio_event(id, kind, p, n));
  function relay() {
    if (!ready) return;
    const n = api.audio_events(id, outbox, AUDIO_LIMIT);
    if (n) node.port.postMessage(new Uint8Array(api.memory.buffer, outbox, n).slice());
  }
  function close(kind, text) {
    if (closed) return;
    closed = true;
    ready = false;
    clearTimeout(timer);
    if (node) { node.port.onmessage = null; node.port.close(); node.disconnect(); }
    api.blood_free(outbox, AUDIO_LIMIT);
    if (kind !== undefined) tell(kind, text);
  }
  const lose = text => close(ready ? LOST : UNAVAILABLE, text);
  const timer = setTimeout(() => lose("The audio thread did not answer"), 4000);
  async function open() {
    const source = `(${audioThread})()`;
    // A local file has an opaque origin. Its blob URL can be rejected by the worklet loader.
    if (location.protocol === "file:") {
      await device.audioWorklet.addModule("data:text/javascript," + encodeURIComponent(source));
    } else {
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      try { await device.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    }
    if (closed) return;
    node = new AudioWorkletNode(device, "blood-audio", { numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: { wasm, calls: AUDIO_CALLS, limit: AUDIO_LIMIT } });
    node.onprocessorerror = () => lose("The audio thread stopped");
    node.port.onmessage = ({ data }) => {
      if (typeof data === "string") {
        if (data) return lose(data);
        clearTimeout(timer);
        ready = true;
        tell(READY);
        return relay();
      }
      const [buffer, size] = data;
      send(new Uint8Array(buffer, 0, size), (p, n) => api.audio_played(id, device.outputLatency || device.baseLatency || 0, p, n));
      node.port.postMessage(buffer, [buffer]);
    };
    node.connect(out);
  }
  open().catch(e => lose(e.message));
  // While this is open the thread plays. Once it closes the buffers do.
  return { relay, close, get open() { return !closed; } };
}

// A file the page cannot start without. Its error carries the address.
const need = (url, heard) => read(url, undefined, undefined, undefined, undefined, undefined, heard)
  .catch(error => { error.file = url; throw error; });

// A page may have several local surfaces. Blood selects one numbered
// template and supplies its starting query before any assets are fetched.
// The entry module has no imports and cannot supply HTML or a fetch URL.
async function selectSurface(canvas, query) {
  const input = encoder.encode(query);
  if (input.length > 4096) throw new Error("View link is too long");
  const { instance: { exports: api } } = await WebAssembly.instantiate(await need(canvas.dataset.entry));
  const p = api.blood_alloc(input.length + 4097, 16) >>> 0, out = p + input.length;
  new Uint8Array(api.memory.buffer, p, input.length).set(input);
  const n = api.entry(p, input.length, out, 4097) >>> 0;
  if (!n || n > 4097) throw new Error("Invalid view link");
  const data = new Uint8Array(api.memory.buffer, out, n);
  if (data[0]) {
    const view = document.querySelector('template[data-panel="' + data[0] + '"]');
    const root = canvas.parentElement;
    if (!view?.content.querySelector("canvas[data-blood]")) throw new Error("Missing surface");
    root.replaceChildren(view.content.cloneNode(true));
    canvas = root.querySelector("canvas[data-blood]");
  }
  return [canvas, new TextDecoder().decode(data.subarray(1))];
}

async function run() {
  let query = location.search + location.hash;
  if (query && canvas.dataset.entry) [canvas, query] = await selectSurface(canvas, query);
  if (!query) query = canvas.dataset.default || "";
  const paths = canvas.dataset.files?.match(/\S+/g) ?? [];
  const sources = paths.concat(canvas.dataset.optionalFiles?.match(/\S+/g) ?? []);
  const deferred = new Set((canvas.dataset.defer?.match(/\d+/g) ?? []).map(Number));
  if ([...deferred].some(i => i >= 64 || i >= sources.length)) throw new Error("Invalid deferred file slot");
  const empty = new Uint8Array();
  // A page may show the main lines of its first picture while its files arrive. It gives their size, or the sizes
  // for each address that has such a picture. A template in it holds what only its own address shows.
  const opening = document.querySelector("[data-opening]");
  let sizes = {};
  try { sizes = JSON.parse(opening?.dataset.opening ?? "{}"); } catch {}
  if (sizes > 0) sizes = { "": sizes };
  const plain = Object.hasOwn(sizes, query);
  let arrived = 0;
  const heard = opening && ((received, size, chunk) => {
    try {
      const share = Math.min(1, (arrived += chunk.length) / (sizes[query] ?? sizes[""]));
      opening.style.setProperty("--share", share);
      if (share === 1) opening.dataset.arrived = "";
    } catch {} // The files come first.
  });
  if (plain) {
    for (const t of opening.querySelectorAll("template")) if (t.dataset.address === query) t.replaceWith(t.content);
    opening.dataset.plain = query;
  }
  const load = i => i < paths.length ? need(sources[i], heard) : read(sources[i]).catch(() => empty);
  // Start one declared whole file alongside the module for an exact page URL.
  // Blood still requests the slot. A different first view cancels the read.
  const hint = !location.hash && canvas.dataset.prime && JSON.parse(canvas.dataset.prime)[query];
  let early;
  if (deferred.has(hint)) {
    const task = new AbortController();
    early = { task, reply: fetch(sources[hint], { signal: task.signal }).catch(() => null) };
  }
  let wasm;
  const [{ instance }, ...assets] = await Promise.all([
    need(canvas.dataset.blood, heard).then(data => WebAssembly.instantiate(wasm = data, {
      env: { blood_present_rgba: present }
    })),
    ...sources.map((_, i) => deferred.has(i) ? empty : load(i))
  ]);
  const api = instance.exports;
  if (!api.audio_start) wasm = undefined;
  api.__wasm_call_ctors?.();
  const context = canvas.getContext("2d", { alpha: false });
  const alloc = n => api.blood_alloc(n, 16) >>> 0;
  const bytes = (p, n) => new Uint8Array(api.memory.buffer, p, n);
  function send(data, callback) {
    const n = data.length, p = alloc(n);
    try { bytes(p, n).set(data); return callback(p, n); }
    finally { api.blood_free(p, n); }
  }

  let id, buffer, length, image, density;
  // A module can lend its own pixels during present(). Only the synchronous
  // upload may use them. Other modules write into the host's transfer buffer.
  function present(p, n) {
    if ((n >>> 0) !== canvas.width * canvas.height * 4) throw new Error("Frame size mismatch");
    if (image?.data.buffer !== api.memory.buffer || image.data.byteOffset !== (p >>> 0)) {
      image = new ImageData(new Uint8ClampedArray(api.memory.buffer, p >>> 0, n), canvas.width, canvas.height);
    }
    context.putImageData(image, 0, 0);
    if (api.present) image = null;
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / Math.max(1, w * h)));
    const x = Math.max(1, Math.round(w * scale)), y = Math.max(1, Math.round(h * scale));
    const same = buffer && x === canvas.width && y === canvas.height;
    if (same && scale === density) return;
    if (id && !api.resize(id, x, y, scale)) throw new Error("Resize failed");
    density = scale;
    if (same) return;
    canvas.width = x;
    canvas.height = y;
    const size = api.present ? (api.read_spec ? 32768 : 4096) : x * y * 4;
    if (length !== size) {
      if (buffer) api.blood_free(buffer, length);
      length = size;
      buffer = alloc(length);
    }
    image = null;
  }
  const files = api.files?.() ?? 0n;
  // An older module still receives its complete asset list on a cache transition.
  if (deferred.size && (!api.want_files || !api.supply)) {
    await Promise.all([...deferred].map(async i => { assets[i] = await load(i); }));
    deferred.clear();
  }
  const give = data => send(data, (p, n) => api.append(files, p, n));
  for (const [i, file] of assets.entries()) {
    // An older module may let fewer files come later. What it refuses empty, it gets now.
    if (!give(file) && !(deferred.delete(i) && give(await load(i)))) throw new Error("Asset upload failed");
  }
  assets.length = 0;
  resize();
  id = send(encoder.encode(query), (p, n) =>
    api.start(files, canvas.width, canvas.height, density, p, n));
  if (!id) throw new Error("Invalid application data");

  // Blood selects slots in the static file list. Superseded replies cannot
  // reach the module. An empty slot reports an unavailable sample.
  const pending = new Map();
  function syncFiles(cancel = false) {
    if (!deferred.size) return;
    const want = cancel ? 0 : api.want_files(id), mask = typeof want === "bigint" ? want : BigInt(want >>> 0);
    for (const i of deferred) {
      if (!(mask & (1n << BigInt(i)))) {
        pending.get(i)?.abort();
        pending.delete(i);
      } else if (!pending.has(i)) {
        const range = api.file_range?.(id, i);
        const first = i === hint && !range && early;
        if (first) early = null;
        const task = first?.task ?? new AbortController();
        pending.set(i, task);
        // Allow a slow transfer to finish while bytes keep arriving.
        let last = performance.now();
        const timer = setInterval(() => {
          if (performance.now() - last >= 30000) task.abort();
        }, 2000);
        const size = api.supply_prefix && api.prefix_length?.(id, i);
        const result = read(sources[i], task.signal, range, first?.reply, size, prefix => {
          if (pending.get(i) === task) send(prefix, (p, n) => api.supply_prefix(id, i, p, n));
        }, (received, total, chunk) => {
          last = performance.now();
          if (first) heard?.(received, total, chunk);
          // A module may use the start of a file while the rest is on its way.
          if (pending.get(i) === task && !range) api.supply_part && send(chunk, (p, n) => api.supply_part(id, i, received - n, p, n));
          if (pending.get(i) === task) api.file_progress?.(id, i, received, total);
        }).catch(() => empty);
        result.then(data => {
          clearInterval(timer);
          if (pending.get(i) !== task) return;
          pending.delete(i);
          send(data, (p, n) => api.supply(id, i, p, n));
          if (api.read_spec) syncRead();
          syncFiles();
        });
      }
    }
  }
  syncFiles();
  early?.task.abort();
  early = null;

  function download() {
    const n = api.size?.(id);
    if (!n) return;
    const transfer = api.transfer?.(id, buffer, Math.min(length, 4096));
    const spec = transfer && JSON.parse(new TextDecoder().decode(bytes(buffer, transfer)));
    const p = alloc(n + 256);
    try {
      const size = api.take(id, p, 256, p + 256, n);
      if (!size) throw new Error("File transfer failed");
      const link = document.createElement("a");
      link.download = new TextDecoder().decode(bytes(p, size));
      if (spec) return handoff(spec, new File([bytes(p + 256, n)], link.download, { lastModified: 0 }), () => report(0, {}));
      link.href = URL.createObjectURL(new Blob([bytes(p + 256, n)]));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } finally { api.blood_free(p, n + 256); }
  }

  // Optional audio device. Buffer scheduling stays here. The module
  // supplies two 48 kHz planes and changes its stream ID to flush them.
  const framesPerBlock = 2048;
  let device, out, stream, next, pcm, speaker, waking = false, pressed = false;
  const queued = new Set();
  function flush() {
    for (const source of queued) { source.stop(); source.disconnect(); }
    queued.clear();
    next = 0;
  }
  // All sound of the page goes through `out`. In a hidden tab it fades away and the device sleeps; when the tab is
  // back, it wakes and fades in. The fade and its end are set on the clock of the sound, since timers run late there.
  const FADE = .01; // Seconds in which it falls to a third. After 50 ms less than a hundredth is left.
  let asleep = false, back = false, lull;
  function visible() {
    asleep = document.hidden;
    lull = undefined;
    if (!device) return;
    back = !asleep;
    if (back) {
      if (stream) device.resume().catch(failed);
      return;
    }
    out.gain.setTargetAtTime(0, device.currentTime, FADE);
    // A moment of nothing that is over when the fade is. Coming back before then leaves it without effect.
    const rest = lull = device.createBufferSource();
    rest.buffer = device.createBuffer(1, 1, 48000);
    rest.connect(out);
    rest.onended = () => {
      rest.disconnect();
      if (lull !== rest) return;
      flush();
      device.suspend().catch(() => {});
    };
    rest.start(device.currentTime + .06);
  }
  function failed() {
    flush();
    api.audio_fail(id);
    stream = undefined;
  }
  function sound() {
    if (!api.audio || asleep) return;
    if (waking) { pressed = true; return; }
    const requested = api.audio(id);
    if (requested === stream) return;
    flush();
    stream = requested;
    // Something new begins as it is meant to.
    if (back) { back = false; out.gain.setValueAtTime(1, device.currentTime); }
    if (!stream) { device?.suspend().catch(() => {}); return; }
    try {
      if (!device) {
        device = new AudioContext({ sampleRate: 48000 });
        out = device.createGain();
        out.connect(device.destination);
      }
      device.resume().catch(failed);
      if (wasm) { speaker = createSpeaker(device, out, wasm, api, id, send); wasm = undefined; }
    } catch { failed(); }
  }
  function fill(clock) {
    if (!stream || device?.state !== "running") return;
    if (back) {
      // What still sounds comes back at once. What ran out comes in with its next block.
      back = false;
      const now = device.currentTime;
      out.gain.setTargetAtTime(1, speaker?.open || next > now ? now : now + .008, FADE);
    }
    if (speaker?.open || !(stream > 0)) return;
    const count = framesPerBlock;
    pcm ??= alloc(count * 8);
    const now = device.currentTime;
    if (clock < 0) clock = now;
    next = Math.max(next, now + .008);
    while (next < now + .096) {
      if (!api.mix(id, next - clock, pcm, count * 2)) return failed();
      const node = device.createBufferSource();
      node.buffer = device.createBuffer(2, count, 48000);
      for (let i = 0; i < 2; i++) {
        node.buffer.copyToChannel(new Float32Array(api.memory.buffer, pcm + i * count * 4, count), i);
      }
      node.connect(out);
      node.onended = () => { queued.delete(node); node.disconnect(); };
      queued.add(node);
      node.start(next);
      next += node.buffer.duration;
    }
  }

  // The browser starts its audio service for the first AudioContext, and the page stands still for up to
  // seconds while it does. Listing the devices starts it in the background. It asks nobody, and the list is not used.
  // A press before that is done waits for it, at most 3 seconds, so the page can show that sound is on its way.
  const list = api.audio && navigator.mediaDevices?.enumerateDevices?.();
  if (list) {
    waking = true;
    Promise.race([list, new Promise(done => setTimeout(done, 3000))]).catch(() => {}).then(() => {
      waking = false;
      if (pressed) sound();
    });
  }

  // Optional OS services. The module requests access, consumes raw events
  // and chooses the resolution and cadence for any video frames it needs.
  const devices = new Map();
  if (api.services) {
    api.services(id, !isSecureContext ? 0 : (window.showOpenFilePicker ? 1 : 0) |
      (navigator.geolocation ? 2 : 0) | (navigator.mediaDevices?.getUserMedia ? 4 : 0));
    addEventListener("beforeunload", e => {
      if (api.dirty(id)) { e.preventDefault(); e.returnValue = ""; }
    });
  }
  const report = (key, error) => send(encoder.encode(error.name || ""),
    (p, n) => api.error(id, key, error.code || 0, p, n));
  function release(key) {
    const item = devices.get(key);
    devices.delete(key);
    item?.stop?.();
  }
  async function acquire(key) {
    const item = {};
    devices.set(key, item);
    const live = () => devices.get(key) === item;
    const fail = error => { if (live()) { release(key); report(key, error); } };
    try {
      if (key === 1) {
        const [handle] = await window.showOpenFilePicker();
        let prev, retry = 0;
        while (live()) {
          try {
            const file = await handle.getFile();
            if (!live()) return;
            if (!prev || prev.lastModified !== file.lastModified || prev.size !== file.size) {
              const view = file.size > api.watch_limit(id) ? new Uint8Array()
                : new Uint8Array(await file.slice(api.offset(id)).arrayBuffer());
              if (!live()) return;
              send(view, (p, n) => api.update(id, file.size, p, n));
              prev = file;
            }
            retry = 0;
          } catch (e) { if (e.name !== "NotReadableError" || ++retry > 4) throw e; }
          await new Promise(resolve => setTimeout(resolve, 350));
        }
      } else if (key === 2) {
        const geo = navigator.geolocation;
        const watch = geo.watchPosition(({ coords: c, timestamp }) => {
          if (live()) api.position(id, timestamp, c.latitude, c.longitude, c.accuracy, c.altitude ?? NaN);
        }, fail, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
        item.stop = () => geo.clearWatch(watch);
        if (!live()) item.stop();
      } else {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        const video = document.createElement("video");
        item.stop = () => { media.getTracks().forEach(t => t.stop()); video.srcObject = null; };
        if (!live() || document.hidden) { item.stop(); return; }
        media.getVideoTracks().forEach(t => t.addEventListener("ended", () => fail({ name: "Ended" }), { once: true }));
        video.playsInline = video.muted = true;
        video.srcObject = media;
        await video.play();
        const frame = document.createElement("canvas");
        const ctx = frame.getContext("2d", { willReadFrequently: true });
        item.read = time => {
          if (!video.videoWidth || video.readyState < 2) return;
          const size = api.video_size(id, time);
          if (!size) return;
          const scale = Math.min(1, size / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (frame.width !== w || frame.height !== h) { frame.width = w; frame.height = h; }
          try {
            ctx.drawImage(video, 0, 0, w, h);
            send(ctx.getImageData(0, 0, w, h).data, (p, n) => api.video(id, Date.now(), w, h, p, n));
          } catch (e) { fail(e); }
        };
      }
    } catch (e) { fail(e); }
  }
  function syncDevices(start = false) {
    if (!api.active) return;
    const wanted = api.active(id);
    for (const key of devices.keys()) if (!(wanted & key)) release(key);
    if (start) for (const key of [1, 2, 4]) if ((wanted & key) && !devices.has(key)) acquire(key);
  }

  // Platform services are optional. The module decides when to request a file,
  // the byte limit, how to interpret it and what to announce.
  const picker = document.querySelector("input[data-blood-file]");
  const live = document.querySelector("[data-blood-live]");
  let limit = api.file_limit?.() ?? 0;
  // The module issues one cancellable slice at a time. Keep File handles in
  // the browser until the module retires their batch. Never send local bytes
  // to a URL. The host only asks for the interval specified by the module.
  const batches = new Map();
  let slice;
  function choose(list) {
    if (!list.length) return;
    const files = Array.from(list);
    const names = files.map(f => ({ name: f.name, bytes: f.size }));
    const batch = send(encoder.encode(JSON.stringify(names)), (p, n) => api.select_files(id, p, n));
    if (batch) batches.set(batch, files);
    syncFiles();
    syncRead();
    focus();
    return batch;
  }
  function syncRead(cancel = false) {
    for (const key of batches.keys()) if (!api.keep_files(id, key)) batches.delete(key);
    const token = cancel ? 0n : api.read_spec(id, slice?.token ?? 0n, buffer, length);
    if (token === slice?.token) return;
    slice?.abort();
    slice = undefined;
    if (!token) return;
    const data = bytes(buffer, length);
    const spec = JSON.parse(new TextDecoder().decode(data.subarray(0, data.indexOf(0))));
    const task = new AbortController();
    slice = { token, abort: () => task.abort() };
    readSlice(slice, spec, task);
  }
  async function readSlice(job, { batch, index, address, start, length: count, whole }, task) {
    const timer = setTimeout(job.abort, 30000);
    let p, n = 0, info = empty, capacity = count;
    try {
      let body;
      if (!address) {
        body = batches.get(batch)[index].slice(start, start + count).stream();
      } else {
        const url = new URL(address);
        // Only an opted-in reader may open a development server on this device.
        const local = whole !== undefined && url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        if ((!local && url.protocol !== "https:") || url.username || url.password) return;
        const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
          cache: "no-store", signal: task.signal, method: count ? "GET" : "HEAD",
          headers: count ? { Range: `bytes=${start}-${start + count - 1}` } : {} });
        const get = key => r.headers.get(key) ?? "";
        info = encoder.encode(JSON.stringify({ status: r.status, cors: r.type === "cors", range: get("Content-Range"),
          length: get("Content-Length"), etag: get("ETag"), modified: get("Last-Modified"),
          cache: get("Cache-Control"), encoding: get("Content-Encoding") }));
        // A module can allow a bounded first read when a static host ignores Range.
        if (r.status === 200 && start === 0 && Number.isSafeInteger(whole) && whole > 0 && whole <= 16777216) {
          capacity = whole;
        } else if (r.status !== 206) return;
        if (!count || +get("Content-Length") > capacity) return;
        body = r.body;
      }
      p = alloc(capacity);
      n = await readInto(body, p, capacity, task.signal);
    } catch { info = empty; }
    finally {
      clearTimeout(timer);
      job.abort();
      const active = slice === job;
      try {
        if (active) {
          slice = undefined;
          send(info, (q, m) => api.read_reply(id, job.token, q, m, p || buffer, Math.max(0, n)));
        }
      } finally { if (p) api.blood_free(p, capacity); }
      if (active) { syncRead(); syncFiles(); }
    }
  }
  async function readInto(body, p, limit, signal) {
    const reader = body.getReader();
    let used = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw Error();
      if (done) return used;
      if (used + value.length > limit) return -1;
      bytes(p + used, value.length).set(value);
      used += value.length;
    }
  }
  // Optional bounded read. Blood chooses the URL, byte limit and request
  // lifetime. A replacement or a closed panel cancels the previous stream.
  let request;
  function syncRequest(cancel = false) {
    if (api.read_spec) return syncRead(cancel);
    if (!api.get_id) return;
    const serial = api.get_id(id);
    if (serial === request?.serial) return;
    request?.abort();
    request = undefined;
    if (serial) {
      const controller = new AbortController();
      request = { serial, abort: () => controller.abort() };
      receive(serial, controller);
    }
  }
  async function receive(serial, controller) {
    const limit = api.get_limit(), timer = setTimeout(() => controller.abort(), 30000);
    let p = 0, used = 0, status = 0;
    try {
      const n = api.get_url(id, buffer, Math.min(length, 4096));
      const url = new URL(new TextDecoder().decode(bytes(buffer, n)), location.href);
      const local = canvas.dataset.getOrigin === "self";
      if (local ? url.origin !== location.origin || !/^https?:$/.test(url.protocol)
                : url.protocol !== "https:" || url.origin !== canvas.dataset.getOrigin) return;
      const reply = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer",
        redirect: "error", cache: local ? "default" : "no-store", signal: controller.signal });
      if (reply.status !== 200) { status = reply.status; return; }
      if (+reply.headers.get("Content-Length") > limit) { status = 413; return; }
      p = alloc(limit);
      used = await readInto(reply.body, p, limit, controller.signal);
      status = used < 0 ? 413 : 200;
    } catch { status = controller.signal.aborted ? 408 : 0; }
    finally {
      clearTimeout(timer);
      controller.abort();
      try {
        if (request?.serial === serial) {
          request = undefined;
          api.reply(id, serial, status, p || buffer, status === 200 ? used : 0, Date.now());
          if (canvas.dataset.getOrigin === "self") queueMicrotask(syncRequest);
        }
      } finally { if (p) api.blood_free(p, limit); }
    }
  }
  // Optional WebCodecs device. The module supplies a frame at a time,
  // chooses the codec and consumes each encoded sample as it arrives.
  let running = 0;
  async function encodeVideo(job) {
    let device, p, size, failed = false, complete = false;
    const active = () => running === job && api.encoding(id) === job && !failed;
    try {
      const n = api.encoder_config(id, buffer, length);
      const { config, count, keyEvery } = JSON.parse(new TextDecoder().decode(bytes(buffer, n)));
      const { width, height, framerate } = config;
      if (!(await VideoEncoder.isConfigSupported(config)).supported || !active()) return;
      device = new VideoEncoder({
        error() { failed = true; },
        output(chunk, meta) {
          if (!active()) return;
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          const desc = new Uint8Array(meta.decoderConfig?.description);
          failed = !send(desc, (a, b) => send(data, (c, d) =>
            api.encoder_packet(id, job, chunk.timestamp, chunk.type === "key", a, b, c, d)));
        }
      });
      device.configure(config);
      size = 4 * width * height;
      p = alloc(size);
      const time = i => Math.round(i * 1e6 / framerate);
      for (let i = 0; i < count; i++) {
        await new Promise(requestAnimationFrame);
        if (!active() || !api.encoder_frame(id, job, p, size)) return;
        const frame = new VideoFrame(bytes(p, size), { format: "RGBA", codedWidth: width, codedHeight: height,
          timestamp: time(i), duration: time(i + 1) - time(i) });
        try { device.encode(frame, { keyFrame: !(i % keyEvery) }); }
        finally { frame.close(); }
        if (device.encodeQueueSize > 6) await device.flush();
      }
      await device.flush();
      complete = active();
    } catch { failed = true; }
    finally {
      if (p) api.blood_free(p, size);
      if (device && device.state !== "closed") device.close();
      if (running === job) { running = 0; api.encoder_done(id, job, complete); }
    }
  }

  function actions() {
    if (api.copy_link) {
      const n = api.copy_link(id, buffer, length);
      if (n) {
        const url = new URL(location.href);
        url.search = new TextDecoder().decode(bytes(buffer, n));
        url.hash = "";
        if (reduceFromLink) url.searchParams.set("reduced", "1");
        if (!navigator.clipboard) api.copied(id, false);
        else navigator.clipboard.writeText(url.href).then(() => api.copied(id, true), () => api.copied(id, false));
      }
    }
    const job = api.encoding?.(id);
    if (job && running !== job) { running = job; encodeVideo(job); }
    syncFiles();
    syncRequest();
    sound();
    speaker?.relay();
    syncDevices(true);
    if (api.transfer) download();
    const requested = picker && api.open_file?.(id);
    if (requested) { limit = requested; selected = api.file_id?.(id); picker.click(); }
    if (api.navigate && length >= 2048) {
      const n = api.navigate(id, buffer, 2048);
      if (n) {
        const url = new URL(new TextDecoder().decode(bytes(buffer, n)), location.href);
        if (url.protocol === "https:" || url.protocol === "http:") window.open(url.href, "_blank", "noopener");
      }
    }
  }
  let ticket = 0, selected;
  const uploadLimit = () => api.upload_limit?.(id) ?? api.file_limit();
  async function upload(file, limit, generation = api.file_id?.(id), meta) {
    if (!file || !limit || generation !== api.file_id?.(id)) return;
    const current = ++ticket, name = encoder.encode(file.name);
    let data = new Uint8Array(), error = file.size > limit ? 1 : 0;
    if (!error) {
      try { data = new Uint8Array(await file.arrayBuffer()); }
      catch { error = 2; }
    }
    if (ticket !== current || generation !== api.file_id?.(id)) return;
    const accepted = send(name, (p, n) => send(data, (q, m) => meta
      ? send(meta, (r, k) => api.deliver(id, p, n, q, m, r, k, error))
      : api.upload(id, p, n, q, m, error)));
    syncRequest();
    const rate = !accepted && !error && data.length && api.decode_rate?.(id);
    if (rate) {
      // Only ask the platform for a codec when the module cannot read the file.
      try {
        const audio = await new OfflineAudioContext(2, 1, rate).decodeAudioData(data.buffer);
        const { numberOfChannels: c, length: frames } = audio;
        if (ticket !== current || !api.channels(id, c, frames)) return;
        const size = c * frames * 4, q = alloc(size);
        try {
          for (let i = 0; i < c; i++) {
            new Float32Array(api.memory.buffer, q + i * frames * 4, frames).set(audio.getChannelData(i));
          }
          send(name, (p, n) => api.decoded(id, p, n, q, frames * c, c));
        } finally { api.blood_free(q, size); }
      } catch { /* The module has already reported the failed upload. */ }
    }
    focus();
  }
  picker?.addEventListener("change", () => {
    const generation = selected;
    selected = undefined;
    if (api.select_files) choose(picker.files);
    else upload(picker.files[0], limit, generation);
    picker.value = "";
  });
  picker?.addEventListener("cancel", () => {
    if (selected === api.file_id?.(id)) api.cancel_file?.(id);
    selected = undefined;
  });
  if (picker && (api.select_files || api.file_limit)) {
    addEventListener("dragover", e => e.preventDefault());
    addEventListener("drop", e => {
      e.preventDefault();
      if (api.select_files) choose(e.dataTransfer.files);
      else upload(e.dataTransfer.files[0], uploadLimit());
    });
  }
  const input = document.querySelector("[data-blood-input]");
  // At every letter the browser scrolls to the hidden input, so on a page that scrolls it has to stand where the
  // person writes: at the last press, or after a key in the middle of what is in view.
  let spot;
  const place = () => {
    if (document.documentElement.scrollHeight <= innerHeight + 1) return;
    const view = globalThis.visualViewport, middle = view ? view.offsetTop + view.height / 2 : innerHeight / 2;
    const top = spot === undefined ? middle : spot - scrollY;
    input.style.top = `${Math.round(parseFloat(getComputedStyle(input).top) + top - input.getBoundingClientRect().top)}px`;
  };
  const focus = () => {
    const writes = input && api.text_input?.(id);
    if (writes) place();
    (writes ? input : canvas).focus({ preventScroll: true });
  };
  let reduceFromLink = false;
  function route(event) {
    reduceFromLink = new URLSearchParams(location.search).get("reduced") === "1";
    if (api.route && (event || !api.query_string)) send(encoder.encode(location.search + location.hash), (p, n) => api.route(id, p, n));
    syncFiles();
    syncRequest();
    focus();
  }
  route();
  addEventListener("hashchange", route);
  if (api.query_string) addEventListener("popstate", route);

  // Receive one file selection from a same-origin tab opened with noopener.
  // Blood validates the one-use channel name and chooses which slices to read.
  const channelSize = api.inbox_files?.(id, buffer, 256);
  if (channelSize && globalThis.BroadcastChannel) {
    const channel = new BroadcastChannel(new TextDecoder().decode(bytes(buffer, channelSize)));
    const close = () => { clearTimeout(timer); channel.close(); removeEventListener("pagehide", close); };
    const timer = setTimeout(close, 25000);
    addEventListener("pagehide", close);
    history.replaceState(history.state, "", location.pathname + location.search);
    channel.onmessage = ({ data }) => {
      if (!Array.isArray(data) || !data.length || !data.every(f => f instanceof File)) return;
      if (choose(data)) channel.postMessage("received");
      close();
    };
    channel.postMessage("ready");
  }
  // Match a module-requested, one-use reply port to this window's opener.
  const count = api.inbox?.(id, buffer, 256);
  if (count) {
    const protocol = new TextDecoder().decode(bytes(buffer, count));
    const generation = api.file_id(id), sender = window.opener;
    const { port1, port2 } = new MessageChannel();
    const cancel = () => { clearTimeout(timer); port1.close(); removeEventListener("pagehide", cancel); };
    const fail = () => {
      cancel();
      if (generation === api.file_id(id)) api.deliver(id, 0, 0, 0, 0, 0, 0, 2);
    };
    const timer = setTimeout(fail, 60000);
    addEventListener("pagehide", cancel);
    port1.onmessageerror = fail;
    port1.onmessage = ({ data }) => {
      cancel();
      if (!(data?.file instanceof File)) return fail();
      const { file, ...rest } = data;
      let meta;
      try { meta = encoder.encode(JSON.stringify(rest)); } catch { return fail(); }
      if (meta.length > 16384 || encoder.encode(file.name).length > 4096) return fail();
      upload(file, uploadLimit(), generation, meta);
    };
    history.replaceState(null, "", location.pathname);
    window.opener = null;
    try { sender.postMessage(protocol, location.origin, [port2]); }
    catch { port2.close(); fail(); }
  }
  new ResizeObserver(resize).observe(canvas);
  // Optional: takes says if a finger or a wheel gesture that starts here belongs to the page. If not, the browser scrolls.
  let touched = true;
  const takes = e => {
    if (!api.takes) return true;
    const r = canvas.getBoundingClientRect();
    return !!api.takes(id, (e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height,
      e.deltaX ?? 0, e.deltaY ?? 0, e.type === "wheel");
  };
  ["pointermove", "pointerdown", "pointerup", "pointercancel", "pointerleave"].forEach((event, phase) => {
    canvas.addEventListener(event, e => {
      if (!e.isPrimary && !api.contact) return;
      if (event === "pointerdown") {
        touched = e.pointerType !== "touch" || takes(e);
        if (touched) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); }
      }
      const rect = canvas.getBoundingClientRect();
      (api.contact ?? api.pointer)(id, phase, (e.clientX - rect.left) * canvas.width / rect.width,
        (e.clientY - rect.top) * canvas.height / rect.height, e.shiftKey || (e.button === 1 && canvas.hasAttribute("data-middle-pan")), e.pointerId, e.pointerType === "touch");
      if (event === "pointerdown") sound();
      if (event === "pointerup") { spot = e.clientY + scrollY; focus(); actions(); }
      speaker?.relay();
    });
  });
  // After a tap that the browser keeps for itself comes a mouse press, which would give the keyboard to the canvas
  // and close the one on the screen.
  canvas.addEventListener("mousedown", e => { if (input && document.activeElement === input) e.preventDefault(); });
  if (api.takes) {
    canvas.style.touchAction = "pan-y";
    // Right after pointerdown, and before the browser starts to scroll.
    canvas.addEventListener("touchstart", e => { if (e.cancelable && touched) e.preventDefault(); }, { passive: false });
  }
  // The first event after a pause decides for the whole wheel gesture, wherever on the page it is.
  let rolls = true, rolled = -1e9;
  const zooms = e => e.ctrlKey || e.metaKey;
  if (api.takes) addEventListener("wheel", e => {
    if (zooms(e)) return;
    if (e.timeStamp - rolled > 200) rolls = e.target === canvas && takes(e);
    rolled = e.timeStamp;
  }, { capture: true, passive: true });
  if (api.wheel) canvas.addEventListener("wheel", e => {
    if (api.takes && !zooms(e) && !(rolls && e.cancelable)) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    api.wheel(id, (e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height,
      e.deltaX, e.deltaY, e.deltaMode, e.ctrlKey);
  }, { passive: false });
  function key(value, committed = false, shift = false) {
    send(encoder.encode(value), (p, n) => api.key(id, p, n, committed, shift));
    focus();
    actions();
  }
  for (const el of [canvas, input]) el?.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    if (e.key === "Tab" || el === canvas) spot = undefined;
    if (e.key === "Tab") { if (api.tab?.(id, e.shiftKey)) { e.preventDefault(); focus(); } return; }
    if (el === input && (e.key.length === 1 || e.key === "Unidentified")) return;
    e.preventDefault();
    key(e.key, false, e.shiftKey);
  });
  // Optional key releases. No name means that every key is up: the host says so once at the start,
  // so a module knows releases will come, and whenever the page loses the keyboard.
  if (api.key_up) {
    const up = (value = "") => { send(encoder.encode(value), (p, n) => api.key_up(id, p, n)); speaker?.relay(); };
    up();
    canvas.addEventListener("keyup", e => up(e.key));
    canvas.addEventListener("blur", () => up());
    addEventListener("blur", () => up());
  }
  // Optional: front hears whether the window has the keyboard, once at the start and then whenever that changes.
  // A window without it can still be in view, beside another one.
  if (api.front) {
    let was;
    const tell = () => { const on = document.hasFocus(); if (on !== was) api.front(id, was = on); };
    tell();
    for (const event of ["focus", "blur"]) addEventListener(event, tell);
  }
  input?.addEventListener("beforeinput", e => {
    if (e.inputType === "deleteContentBackward" && !e.isComposing) {
      e.preventDefault();
      key("Backspace");
    }
  });
  input?.addEventListener("input", e => {
    if (e.isComposing) return;
    key(input.value, true);
    input.value = "";
  });

  for (const button of document.querySelectorAll("button[data-key]")) {
    button.addEventListener("click", () => { spot = undefined; key(button.dataset.key); });
  }
  const links = document.querySelectorAll("[data-mode]:not([aria-current=page])");
  let active;
  // Optional browser I/O. Each request is one atomic transaction over a
  // JSON index and a text record with binary blocks. The module owns the
  // schema, checks every row and supplies each block only when requested.
  function storage() {
    if (!api.store_pending?.(id)) return;
    let db, tx, ended = false, failure = 1;
    const finish = code => {
      if (ended) return;
      ended = true;
      removeEventListener("pagehide", cancel);
      db?.close();
      api.store_done(id, code);
    };
    function cancel() { try { tx?.abort(); } finally { finish(1); } }
    function row(kind, key, offset, body) {
      if (ended || body.length > 8388608 || !send(encoder.encode(key), (p, n) =>
          send(body, (q, m) => api.store_record(id, kind, p, n, offset, q, m)))) throw Error();
    }
    function read(req, fn) {
      req.onsuccess = () => {
        if (ended) return;
        try { fn(req.result); } catch { failure = 3; tx.abort(); }
      };
    }
    try {
      const p = alloc(32768);
      let spec;
      try {
        const n = send(encoder.encode(crypto.randomUUID()), (q, m) => api.store_request(id, q, m, Date.now(), p, 32768));
        spec = JSON.parse(new TextDecoder().decode(bytes(p, n)));
      } finally { api.blood_free(p, 32768); }
      const { key, tables, action } = spec;
      const req = indexedDB.open(spec.db, 1);
      addEventListener("pagehide", cancel);
      req.onupgradeneeded = () => { for (const name of tables) req.result.createObjectStore(name); };
      req.onerror = req.onblocked = () => finish(1);
      req.onsuccess = () => {
        db = req.result;
        if (ended) return db.close();
        try {
          const write = action === "put" || action === "delete";
          tx = db.transaction(tables, write ? "readwrite" : "readonly");
          tx.onabort = () => finish(tx.error?.name === "QuotaExceededError" ? 2 : failure);
          tx.oncomplete = () => finish(0);
          const index = tx.objectStore(tables[0]), data = tx.objectStore(tables[1]);
          const header = (k, v) => row(0, k, 0, encoder.encode(JSON.stringify(v ?? null)));
          if (action === "list") return read(index.openCursor(), c => {
            if (c) { header(c.key, c.value); c.continue(); }
          });
          const range = IDBKeyRange.bound([key], [key, []]);
          read(index.get(key), prev => {
            header(key, prev);
            if (!write) return read(data.get(key), value => {
              if (typeof value !== "string") throw Error();
              row(1, key, 0, encoder.encode(value));
              read(data.openCursor(range), c => {
                if (!c) return;
                const [, label, offset] = c.key;
                if (c.key.length !== 3 || offset !== (offset >>> 0) || !(c.value instanceof ArrayBuffer)) throw Error();
                row(2, JSON.stringify(label), offset, new Uint8Array(c.value));
                c.continue();
              });
            });
            data.delete(range);
            if (action === "delete") { index.delete(key); data.delete(key); return; }
            index.put(spec.row, key);
            function writePart(i) {
              if (i === spec.parts.length) return;
              const [suffix, len] = spec.parts[i], ptr = alloc(len);
              try {
                if (!api.store_part(id, i, ptr, len)) throw Error();
                const part = bytes(ptr, len);
                const put = suffix.length
                  ? data.put(part.slice().buffer, [key, ...suffix])
                  : data.put(new TextDecoder().decode(part), key);
                read(put, () => writePart(i + 1));
              } finally { api.blood_free(ptr, len); }
            }
            writePart(0);
          });
        } catch { cancel(); }
      };
    } catch { finish(1); }
  }
  const sheet = api.gpu_plan && document.querySelector("canvas[data-blood-gpu]");
  const stage = sheet && createStage(sheet, api, id, bytes, send);
  // Optional still-image codec. The module validates the encoded frame
  // and owns the request ID. Copy out before awaiting the browser.
  let decoding = false;
  async function decodeImage() {
    if (decoding) return;
    const size = api.image_size(id);
    if (!size) return;
    const p = alloc(size);
    let token, blob, bitmap, data, width = 0, height = 0;
    try {
      token = api.image_read(id, p, size);
      if (!token) return;
      blob = new Blob([bytes(p, size)]);
    } finally { api.blood_free(p, size); }
    decoding = true;
    try {
      bitmap = await createImageBitmap(blob);
      width = bitmap.width;
      height = bitmap.height;
      if (width * height > 4194304) throw Error();
      const tmp = document.createElement("canvas");
      tmp.width = width;
      tmp.height = height;
      const ctx = tmp.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      data = ctx.getImageData(0, 0, width, height).data;
    } catch { data = empty; }
    finally { bitmap?.close(); decoding = false; }
    if (!send(data, (q, n) => api.image_ready(id, token, width, height, q, n))) decodeImage();
  }

  // Optional: view hears which rows of the canvas the window shows, in canvas pixels, before the frame in which they change.
  let shown = [];
  function look() {
    const r = canvas.getBoundingClientRect(), k = canvas.height / r.height;
    const top = Math.max(0, -r.top) * k, bottom = Math.min(r.height, innerHeight - r.top) * k;
    if (top !== shown[0] || bottom !== shown[1]) api.view(id, ...(shown = [top, bottom]));
  }

  function paint(time) {
    if (api.view) look();
    const clock = stream && device?.state === "running" ? device.currentTime : -1;
    if (devices.size) { syncDevices(); devices.get(4)?.read?.(time / 1000); }
    const quiet = reduceFromLink || reduced.matches;
    const changed = api.present
      ? api.present(id, time / 1000, quiet, clock, Date.now())
      : api.frame(id, time / 1000, quiet, buffer, length, clock, Date.now());
    if (device) { sound(); speaker?.relay(); fill(clock); }
    if (changed) {
      syncFiles();
      if (api.read_spec) syncRead();
      if (api.image_size) decodeImage();
      if (!api.present) present(buffer, length);
      // What a page shows first may need a file that the module itself asks for. The main lines stay until it is here.
      if (!status.hidden && !(plain && pending.has(hint))) {
        status.hidden = true;
        document.body.dataset.ready = "";
        if (live?.dataset.opened) live.textContent = live.dataset.opened;
      }
      download();
      storage();
      if (live && api.announce) {
        const n = api.announce(id, buffer, Math.min(length, 1024));
        if (n) {
          const label = new TextDecoder().decode(bytes(buffer, n));
          if (live.textContent !== label) live.textContent = label;
        }
      }
      // Combine the module's query with the host motion preference.
      if (api.query_string) {
        const n = api.query_string(id, buffer, Math.min(length, 4096));
        if (n) {
          const url = new URL(location.href);
          url.search = new TextDecoder().decode(bytes(buffer, n));
          if (reduceFromLink) url.searchParams.set("reduced", "1");
          if (url.search !== location.search) history.replaceState(history.state, "", url);
        }
      }
      const mode = api.mode?.(id);
      if (mode !== active) {
        active = mode;
        for (const link of links) link.setAttribute("aria-current", String(+link.dataset.mode === mode));
      }
    }
    stage?.frame();
    agents?.turn();
    requestAnimationFrame(paint);
  }
  // Optional: agents read and work the controls of the page. See blood_agent.js.
  const agents = api.agent && (await import("./blood_agent.js")).openAgent({
    api, id, canvas, reduced: () => reduceFromLink || reduced.matches, after: actions
  });
  paint(performance.now());
  if (deferred.size) addEventListener("pageshow", () => syncFiles());
  if (api.read_spec) addEventListener("pageshow", () => syncRead());
  if (api.hidden || api.audio) document.addEventListener("visibilitychange", () => {
    visible();
    if (!asleep || !api.hidden) return;
    api.hidden(id); syncRequest(); syncDevices(); speaker?.relay();
  });
  addEventListener("pagehide", e => {
    ++ticket;
    syncFiles(true);
    api.hidden?.(id);
    syncRequest(true);
    api.disconnect?.(id);
    for (const key of devices.keys()) release(key);
    if (!e.persisted && device) {
      flush();
      speaker?.close();
      device.close();
      if (pcm) api.blood_free(pcm, framesPerBlock * 8);
    }
    if (!e.persisted) { agents?.close(); stage?.close(); api.stop(id); api.blood_free(buffer, length); }
  });
}

// No Blood runs when the start fails, so the page says it here. The styles
// are set here too because not every page has the shared sheet.
function failed(error) {
  console.error(error.file ?? "", error);
  const add = (parent, name, css, text) => {
    const e = document.createElement(name);
    e.style.cssText = css;
    e.textContent = text;
    return parent.appendChild(e);
  };
  if (!status.isConnected) { status.role = "status"; canvas.after(status); }
  status.hidden = false;
  status.ariaLive = "off";
  status.replaceChildren();
  // The reading face is one of the page's own files. Without it the system's sans stands in.
  const face = canvas.dataset.files?.match(/\S*Inter-Medium\.woff2/);
  if (face) new FontFace("Inter", `url("${face[0]}")`, { weight: "500" }).load().then(f => document.fonts.add(f), () => {});
  status.style.cssText = "font:500 15px/1.5 Inter,system-ui,sans-serif;box-sizing:border-box;padding:0 16px;overflow-wrap:anywhere;text-wrap:balance";
  const alert = add(status, "span", "display:block", "");
  alert.role = "alert";
  const line = add(alert, "span", "display:block", "");
  // The cross that stands before every failure, so the words are told from others by its shape.
  add(line, "span", "display:inline-block;width:12px;height:12px;margin-right:8px;vertical-align:-1px;background:currentColor;" +
    "clip-path:polygon(14% 0,50% 36%,86% 0,100% 14%,64% 50%,100% 86%,86% 100%,50% 64%,14% 100%,0 86%,36% 50%,0 14%)", "");
  line.append(error.file ? "Could not open this page. A file did not arrive." : "Could not open this page.");
  add(alert, "small", "display:block;margin-top:6px;font-size:13px;font-weight:400;opacity:.7", error.file?.split("/").pop() ?? error.message);
  // Neither a bad link nor a browser without WebAssembly gets better by itself.
  if (!globalThis.WebAssembly || /view link/i.test(error.message)) return;
  add(status, "button", "margin-top:20px;min-height:44px;padding:0 20px;pointer-events:auto;cursor:pointer;" +
    "font:inherit;background:#11171b;border:1px solid #334047;color:#e6ece8", "Try again").onclick = () => location.reload();
}

if (canvas) run().catch(failed);
