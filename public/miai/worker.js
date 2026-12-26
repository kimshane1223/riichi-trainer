// Miai Worker: 모델 1개 + 좌석별 세션 4개. 사용자 추천 좌석을 먼저 처리하고, 좌석별 이벤트 순서는 지킨다.
import { createMikiriOfficial } from "./mikiri-official.js?v=11";
import { SessionPool } from "./pool.js?v=11";

const MODEL_URL = new URL("model-4p-2612.safetensors.gz", import.meta.url).href;
const MODEL_KEY = "miai-model-4p-2612-v1";
const MODEL_SHA256 = "00c647edef44"; // 원본(압축 해제) 앞 12자리, 공식 SHA256SUMS와 대조함
let mk = null, pool = null, prioritySeat = -1;
const queues = [[], [], [], []];
let busy = false;

const post = (m) => self.postMessage(m);

async function idbGet(key) {
  return new Promise((res) => {
    const r = indexedDB.open("miai", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => { const tx = r.result.transaction("files"); const g = tx.objectStore("files").get(key); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); };
    r.onerror = () => res(null);
  });
}
async function idbPut(key, val) {
  return new Promise((res) => {
    const r = indexedDB.open("miai", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => { const tx = r.result.transaction("files", "readwrite"); tx.objectStore("files").put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); };
    r.onerror = () => res(false);
  });
}

async function download() {
  const resp = await fetch(MODEL_URL, { cache: "no-store" });
  if (!resp.ok) throw new Error("모델 다운로드 실패 " + resp.status);
  const total = +resp.headers.get("content-length") || 41466130;
  const reader = resp.body.getReader(), parts = [];
  let got = 0, lastPct = -1;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); got += value.length;
    const pct = Math.floor((got / total) * 100); if (pct !== lastPct) { lastPct = pct; post({ type: "progress", stage: "download", pct }); }
  }
  return new Blob(parts).arrayBuffer();
}

async function loadGz() {
  if (self.caches && self.isSecureContext) {
    try {
      const c = await caches.open(MODEL_KEY), hit = await c.match(MODEL_URL);
      if (hit) return { gz: await hit.arrayBuffer(), from: "cache" };
      const gz = await download();
      await c.put(MODEL_URL, new Response(gz)).catch(() => {});
      return { gz, from: "network" };
    } catch {}
  }
  const hit = await idbGet(MODEL_KEY);
  if (hit) return { gz: hit, from: "indexeddb" };
  const gz = await download();
  await idbPut(MODEL_KEY, gz);
  return { gz, from: "network" };
}

async function sha256Hex(buf) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function init() {
  const t0 = performance.now();
  const { gz, from } = await loadGz();
  post({ type: "progress", stage: "unzip", pct: 100 });
  const raw = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  let sha = "skip";
  if (crypto.subtle) { sha = (await sha256Hex(raw)).slice(0, 12); if (sha !== MODEL_SHA256) throw new Error("모델 체크섬 불일치 " + sha); }
  mk = await createMikiriOfficial(new URL("mikiri.mjs", import.meta.url).href);
  mk.loadModel(new Uint8Array(raw));
  pool = new SessionPool(mk);
  post({ type: "ready", from, sha, ms: Math.round(performance.now() - t0), memMB: +mk.memoryMB().toFixed(1) });
}

// 한 번에 한 건만 처리하고 다음 틱으로 넘긴다. 그 사이 들어온 사용자 추천 요청이 먼저 처리될 수 있다.
let scheduled = false;
function schedule() { if (!scheduled) { scheduled = true; setTimeout(pump, 0); } }
function pump() {
  scheduled = false;
  let seat = -1;
  if (prioritySeat >= 0 && queues[prioritySeat].length) seat = prioritySeat;
  else {
    let best = Infinity;
    for (let s = 0; s < 4; s++) if (queues[s].length && queues[s][0].t < best) { best = queues[s][0].t; seat = s; }
  }
  if (seat < 0) return;
  const job = queues[seat].shift();
  const t = performance.now();
  try {
    const res = pool.feed(seat, job.events, job.outcome);
    post({ type: "result", id: job.id, res, ms: +(performance.now() - t).toFixed(1), waitMs: +(t - job.t).toFixed(1) });
  } catch (e) {
    post({ type: "result", id: job.id, error: String(e.message || e).slice(0, 300), ms: +(performance.now() - t).toFixed(1) });
  }
  schedule();
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try { await init(); } catch (err) { post({ type: "fail", error: String(err.message || err) }); }
  } else if (m.type === "feed") {
    if (!pool) return post({ type: "result", id: m.id, error: "모델 준비 전" });
    queues[m.seat].push({ id: m.id, events: m.events, outcome: !!m.outcome, t: performance.now() });
    if (m.priority) prioritySeat = m.seat;
    schedule();
  } else if (m.type === "config") {
    // 대국 길이가 바뀌면 세션을 새로 만든다. 끝난 대국의 남은 요청은 버린다.
    if (pool && pool.setLength(m.eastOnly)) for (const q of queues) for (const j of q.splice(0)) post({ type: "result", id: j.id, error: "새 대국으로 취소" });
  } else if (m.type === "stats") {
    post({ type: "stats", memMB: mk ? +mk.memoryMB().toFixed(1) : 0, errors: pool ? pool.errors.slice(-20) : [], queued: queues.map((q) => q.length) });
  }
};
