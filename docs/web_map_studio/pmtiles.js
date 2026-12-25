// PMTiles v3. The byte source owns I/O, the index only requests validated
// spans. Local files stay in the browser. No map service or access token.
const MiB = 1 << 20;
const check = (condition, reason) => {
  if (!condition) throw new Error(reason);
};

export function tileId(z, x, y) {
  const n = 2 ** z;
  check(Number.isInteger(z) && z >= 0 && z <= 26 && [x,y].every(v =>
    Number.isInteger(v) && v >= 0 && v < n), "Invalid XYZ coordinate");
  let id = (n * n - 1) / 3;
  for (let s = n / 2; s >= 1; s /= 2) {
    const a = x & s ? 1 : 0, b = y & s ? 1 : 0;
    id += s * s * ((3 * a) ^ b);
    if (!b) {
      if (a) { x = n - 1 - x; y = n - 1 - y; }
      [x, y] = [y, x];
    }
  }
  return id;
}

export async function collect(stream, limit) {
  const reader = stream.getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.length;
      check(size <= limit, "Size limit exceeded");
      parts.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  }
  const bytes = new Uint8Array(size);
  let pos = 0;
  for (const part of parts) { bytes.set(part, pos); pos += part.length; }
  return bytes;
}

export async function unpack(data, codec, limit) {
  if (codec === 1) {
    check(data.length <= limit, "Size limit exceeded");
    return data;
  }
  check(codec === 2, "Use gzip or uncompressed PMTiles data");
  // Keep decoded input in memory. WebKit can disable Blob reads when offline.
  const input = new ReadableStream({
    start(controller) { controller.enqueue(data); controller.close(); }
  });
  return collect(input.pipeThrough(new DecompressionStream("gzip")), limit);
}

// Callers can discard a stale index without treating a decompression or
// geometry error as a reason to contact the server again.
export class HttpRangeError extends Error {}

// A small static server may ignore Range. Accept a bounded full response on
// the initial read only. Never start a world-sized download as a fallback.
export class RangeSource {
  constructor(input, signal, fallback=16*MiB, cacheMode="default", {immutable=false}={}) {
    this.immutable=immutable;
    this.fallback=fallback;
    this.cacheMode=cacheMode;
    this.file = input instanceof Blob ? input : null;
    this.buffer = input instanceof Uint8Array ? input : null;
    this.size = this.buffer?.byteLength ?? this.file?.size;
    this.url = this.file || this.buffer ? "" : input;
    this.signal = signal;
  }

  // Some immutable object stores expose Content-Length and Last-Modified
  // over CORS but omit Content-Range. Callers must opt in for a known
  // provider. Require a 206, a matching HEAD and an exact byte count.
  async readImmutable(response,start,length,initial,signal) {
    const modified=response.headers.get("Last-Modified");
    const valid=r=>r.url===this.url&&!r.redirected&&
      /(?:^|,)\s*immutable\s*(?:,|$)/i.test(r.headers.get("Cache-Control")||"")&&
      r.headers.get("Last-Modified")===modified;
    let size=this.size;
    try {
      if(!valid(response)||!Number.isFinite(Date.parse(modified))||(!initial&&modified!==this.tag))
        throw new HttpRangeError("Missing or changed survey version. Reopen the source.");
      if(initial){
        const head=await fetch(this.url,{method:"HEAD",signal,credentials:"omit",
          referrerPolicy:"no-referrer",cache:"no-store",redirect:"error"});
        size=Number(head.headers.get("Content-Length"));
        if(head.status!==200||!valid(head)||!Number.isSafeInteger(size)||size<=0)
          throw new HttpRangeError("Unable to verify the size of this survey.");
      }
      const count=Math.min(length,size-start);
      if(!Number.isSafeInteger(count)||count<=0||(!initial&&count!==length)||
        Number(response.headers.get("Content-Length"))!==count)
        throw new HttpRangeError("The survey returned an unexpected byte count.");
      const bytes=await collect(response.body,count);
      if(bytes.length!==count)throw new HttpRangeError("Truncated survey range.");
      this.size=size;this.tag=modified;
      return bytes;
    } catch(e) {
      if(!response.bodyUsed)await response.body?.cancel().catch(()=>{});
      throw e;
    }
  }

