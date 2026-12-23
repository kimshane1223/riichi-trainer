// 판단 장면: 대국 중 결정 순간을 다시 불러올 수 있게 기록하고, 어려운 장면을 고른다. (브라우저·Deno 공용)
// 장면은 "내가 받은 메시지"만 담는다. 상대 손패와 앞으로 나올 패는 처음부터 들어 있지 않다.
import { base, tileName, COACH } from "./coach.js?v=10";
import { yaku } from "./ko.js?v=10";

export const SCENE_V = 1, APP_V = "8.1";
export const KINDS = {
  discard: ["무엇을 버릴까", "속도는 비슷하고 장점이 엇갈려요"],
  push: ["밀까, 내릴까", "손은 가깝지만 위험한 패가 있어요"],
  riichi: ["리치할까", "리치하지 않는 길도 있어요"],
  call: ["울어야 할까", "울면 빨라지지만 리치를 못 해요"],
  safe: ["무엇이 안전할까", "모두에게 안전한 패가 없어요"],
  last: ["오라스 순위", "점수 차를 함께 생각해요"],
};
const clone = (o) => JSON.parse(JSON.stringify(o));

// 이번 국에서 내가 받은 메시지를 순서대로 모은다.
export class Tape {
  constructor() { this.head = null; this.msgs = []; }
  add(msg) { if (msg.kaiju) { this.head = clone(msg); this.msgs = []; } else if (msg.qipai) this.msgs = [clone(msg)]; else this.msgs.push(clone(msg)); }
  take() { return this.head && this.msgs.length ? [this.head, ...this.msgs].map(clone) : null; }
}
// 상대의 비공개 패가 섞였는지 검사한다. 섞였으면 그 내용을 돌려준다.
export function leakIn(msgs) {
  const id = msgs[0].kaiju.id, q = msgs[1].qipai, me = (id - msgs[0].kaiju.qijia - q.jushu + 8) % 4, bad = [];
  q.shoupai.forEach((s, l) => { if (l !== me && s) bad.push("배패 " + l); });
  for (const m of msgs) { const z = m.zimo || m.gangzimo; if (z && z.l !== me && z.p) bad.push("쯔모 " + z.l); if (m.hule || m.pingju) bad.push("결과"); }
  return bad;
}

const minAfter = (U, sp, m) => { const c = sp.clone().fulou(m); return Math.min(...c.get_dapai().map((p) => U.xiangting(c.clone().dapai(p.slice(0, 2))))); };

