// 메인 스레드 쪽 Miai 엔진 연결
export function createEngine(onStatus) {
  const w = new Worker(new URL("./worker.js?v=11", import.meta.url), { type: "module" });
  const waiting = new Map();
  const log = []; // 최근 처리 기록 (디버그 화면용)
  let seq = 0;
  const st = { state: "loading", pct: 0, stage: "download", info: null, error: null };
  let readyRes, readyRej;
  const ready = new Promise((a, b) => { readyRes = a; readyRej = b; });
  ready.catch(() => {});
  w.onmessage = (e) => {
    const m = e.data;
    if (m.type === "progress") { st.pct = m.pct; st.stage = m.stage; onStatus(st); }
    else if (m.type === "ready") { st.state = "ready"; st.info = m; onStatus(st); readyRes(); }
    else if (m.type === "fail") { st.state = "failed"; st.error = m.error; onStatus(st); readyRej(new Error(m.error)); for (const [, p] of waiting) p.rej(new Error(m.error)); waiting.clear(); }
    else if (m.type === "result") {
      const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id);
      log.push({ seat: p.seat, ms: m.ms, waitMs: m.waitMs, priority: p.priority, error: m.error, acted: m.res && m.res.acted });
      if (log.length > 400) log.splice(0, 100);
      m.error ? p.rej(new Error(m.error)) : p.res(m.res);
    } else if (m.type === "stats") { const p = waiting.get("stats"); if (p) { waiting.delete("stats"); p.res(m); } }
  };
  w.onerror = (e) => { if (st.state !== "ready") { st.state = "failed"; st.error = e.message || "Worker 오류"; onStatus(st); readyRej(new Error(st.error)); } };
  w.postMessage({ type: "init" });
  return {
    status: st, ready, log,
    feed(seat, events, opts = {}) {
      if (st.state !== "ready") return Promise.reject(new Error("Miai 준비 안 됨"));
      const id = ++seq;
      return new Promise((res, rej) => { waiting.set(id, { res, rej, seat, priority: !!opts.priority }); w.postMessage({ type: "feed", id, seat, events, priority: !!opts.priority, outcome: !!opts.outcome }); });
    },
    config(c) { w.postMessage({ type: "config", ...c }); },
    stats() { return new Promise((res) => { waiting.set("stats", { res }); w.postMessage({ type: "stats" }); }); },
  };
}