  async read(start, length, initial = false, signal = this.signal) {
    signal?.throwIfAborted();
    if (this.file) {
      const bytes = new Uint8Array(await this.file.slice(start, start + length).arrayBuffer());
      check(initial || bytes.length === length, "Short file read");
      return bytes;
    }
    if (this.buffer) {
      const bytes = this.buffer.subarray(start, start + length);
      check(initial || bytes.length === length, "Short buffer read");
      return bytes;
    }
    const end = start + length - 1;
    const response = await fetch(this.url, {signal, cache:this.cacheMode, credentials: "omit", referrerPolicy:"no-referrer",
      headers: {Range: `bytes=${start}-${end}`}});
    if (initial && response.status === 200) {
      const max = this.fallback;
      if(!max){
        await response.body?.cancel();
        throw new Error("This server must support HTTP byte ranges. Try a local file.");
      }
      if (Number(response.headers.get("Content-Length")) > max) {
        await response.body.cancel();
        throw new Error("Large files require HTTP byte ranges");
      }
      this.buffer = await collect(response.body, max);
      this.size = this.buffer.length;
      return this.buffer.subarray(0, length);
    }
    if (this.immutable && response.type==="cors" && response.status===206 && !response.headers.has("Content-Range"))
      return this.readImmutable(response,start,length,initial,signal);
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/i.exec(response.headers.get("Content-Range"));
    const tag = response.headers.get("ETag") || response.headers.get("Last-Modified");
    let problem;
    if (response.status !== 206) problem = `Expected 206, received HTTP ${response.status}.`;
    else if (!range) problem = "Expose Content-Range and allow CORS for remote files.";
    else if (!initial && (+range[3] !== this.size || (this.tag && this.tag !== tag)))
      problem = "The source changed during reading. Reopen it to refresh the index.";
    else if (!Number.isSafeInteger(+range[3]) || +range[1] !== start || +range[2] < start ||
        +range[2] !== Math.min(end, +range[3] - 1)) problem = "The response covers different bytes.";
    if (problem) {
      await response.body?.cancel();
      throw new HttpRangeError("Invalid HTTP range. " + problem);
    }
    const bytes = await collect(response.body, length);
    if (bytes.length !== +range[2] - start + 1) throw new HttpRangeError("Truncated HTTP range");
    this.size = +range[3];
    this.tag = tag;
    return bytes;
  }
}

export function readHeader(bytes, size) {
  check(bytes.length >= 127 && new TextDecoder().decode(bytes.subarray(0, 7)) === "PMTiles" &&
    bytes[7] === 3, "Expected a PMTiles v3 archive");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const number = p => {
    const n = Number(view.getBigUint64(p, true));
    check(Number.isSafeInteger(n), "Archive exceeds integer precision");
    return n;
  };
  const degree = p => view.getInt32(p, true) / 1e7;
  const parts = [8,24,40,56].map(p => ({offset: number(p), length: number(p+8)}));
  const [root, meta, leaves, tiles] = parts;
  let last = 127;
  for (const p of parts.filter(p => p.length).sort((a,b) => a.offset - b.offset)) {
    check(p.offset >= last && p.length <= size - p.offset, "Overlapping or truncated PMTiles sections");
    last = p.offset + p.length;
  }
  check(root.length && root.offset + root.length <= 16384, "Invalid PMTiles root directory");
  check(bytes[100] <= bytes[101] && bytes[101] <= 26, "Supported zoom range is 0–26");
  const bounds=[degree(102), degree(106), degree(110), degree(114)];
  check(bounds[0]>=-180 && bounds[0]<=bounds[2] && bounds[2]<=180 &&
        bounds[1]>=-90 && bounds[1]<=bounds[3] && bounds[3]<=90 &&
        Math.abs(degree(119))<=180 && Math.abs(degree(123))<=90,"Invalid PMTiles geographic bounds");
  return {
    root, meta, leaves, tiles, count: number(72), internal: bytes[97], compression: bytes[98],
    type: bytes[99], minZoom: bytes[100], maxZoom: bytes[101],
    bounds,
    center: [degree(119), degree(123), bytes[118]],
  };
}