// 어려운 장면인지. 서로 다른 장점이 실제로 부딪힐 때만 고른다. AI 선택 확률이 비슷하다는 이유나 내가 추천과 달랐다는 이유는 쓰지 않는다.
export function classify(coach, player, P, a) {
  const kinds = [], why = [], add = (k, w) => { if (!kinds.includes(k)) kinds.push(k); why.push(w); }, U = coach.M.Util;
  if (P.kind === "call") {
    const list = [...(P.peng || []), ...(P.chi || [])]; if (P.hule || !list.length) return { kinds, why };
    const sp = player.shoupai, x0 = U.xiangting(sp); if (!sp.menqian || x0 < 1 || x0 > 3) return { kinds, why };
    const x = Math.min(...list.map((m) => minAfter(U, sp, m)));
    if (x < x0 && x <= 1) add("call", `울면 ${x <= 0 ? "텐파이" : x + "샹텐"}, 대신 리치는 못 해요`);
    return { kinds, why };
  }
  if (!a || !a.cand || P.lizhiAuto) return { kinds, why };
  const all = Object.values(a.cand), minX = a.minX, near = all.filter((c) => c.x === minX), eff = near.reduce((m, c) => (c.u > m.u ? c : m));
  if (a.lizhi.length) {
    const t = near.filter((c) => a.lizhi.includes(c.p)).reduce((m, c) => (c.u > m.u ? c : m)), w = coach.waitsOf(a, t);
    if (!w.furiten && w.list.length) {
      const ys = w.list[0].yaku.filter((n) => w.list.every((v) => v.yaku.includes(n)));
      if (ys.length) add("riichi", `리치 없이도 ${yaku(ys[0])}로 론할 수 있어요`.replace(/([가-힣])로 론/, (_, c) => { const k = (c.charCodeAt(0) - 0xac00) % 28; return c + (k > 0 && k !== 8 ? "으로 론" : "로 론"); }));
      else if (coach.widen(a, t, w)) add("riichi", `대기가 ${w.left}장으로 좁고, 넓어질 여지가 있어요`);
      if (a.riichi.length) add("riichi", "이미 리치한 상대가 있어요");
    }
  }
  if (a.threats.length && all.every((c) => c.risk !== null)) {
    const calm = all.filter((c) => c.risk < COACH.riskSome);
    if (minX <= (a.dora >= 2 ? 2 : 1) && eff.risk >= COACH.riskHigh && calm.length && calm.every((c) => c.x > minX)) add("push", `${minX <= 0 ? "텐파이" : minX + "샹텐"}인데 손을 지키는 패는 위험해요`);
    if (minX >= 1 && !all.some((c) => c.genbutsu) && all.some((c) => c.risk >= COACH.riskHigh)) add("safe", a.threats.length > 1 ? "여러 상대 모두의 현물이 없어요" : "현물이 한 장도 없어요");
  } else if (!a.lizhi.length && a.rival && a.rec) {
    const c = a.rival, f = coach.facts(a, a.rec, c), r = f.list.filter((v) => v.fav === "r"), o = f.list.filter((v) => v.fav === "c");
    if (Math.abs(a.rec.u - c.u) <= 2 && r.length && o.length) add("discard", `${tileName(a.rec.p)}과 ${tileName(c.p)}의 장점이 서로 달라요`.replace("서과", "서와"));
  }
  if (a.last && minX <= 1 && (a.lizhi.length || a.threats.length)) add("last", coach.standing(a));
  return { kinds, why };
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const slimRes = (res) => res && { top_k: (res.top_k || []).map((c) => ({ mjai: c.mjai, prob: r4(c.prob), label: c.label })), wins: (res.wins || []).map(r4), win: typeof res.win === "number" ? r4(res.win) : undefined, danger: res.danger && res.danger.map((v) => v.map(r4)) };
// 사람과 다른 AI가 바로 읽을 수 있는 요약. 화면 복원에는 msgs만 쓴다.
export function readable(player, P, a, coach) {
  const md = player._model, me = player._menfeng, rel = (l) => ["나", "하가", "대면", "상가"][(l - me + 4) % 4], W = "동남서북", { seen } = coach.visible(player);
  return {
    round: `${W[md.zhuangfeng]}${md.jushu + 1}국 ${md.changbang}본장`, sticks: md.lizhibang, left: md.shan.paishu, dora_indicators: md.shan.baopai.slice(), hand: player.shoupai.toString(),
    seats: [0, 1, 2, 3].map((l) => ({ who: rel(l), wind: W[l], score: md.defen[md.player_id[l]], riichi: !!md.shoupai[l].lizhi, river: md.he[l]._pai.slice(), melds: md.shoupai[l]._fulou.slice() })),
    rank: 1 + [0, 1, 2, 3].filter((l) => md.defen[md.player_id[l]] > md.defen[md.player_id[me]]).length,
    legal: { discard: P.dapai || [], riichi: P.lizhi || [], kan: P.gang || [], pon: P.peng || [], chi: P.chi || [], win: !!P.hule, kyushu: !!P.pingju },
    unseen_note: "unseen은 내게 안 보이는 장수이며 패산에 남은 장수가 아니다", unseen: Object.fromEntries(["m", "p", "s", "z"].flatMap((s) => Array.from({ length: s === "z" ? 7 : 9 }, (_, i) => [s + (i + 1), Math.max(0, 4 - (seen[s + (i + 1)] || 0))]))),
    candidates: a && a.cand ? Object.values(a.cand).map((c) => ({ discard: c.p, shanten: c.x, ukeire: c.u, ukeire_tiles: c.live, dora: c.dora, miai_dealin: c.risk === null ? null : r4(c.risk), genbutsu_for: c.safeFor.map(rel) })) : [],
  };
}
// 장면 한 건을 만든다. chosen은 고른 뒤에 채운다.
export function makeScene({ tape, player, P, a, adv, res, coach, prev, hard, games, opp, model, src }) {
  const msgs = tape.take(); if (!msgs) return null;
  return { v: SCENE_V, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), src, kinds: hard.kinds, why: hard.why, games, opp, msgs,
    adv: adv ? clone(adv) : null, res: slimRes(res), prev: prev || null, chosen: null, tries: [], ver: { app: APP_V, coach: APP_V, model: model || null }, view: readable(player, P, a, coach) };
}
// 응답(kobalab)을 { kind, p } 꼴로 바꾼다.
export function readReply(r) {
  if (!r || r.daopai) return { kind: r && r.daopai && r.daopai !== "-" ? "pingju" : "none" };
  if (r.hule) return { kind: "hule" }; if (r.gang) return { kind: "gang", m: r.gang };
  if (r.fulou) { const n = r.fulou.match(/\d/g).map((v) => (v === "0" ? "5" : v)); return { kind: new Set(n).size > 1 ? "chi" : n.length === 4 ? "daiminkan" : "pon", m: r.fulou }; }
  return { kind: r.dapai.endsWith("*") ? "lizhi" : "dapai", p: r.dapai.slice(0, 2) };
}
const ACT = { none: "넘기기", hule: "화료", gang: "깡", daiminkan: "깡", pon: "퐁", chi: "치", pingju: "유국" };
export const actName = (c) => (!c ? "없음" : c.p ? `${c.kind === "lizhi" ? "리치 " : ""}${tileName(c.p)}` : ACT[c.kind] || c.kind);
export const sameAct = (a, b) => !!a && !!b && a.kind === b.kind && (a.p ? base(a.p) === base(b.p) : a.m ? a.m === b.m || a.kind !== "chi" : true);

