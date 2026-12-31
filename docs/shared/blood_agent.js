// The way in for agents, for a page whose module exports `agent` and `agent_step`.
// blood_surface.js loads this file only then. What is read and done is decided in Blood
// (bm_agent_control). Here are only the calls, and the clock for a tab that nobody sees.
//
//   canvas.bloodAgent.read()            the page as text. read({ since }) tells what changed
//   canvas.bloodAgent.act("click save") the answer at once, with a number in `seq`
//   await canvas.bloodAgent.wait(seq)   the outcome, without asking again and again
//   act("watch now lost")               a number to wait for until the source stands like that
//
// A tool that sends real mouse or key events to the browser looks like a person here, and no page can
// tell the difference. The rules for agents hold for what comes in this way.
//
// bmAgent() loads the bridge with its remote calls (../components/agent-bridge.js).
const [AGAIN, READ, LIST, ROWS, ACT, OUTCOME, STANDS, PAUSE, PERSON, HISTORY] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const encoder = new TextEncoder(), decoder = new TextDecoder();

export function openAgent({ api, id, canvas, send, reduced, after }) {
  let room = 65536, out = api.blood_alloc(room, 16) >>> 0, clock, closed = false;
  const waits = new Set();
  const call = (what, number, p, n) => api.agent(id, what, number, p, n, out, room);
  function ask(what, number = 0, text = "") {
    if (closed) throw new Error("The page is closed");
    let n = send(encoder.encode(text), (p, m) => call(what, number, p, m));
    if (n > room) {
      api.blood_free(out, room);
      room = n;
      out = api.blood_alloc(room, 16) >>> 0;
      n = call(AGAIN, 0, 0, 0);
    }
    return decoder.decode(new Uint8Array(api.memory.buffer, out, n));
  }
  // A hidden tab draws no frames, so the page stands still until it is told the time.
  const catchUp = () => { if (document.hidden) api.agent_step(id, performance.now() / 1000, reduced(), Date.now()); };
  const now = f => (...a) => { catchUp(); return f(...a); };

  // Called after each frame, and by the clock below while the tab is hidden.
  function turn() {
    for (const w of waits) {
      const said = ask(OUTCOME, w.seq);
      if (said) w.done(JSON.parse(said));
      else if (performance.now() >= w.until) w.done({ ...JSON.parse(ask(STANDS, w.seq)), timed_out: true });
    }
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

  const agent = {
    read: now(({ since = 0 } = {}) => ask(READ, since, document.title)),
    controls: now(() => JSON.parse(ask(LIST))),
    rows: now((target, from = 0) => ask(ROWS, from, target)),
    act: now(line => { const said = JSON.parse(ask(ACT, 0, String(line))); after(); return said; }),
    wait: (seq, ms = 30000) => new Promise(done => {
      const w = { seq, until: performance.now() + Math.min(Math.max(+ms || 0, 0), 600000), done: said => { waits.delete(w); sync(); done(said); } };
      waits.add(w);
      catchUp();
      turn();
      sync();
    }),
    person: () => ask(PERSON),
    history: () => ask(HISTORY),
  };
  Object.defineProperty(canvas, "bloodAgent", { value: Object.freeze(agent) });
  const bridge = () => import("../components/agent-bridge.js").then(m => m.agentBridge);
  globalThis.bmAgent = bridge;
  if (/[?&]bm_(tv|agent_ws)=/.test(location.search)) bridge();
  return {
    turn() { if (waits.size) turn(); },
    // Only the page calls this, for a person. It is not part of what agents get.
    pause: on => { ask(PAUSE, on ? 1 : 0); },
    close() {
      for (const w of waits) w.done({ seq: w.seq, state: "ended", outcome: "gone" });
      closed = true;
      sync();
    },
  };
}