export function readDirectory(bytes, header) {
  let pos = 0;
  function read() {
    let v = 0;
    for (let shift = 0; shift <= 49; shift += 7) {
      check(pos < bytes.length, "Truncated directory");
      const b = bytes[pos++];
      v += (b & 127) * 2 ** shift;
      check(Number.isSafeInteger(v), "Unsafe directory integer");
      if (b < 128) return v;
    }
    throw new Error("Invalid directory integer");
  }
  const n = read();
  check(n && n <= (bytes.length - pos) / 4 && n <= 262144, "Invalid directory size");
  let id = 0;
  const entries = Array.from({length:n}, () => ({id: id += read()}));
  for (const e of entries) e.run = read();
  for (const e of entries) e.length = read();
  let prev;
  for (const e of entries) {
    const raw = read();
    check(raw || prev, "First offset must be explicit");
    e.offset = raw ? raw - 1 : prev.offset + prev.length;
    const area = e.run ? header.tiles : header.leaves;
    check(e.length && e.length <= area.length - e.offset, "Entry outside its section");
    check(Number.isSafeInteger(e.id + e.run) &&
      (!prev || e.id >= prev.id + Math.max(1, prev.run)), "Overlapping directory entries");
    prev = e;
  }
  check(pos === bytes.length, "Trailing directory data");
  return entries;
}

function find(entries, id) {
  let lo = 0, hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (entries[mid].id <= id) lo = mid + 1;
    else hi = mid;
  }
  const e = entries[lo - 1];
  return e && (!e.run || id - e.id < e.run) ? e : null;
}

export class PMTiles {
  static async open(input, signal) {
    const source = new RangeSource(input, signal);
    const first = await source.read(0, 16384, true);
    const h = readHeader(first, source.size);
    const root = first.subarray(h.root.offset, h.root.offset + h.root.length);
    const index = readDirectory(await unpack(root, h.internal, 4 * MiB), h);
    return new PMTiles(source, h, index);
  }

  constructor(source, header, index) {
    this.source = source;
    this.header = header;
    this.index = index;
    this.cache = new Map();
  }

  async metadata() {
    const h = this.header;
    if (!h.meta.length) return {};
    check(h.meta.length <= MiB, "Metadata too large");
    const bytes = await this.source.read(h.meta.offset, h.meta.length);
    return JSON.parse(new TextDecoder().decode(await unpack(bytes, h.internal, 4 * MiB)));
  }

  async leaf(e) {
    const h = this.header;
    check(e.length <= 4 * MiB, "Leaf directory too large");
    const bytes = await this.source.read(h.leaves.offset + e.offset, e.length);
    return readDirectory(await unpack(bytes, h.internal, 8 * MiB), h);
  }

  async locate(z,x,y) {
    const h = this.header;
    const id = tileId(z,x,y);
    if (z < h.minZoom || z > h.maxZoom) return null;
    let entries = this.index;
    for (let depth = 0; depth < 4; ++depth) {
      const e = find(entries, id);
      if (!e) return null;
      if (e.run) return {offset:h.tiles.offset + e.offset, length:e.length};
      const key = `${e.offset}/${e.length}`;
      if (!this.cache.has(key)) {
        if (this.cache.size >= 8) this.cache.delete(this.cache.keys().next().value);
        this.cache.set(key, this.leaf(e).catch(err => { this.cache.delete(key); throw err; }));
      }
      entries = await this.cache.get(key);
    }
    throw new Error("Too many PMTiles directory levels");
  }

  async tile(z,x,y) {
    const span = await this.locate(z,x,y);
    if (!span) return null;
    check(span.length <= 16 * MiB, "Tile too large");
    const bytes = await this.source.read(span.offset, span.length);
    return unpack(bytes, this.header.compression, 16 * MiB);
  }
}