// 다른 AI(kobalab)의 의견. 같은 장면을 다시 재생하고 마지막 판단만 시킨다. 공개 정보만 쓴다.
export function kobalabPick(MajiangAI, msgs) {
  let quiet = true, out;
  class K extends MajiangAI { action_kaiju() {} action_qipai() {} action_zimo(...v) { if (!quiet) super.action_zimo(...v); } action_dapai(...v) { if (!quiet) super.action_dapai(...v); } action_fulou(...v) { if (!quiet) super.action_fulou(...v); } action_gang(...v) { if (!quiet) super.action_gang(...v); } }
  const k = new K(), ms = clone(msgs), last = ms.pop();
  for (const m of ms) k.action(m, () => {});
  quiet = false; k.action(last, (r) => { out = r; }); return readReply(out);
}

// ---------- 기기 안 저장 (IndexedDB). 서버로 보내지 않는다 ----------
const AUTO_MAX = 300; // 자동으로 모은 장면의 최대 수. 직접 저장한 장면은 지우지 않는다
export class Store {
  constructor() { this.db = null; }
  open() {
    if (!this.db) this.db = new Promise((res, rej) => { const r = indexedDB.open("mj-scenes", 1); r.onupgradeneeded = () => r.result.createObjectStore("scenes", { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return this.db;
  }
  async run(mode, f) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction("scenes", mode), q = f(tx.objectStore("scenes")); tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => rej(tx.error); }); }
  all() { return this.run("readonly", (s) => s.getAll()); }
  put(scene) { return this.run("readwrite", (s) => s.put(scene)); }
  del(id) { return this.run("readwrite", (s) => s.delete(id)); }
  async trim() { const v = (await this.all()).filter((s) => s.src === "auto").sort((a, b) => (a.at < b.at ? 1 : -1)); for (const s of v.slice(AUTO_MAX)) await this.del(s.id); }
}
