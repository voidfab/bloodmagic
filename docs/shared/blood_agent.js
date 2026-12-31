// The way in for agents, for a page whose module exports `agent` and `agent_step`.
// blood_surface.js loads this file only then. What is read and done is decided in Blood
// (bm_agent_control). Here are only the calls, and the clock for a tab that nobody sees.
//
//   await canvas.bloodAgent.read()            the page as text. read({ since }) tells what changed
//   await canvas.bloodAgent.act("click save") the answer at once, with a number in `seq`
//   await canvas.bloodAgent.wait(seq)         the outcome, without asking again and again
//   act("watch now lost")                     a number to wait for until the source stands like that
//
// A tool that sends real mouse or key events to the browser looks like a person here, and no page can
// tell the difference. The rules for agents hold for what comes in this way.
//
// The page speaks in plain fields. agent.wasm turns them into text and is loaded with the first call.
// bmAgent() loads the bridge with its remote calls (../components/agent-bridge.js).
const encoder = new TextEncoder(), decoder = new TextDecoder(), NONE = new Uint8Array(0);

// Calls of a module that write into room of ours. Anything too long for it is asked for again.
function caller(api) {
  let room = 65536, out = api.blood_alloc(room, 16) >>> 0;
  return (inputs, call, again) => {
    const lent = inputs.map(b => { const n = b.length || 1, p = api.blood_alloc(n, 16) >>> 0; new Uint8Array(api.memory.buffer, p, n).set(b); return [p, n, b.length]; });
    try {
      let n = call(...lent.flatMap(([p, , n]) => [p, n]), out, room) >>> 0;
      if (n > room) {
        api.blood_free(out, room);
        room = n;
        out = api.blood_alloc(room, 16) >>> 0;
        n = again(out, room);
      }
      return new Uint8Array(api.memory.buffer, out, n).slice();
    } finally { for (const [p, n] of lent) api.blood_free(p, n); }
  };
}

async function openReader() {
  const from = fetch(new URL("./agent.wasm", import.meta.url));
  const { instance: { exports: api } } = await WebAssembly.instantiateStreaming(from, {});
  const id = api.start(), run = caller(api);
  return (what, number = 0, text = "", record = NONE) =>
    run([encoder.encode(text), record], (...a) => api.ask(id, what, number, ...a), (...a) => api.ask(id, 0, 0, 0, 0, 0, 0, ...a));
}

export function openAgent({ api, id, canvas, reduced, after }) {
  let page, reader, loading, clock, closed = false;
  const waits = new Set();
  // The numbers are those of bm_surface.Host.agent and bm_agent_control.Reader.ask.
  const [RECORD, ROWS, WORK, MARK, PAUSE] = [1, 2, 3, 4, 5];
  const [READ, LIST, TELL, LINE, OUTCOME, STANDS, SHOW, WORKED, HISTORY] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  function tell(what, number = 0, data = NONE) {
    if (closed) throw new Error("The page is closed");
    page ??= caller(api);
    let n;
    const said = page([data], (...a) => { n = api.agent(id, what, number, ...a); return what <= ROWS ? n : 0; }, (...a) => api.agent(id, 0, 0, 0, 0, ...a));
    return what <= ROWS ? said : n;
  }
  const ask = (what, number, text) => decoder.decode(reader(what, number, text, tell(RECORD)));
  const show = () => { tell(MARK, 0, reader(SHOW)); after(); };
  // A hidden tab draws no frames, so the page stands still until it is told the time.
  const catchUp = () => { if (document.hidden) api.agent_step(id, performance.now() / 1000, reduced(), Date.now()); };

  function act(line) {
    catchUp();
    let said = reader(LINE, 0, String(line), tell(RECORD));
    // A brace begins an answer. Everything else is an act for the page.
    if (said[0] !== 123) said = reader(WORKED, tell(WORK, 0, said), "", tell(RECORD));
    show();
    return JSON.parse(decoder.decode(said));
  }
  // Called after each frame, and by the clock below while the tab is hidden.
  function turn() {
    let ended = false;
    for (const w of waits) {
      const said = ask(OUTCOME, w.seq);
      if (said) w.done(JSON.parse(said));
      else if (performance.now() >= w.until) w.done({ ...JSON.parse(ask(STANDS, w.seq)), timed_out: true });
      else continue;
      ended = true;
    }
    if (ended) show();
  }
  // Timers of a hidden page are held back to one a second and later one a minute.
  // Those of a worker are not. It runs only while someone waits in a hidden tab.
  function sync() {
    const need = waits.size > 0 && document.hidden && !closed;
    if (need === !!clock) return;
    if (!need) { clock.terminate(); clock = undefined; return; }
    clock = new Worker("data:text/javascript," + encodeURIComponent("setInterval(() => postMessage(0), 100)"));
    clock.onmessage = () => { if (clock) { catchUp(); turn(); } };
  }
  document.addEventListener("visibilitychange", sync);

  // These answer at once, but only when the reader is there.
  const now = Object.freeze({
    read: ({ since = 0 } = {}) => { catchUp(); return ask(READ, since, document.title); },
    controls: () => { catchUp(); return JSON.parse(ask(LIST)); },
    rows: (target, from = 0) => { catchUp(); return decoder.decode(reader(TELL, 0, "", tell(ROWS, from, encoder.encode(target)))); },
    act,
    wait: (seq, ms = 30000) => new Promise(done => {
      const w = { seq, until: performance.now() + Math.min(Math.max(+ms || 0, 0), 600000), done: said => { waits.delete(w); sync(); done(said); } };
      waits.add(w);
      catchUp();
      turn();
      sync();
    }),
    history: () => decoder.decode(reader(HISTORY)),
  });
  const ready = () => loading ??= openReader().then(r => {
    reader = r;
    // A page may make room for what it shows about agents.
    document.documentElement.dataset.agents = "";
    return now;
  }, e => { loading = undefined; throw e; });
  const agent = { ready, get now() { return reader && now; } };
  for (const name of Object.keys(now)) agent[name] = async (...a) => (await ready())[name](...a);
  Object.defineProperty(canvas, "bloodAgent", { value: Object.freeze(agent) });
  const bridge = () => Promise.all([import("../components/agent-bridge.js"), ready()]).then(([m]) => m.agentBridge);
  globalThis.bmAgent = bridge;
  if (/[?&]bm_(tv|agent_ws)=/.test(location.search)) bridge();
  return {
    turn() { if (waits.size) turn(); },
    // Only the page calls this, for a person. It is not part of what agents get.
    pause: on => { tell(PAUSE, on ? 1 : 0); },
    close() {
      for (const w of waits) w.done({ seq: w.seq, state: "ended", outcome: "gone" });
      closed = true;
      sync();
    },
  };
}
