// 코칭(최대 세 줄: 판단 / 추천의 이점 / 배울 원리): 규칙으로 확인한 사실(샹텐·유효패·현물·대기)과 Miai의 화료·방총 예측을 짧은 문장으로 바꾼다.
// 원칙: 확인할 수 없는 의도나 우열은 말하지 않는다. 근거가 서로 어긋나면 공수 상태를 숨기고 사실만 보여 준다.
import { yaku } from "./ko.js";

// 실험적 기준값. 화료 예측은 "Miai처럼 계속 둘 때"의 값이며 공수의 손익 비교가 아니다.
export const COACH = {
  attackIn: 0.25, attackOut: 0.15, attackFirst: 0.20, // 공격 지속: 올라올 때 / 벗어날 때 / 첫 판정
  defendIn: 0.02, defendOut: 0.05, defendFirst: 0.03, // 수비 우선: 내려올 때 / 벗어날 때 / 첫 판정
  riskHigh: 0.05, riskSome: 0.02, // 이번 패 위험 표시
  riskGap: 0.03, // 위험 비교 문장을 쓰는 최소 차이
  bigDora: 3, // 도라가 이만큼이면, 추천이 실제로 안전한 패일 때만 "수비 우선"을 표시
  cheapRisk: 0.10, // 텐파이가 아닌데 이보다 위험하면 "공격 지속"을 단정하지 않음
};
export const STATE = { attack: "공격 지속", careful: "조심하며 진행", defend: "수비 우선" };

const SUIT = { m: "만", p: "통", s: "삭" }, HON = ["", "동", "남", "서", "북", "백", "발", "중"];
export const base = (p) => (p[1] === "0" ? p[0] + "5" : p.slice(0, 2));
export const tileName = (p) => (p[0] === "z" ? HON[+p[1]] : base(p)[1] + SUIT[p[0]]);
// 대기패 이름: 3·6통, 1만·백
export function waitName(list) {
  const out = [];
  for (const s of "mpsz") {
    const v = list.filter((p) => p[0] === s); if (!v.length) continue;
    out.push(s === "z" ? v.map(tileName).join("·") : v.map((p) => p[1]).join("·") + SUIT[s]);
  }
  return out.join(" ");
}
// 받침에 따른 조사 (받침 없는 패 이름은 "서"뿐)
const josa = (p, a, b) => tileName(p) + (base(p) === "z3" ? b : a);
const run = (s, ns) => ns.join("·") + SUIT[s];
const STEP = ["", "한", "두", "세", "네", "다섯", "여섯"];
const PRINCIPLE = {
  shanten: "샹텐은 텐파이까지 남은 단계예요", ukeire: "유효패는 샹텐을 줄여 주는 패예요", dora: "도라는 화료하면 판수를 높여줘요",
  ryanmen: "양면은 두 종류의 패를 기다려요", honor: "자패는 숫자처럼 이어 묶을 수 없어요", edge: "1과 9는 한쪽으로만 이어져요", lone: "가까운 숫자가 있어야 묶기 쉬워요",
  genbutsu: "현물 · 그 상대는 이 패로 론할 수 없어요", tanyao: "탕야오는 1·9·자패가 없는 역이에요", honitsu: "혼일색은 한 종류와 자패만 모아요", yakuhai: "세 장을 모으면 역이 돼요", riichi: "리치하면 역이 하나 생겨요",
};
const physIndex = (p) => (p[1] === "0" ? 34 + "mps".indexOf(p[0]) : p[0] === "z" ? 26 + +p[1] : "mps".indexOf(p[0]) * 9 + +p[1] - 1);
const doraOf = (p) => { p = base(p); const n = +p[1]; return p[0] + (p[0] === "z" ? (n < 5 ? (n % 4) + 1 : ((n - 4) % 3) + 5) : (n % 9) + 1); };

// 화료 예측 → 3단계 (경계에서 깜빡이지 않도록 들어갈 때와 나올 때 기준이 다르다)
export function nextState(prev, win) {
  if (prev === "attack") return win >= COACH.attackOut ? "attack" : win < COACH.defendIn ? "defend" : "careful";
  if (prev === "defend") return win < COACH.defendOut ? "defend" : win >= COACH.attackIn ? "attack" : "careful";
  if (prev === "careful") return win >= COACH.attackIn ? "attack" : win < COACH.defendIn ? "defend" : "careful";
  return win >= COACH.attackFirst ? "attack" : win < COACH.defendFirst ? "defend" : "careful";
}

export class Coach {
  constructor(Majiang) { this.M = Majiang; this.told = {}; this.resetHand(); }
  resetHand() { this.safe = [0, 1, 2, 3].map(() => new Map()); this.count = [0, 0, 0, 0]; this.riichi = [false, false, false, false]; this.state = null; this.shown = null; }
  // 현물 추적: 그 사람이 버린 패 + 그 사람의 리치 뒤에 통과된 모든 패
  observe(msg) {
    if (msg.qipai) return this.resetHand();
    if (!msg.dapai) return;
    const { l, p } = msg.dapai, t = base(p);
    const at = { l, i: this.count[l]++ }; // 근거가 되는 버림패의 위치(누구의 몇 번째 버림패)
    this.safe[l].set(t, at);
    for (let i = 0; i < 4; i++) if (i !== l && this.riichi[i] && !this.safe[i].has(t)) this.safe[i].set(t, at);
    if (p.includes("*")) this.riichi[l] = true;
  }

  // 내게 보이는 패(버림패·후로·도라 표시패·내 손)
  visible(player) {
    const md = player._model, sp = player.shoupai, seen = {}, hand = [];
    const add = (p) => { p = base(p); seen[p] = (seen[p] || 0) + 1; };
    for (const h of md.he) for (const p of h._pai) if (!/[+=-]$/.test(p)) add(p);
    for (const s of md.shoupai) for (const m of s._fulou) for (const n of m.match(/\d/g)) add(m[0] + n);
    for (const p of md.shan.baopai) add(p);
    for (const s of "mpsz") { const b = sp._bingpai[s]; for (let n = 1; n < b.length; n++) for (let i = 0; i < b[n]; i++) { hand.push(s + (s !== "z" && n === 5 && i < b[0] ? 0 : n)); add(s + n); } }
    return { seen, hand };
  }

  // 버릴 수 있는 패마다 사실을 계산한다.
  analyze(player, dapai, res) {
    const U = this.M.Util, md = player._model, me = player._menfeng, sp = player.shoupai, { seen, hand } = this.visible(player);
    const doras = md.shan.baopai.map(doraOf);
    const doraCount = (p) => doras.filter((d) => d === base(p)).length + (p[1] === "0" ? 1 : 0);
    const meldTiles = (s) => s._fulou.flatMap((m) => m.match(/\d/g).map((n) => m[0] + n));
    const opp = [1, 2, 3].map((d) => (me + d) % 4);
    const riichi = opp.filter((l) => md.shoupai[l].lizhi);
    const cand = {};
    for (const d of dapai) {
      const p = d.slice(0, 2); if (cand[p]) continue;
      const c = sp.clone().dapai(p), x = U.xiangting(c), tiles = U.tingpai(c) || [];
      const left = (t) => Math.max(0, 4 - (seen[t] || 0));
      const risks = res && res.danger ? res.danger[physIndex(p)] : null;
      cand[p] = { p, x, tiles, u: tiles.reduce((a, t) => a + left(t), 0), dora: doraCount(p), risk: risks ? risks.reduce((a, b) => a + b, 0) : null, risks, after: c };
    }
    const all = Object.values(cand), minX = Math.min(...all.map((c) => c.x));
    const wasTenpai = !!(sp._zimo && sp._zimo.length === 2 && U.xiangting(sp.clone().dapai(sp._zimo)) === 0);
    // 리치가 없어도 두 번 이상 운 상대에게 실제로 위험한 패가 있으면 위협으로 본다.
    const open = opp.filter((l, i) => !md.shoupai[l].lizhi && md.shoupai[l]._fulou.filter((m) => /[+=-]/.test(m)).length >= 2 && all.some((c) => c.risks && c.risks[i] >= COACH.riskHigh));
    const threats = [...riichi, ...open];
    for (const c of all) { c.safeFor = threats.filter((l) => this.safe[l].has(base(c.p))); c.genbutsu = threats.length > 0 && c.safeFor.length === threats.length; }
    const scores = [me, ...opp].map((l) => md.defen[md.player_id[l]]);
    return { cand, minX, wasTenpai, riichi, open, threats, seen, hand, memo: {}, dora: [...hand, ...meldTiles(sp)].reduce((a, p) => a + doraCount(p), 0), menzen: sp.menqian,
      dealer: me === 0, last: md.zhuangfeng > 0 || md.jushu === 3, rank: 1 + scores.slice(1).filter((s) => s > scores[0]).length, me, river: md.he[me], md };
  }

  // 텐파이: 대기, 남은 장수, 론할 수 있는 역
  tenpai(player, c, rule) {
    const f = { tiles: c.tiles, left: c.u, name: waitName(c.tiles), noYaku: [], yaku: null, furiten: false };
    f.furiten = c.tiles.some((t) => player._model.he[player._menfeng].find(t) || base(c.p) === t);
    const md = player._model;
    for (const t of c.tiles) {
      const h = this.M.Util.hule(c.after, t + "=", this.M.Util.hule_param({ rule, zhuangfeng: md.zhuangfeng, menfeng: player._menfeng, baopai: [] }));
      const names = h && h.hupai ? h.hupai.map((y) => y.name).filter((n) => !/ドラ/.test(n)) : [];
      if (!names.length) f.noYaku.push(t);
      f.yaku = f.yaku ? f.yaku.filter((n) => names.includes(n)) : names;
    }
    f.yaku = (f.yaku || []).map(yaku);
    return f;
  }

  // 내 차례가 아닐 때: 텐파이면 대기와 남은 장수를 알려 준다. 아니면 null.
  waiting(player) {
    const sp = player.shoupai, U = this.M.Util;
    if (sp._zimo || U.xiangting(sp) !== 0) return null;
    const { seen } = this.visible(player), tiles = U.tingpai(sp) || [];
    if (!tiles.length) return null;
    const left = tiles.reduce((a, t) => a + Math.max(0, 4 - (seen[t] || 0)), 0), ron = player._neng_rong;
    return { title: "텐파이", tone: "", info: sp.lizhi ? "리치 중" : "", head: "", risk: "", l2: left ? `${waitName(tiles)} ${left}장 대기` : `${waitName(tiles)} 대기 · 남은 패 없음`, l3: ron ? "" : "후리텐 · 지금은 론할 수 없어요" };
  }

  // 내 차례 추천이 도착했을 때 한 번 호출한다. 이후 패 선택에 따라 card()로 문장을 고른다.
  onAdvice(player, dapai, adv, res, rule) {
    const a = this.analyze(player, dapai, res);
    a.adv = adv; a.rule = rule; a.player = player;
    a.rec = adv && adv.p ? a.cand[adv.p] || null : null;
    a.win = res && typeof res.win === "number" ? res.win : null;
    if (a.win !== null && a.rec) this.state = nextState(this.state, a.win);
    a.state = a.rec && a.win !== null ? this.guard(a) : null;
    a.changed = !!(a.state && this.shown && this.shown !== a.state) || (a.state === "defend" && this.shown !== "defend");
    this.shown = a.state;
    if (a.rec) { a.lesson = this.reason(a, a.rec); this.told[a.lesson.key] = (this.told[a.lesson.key] || 0) + 1; }
    return a;
  }

  // 근거가 부족하거나 추천 행동과 어긋나면 상태를 숨긴다(null).
  guard(a) {
    const s = this.state, r = a.rec, threat = a.riichi.length + a.open.length;
    if (!threat) return null; // 위협이 없으면 공수 상태 대신 패효율·타점·모양을 설명한다
    if (r.risk === null) return null;
    const safest = Math.min(...Object.values(a.cand).map((c) => c.risk));
    if (s === "defend") {
      if (a.last && (a.rank === 4 || a.dealer)) return null; // 화료나 연장이 필요할 수 있다
      if (a.dora >= COACH.bigDora && !(r.genbutsu && r.risk < COACH.riskSome)) return null; // 타점이 높으면 추천도 실제로 안전한 패일 때만
      if (r.risk >= COACH.riskSome && r.risk > safest + COACH.riskSome) return null; // 더 안전한 패가 있는데 위험한 패를 추천
    }
    if (s === "attack") {
      if (r.x > a.minX) return null; // 손을 물리는 추천
      if (r.x > 0 && r.risk >= COACH.cheapRisk) return null;
      if ((a.last && a.rank === 1 || a.riichi.length >= 2) && r.risk >= COACH.riskHigh) return null;
    }
    return s;
  }

  dir(a, l) { return ["", "오른쪽", "맞은편", "왼쪽"][(l - a.me + 4) % 4]; }
  who(a, ls) { return ls.length === 1 ? `${this.dir(a, ls[0])} 상대` : ls.length === 2 ? `${this.dir(a, ls[0])}·${this.dir(a, ls[1])}` : "세 상대"; }

  // 카드 내용. sel: 선택한 패(없으면 추천 설명).
  // 반환 { title, tone, info, head, risk, l2, l3, pics, river, link } — river: 강조할 버림패 위치, link: 강조할 손패(둘을 동시에 쓰지 않는다)
  card(a, sel, lizhiMode = false) {
    const key = (sel || "") + (lizhiMode ? "*" : ""); return a.memo[key] || (a.memo[key] = this.makeCard(a, sel, lizhiMode));
  }
  makeCard(a, sel, lizhiMode) {
    const r = a.rec, c = sel ? a.cand[sel] : r, x = c ? c.x : a.minX, threat = a.threats.length > 0;
    const info = a.state ? STATE[a.state] : a.riichi.length > 1 ? `${a.riichi.length}명 리치` : a.riichi.length ? `${this.dir(a, a.riichi[0])} 리치` : a.open.length ? "운 상대 주의" : "";
    const risk = threat && c && c.risk !== null ? (c.genbutsu ? "현물" : c.risk >= COACH.riskHigh ? "위험" : c.risk >= COACH.riskSome ? "주의" : "") : "";
    const o = { state: a.state, info, head: x <= 0 ? "텐파이" : `${x}샹텐`, risk, tone: "rec", l2: "", l3: "" };
    if (!c) {
      const k = a.adv && a.adv.kind, T = { hule: ["화료 추천", "지금 화료할 수 있어요"], gang: ["깡 추천", "같은 패 네 장이 모였어요"], pingju: ["유국 추천", "이번 국을 다시 시작할 수 있어요"] }[k] || ["", ""];
      return { ...o, title: T[0], l2: T[1] };
    }
    const lz = a.adv.kind === "lizhi", other = !!(sel && r && (sel !== r.p || (lz && !lizhiMode)));
    if (other) return { ...o, title: `${tileName(sel)} 선택`, compare: true, ...this.compare(a, c, r, lizhiMode) };
    const why = a.lesson || this.reason(a, c);
    return { ...o, title: `${sel ? "✓ " : ""}${tileName(c.p)} ${lz ? "리치 추천" : "추천"}`, ...why };
  }

  // ----- 규칙으로 증명하는 모양 -----
  // 손에서 묶음 하나(세 장)를 떼어 내도 샹텐이 그대로면, 그 묶음은 최선의 손 나누기에 들어 있다.
  without(sp, s, ns) {
    const c = sp.clone(), b = c._bingpai[s];
    for (const n of ns) { if (b[n] <= 0) return null; b[n]--; if (n === 5 && b[0] > b[5]) b[0] = b[5]; }
    c._fulou = [...c._fulou, s + ns.join("") + "-"]; c._zimo = null; return this.M.Util.xiangting(c);
  }
  // 양쪽 어느 패가 와도 샹텐이 줄고, 그 패가 이 두 장과 묶일 때만 양면으로 인정한다. (양쪽 패를 이미 들고 있으면 제외)
  ryanmen(c) {
    const out = [];
    for (const s of "mps") for (let n = 2; n <= 7; n++) {
      const b = c.after._bingpai[s]; if (!b[n] || !b[n + 1] || b[n - 1] || b[n + 2] || !c.tiles.includes(s + (n - 1)) || !c.tiles.includes(s + (n + 2))) continue;
      const ok = (d, ns) => { const h = c.after.clone(); h._bingpai[s][d]++; h._zimo = s + d; return this.without(h, s, ns) === c.x - 1; };
      if (ok(n - 1, [n - 1, n, n + 1]) && ok(n + 2, [n, n + 1, n + 2])) out.push({ s, n });
    }
    return out;
  }
  // 추천대로 두면 남는 연결 중, 선택한 패를 버리면 깨지는 것
  broken(r, p) {
    const s = p[0], n = +base(p)[1], b = r.after._bingpai[s];
    if (b[n] === 3 && this.without(r.after, s, [n, n, n]) === r.x) return { text: `${tileName(p)} 세 장 묶음이 깨져요`, link: [base(p), base(p)] };
    if (b[n] === 1 && s !== "z") {
      for (const k of [n - 1, n - 2, n]) if (k >= 1 && k <= 7 && b[k] && b[k + 1] && b[k + 2] && this.without(r.after, s, [k, k + 1, k + 2]) === r.x) return { text: `${run(s, [k, k + 1, k + 2])} 묶음이 깨져요`, link: [k, k + 1, k + 2].filter((v) => v !== n).map((v) => s + v) };
      const y = this.ryanmen(r).find((y) => y.s === s && (y.n === n || y.n + 1 === n));
      if (y) return { text: `${run(s, [y.n, y.n + 1])} 양면이 깨져요`, link: [s + (y.n === n ? n + 1 : y.n)] };
    }
    if (b[n] === 2) return { text: `${tileName(p)} 두 장 짝이 깨져요`, link: [base(p)] };
    return null;
  }

  tenpaiLines(a, c) {
    const t = this.tenpai(a.player, c, a.rule), lz = a.adv.kind === "lizhi", l2 = t.left ? `${t.name} ${t.left}장 대기` : `${t.name} 대기 · 남은 패 없음`;
    let l3 = "텐파이 · 한 장만 더 오면 완성이에요";
    if (t.furiten) l3 = "후리텐 · 내가 버린 대기패라 론은 못 해요";
    else if (lz) l3 = PRINCIPLE.riichi;
    else if (t.noYaku.length) l3 = a.menzen ? "역이 없으면 론할 수 없어요" : t.noYaku.length === t.tiles.length ? "론할 역이 없어요" : `${waitName(t.noYaku)}${base(t.noYaku.at(-1)) === "z3" ? "는" : "은"} 론할 역이 없어요`;
    else if (t.yaku.length) l3 = `${t.yaku[0]} · 역이 있어 론할 수 있어요`;
    return { key: "tenpai", l2, l3 };
  }

  // 추천패 설명: 확인된 이점 가운데 이번 대국에서 덜 보여 준 것을 고른다.
  reason(a, r) {
    const all = Object.values(a.cand), keep = r.x === a.minX, near = all.filter((c) => c.x === a.minX);
    if (a.adv.kind === "lizhi") return this.tenpaiLines(a, r);
    if (a.threats.length && r.safeFor.length) return this.safeLines(a, r, keep);
    if (a.threats.length && r.risk !== null) {
      const safest = Math.min(...all.map((c) => c.risk)), low = r.risk <= safest + 0.005, noSafe = all.every((c) => !c.safeFor.length);
      if (keep && r.x <= 1 && r.risk >= COACH.riskHigh) return { key: "push", l2: `위험하지만 ${r.x ? "1샹텐을" : "텐파이를"} 지켜요`, l3: "현물이 아니라서 론당할 수 있어요" };
      if (!keep && near.every((c) => c.risk > r.risk + 0.005)) return { key: "retreat", l2: `${STEP[r.x - a.minX]} 단계 돌아가고 위험을 낮춰요`, l3: "방총하면 그 점수를 혼자 내야 해요" };
      if (r.risk >= COACH.riskHigh || !keep) return { key: "least", l2: low ? "Miai 예측 위험이 가장 낮은 패예요" : "방총 위험이 있는 패예요", l3: noSafe ? "현물이 없으면 덜 위험한 패를 찾아요" : "현물이 아니면 론당할 수 있어요" };
      if (r.p[0] === "z" && a.seen[r.p] >= 3 && a.state !== "attack") return { key: "honor3", l2: `${tileName(r.p)}${r.p === "z3" ? "가" : "이"} 이미 ${a.seen[r.p]}장 보여요`, l3: "많이 보인 자패는 론당할 모양이 적어요" };
    }
    if (r.x === 0) return this.tenpaiLines(a, r);
    const list = this.lessons(a, r, keep, near);
    return list.reduce((m, v) => ((this.told[v.key] || 0) < (this.told[m.key] || 0) ? v : m));
  }

  safeLines(a, r, keep) {
    const ls = r.safeFor, river = ls.map((l) => this.safe[l].get(base(r.p))), rest = a.threats.filter((l) => !ls.includes(l)), nm = tileName(r.p);
    if (rest.length) return { key: "safe1", river, l2: `${this.who(a, ls)}의 현물이에요`, l3: `${this.who(a, rest)}에게는 현물이 아니에요` };
    if (ls.length > 1) return { key: "safeAll", river, l2: `${this.who(a, ls)} 모두의 현물이에요`, l3: "현물 · 그 상대들은 론할 수 없어요" };
    const d = this.who(a, ls);
    if (a.changed && a.state === "defend" && r.x >= 1) return { key: "defend", river, l2: `텐파이까지 ${STEP[r.x]} 단계 남았어요`, l3: `${d}의 현물로 방총을 피해요` };
    const own = { key: "safe", river, l2: river[0].l === ls[0] ? `${d}가 이미 버린 ${nm}이에요` : `${this.dir(a, ls[0])} 리치 뒤에 통과된 ${nm}이에요`, l3: PRINCIPLE.genbutsu };
    if (r.p === "z3") own.l2 = own.l2.replace("서이에요", "서예요");
    return keep && r.x <= 1 && (this.told.safeKeep || 0) < (this.told.safe || 0) ? { key: "safeKeep", river, l2: `${r.x ? "1샹텐을" : "텐파이를"} 지키는 현물이에요`, l3: `${d}는 이 패로 론할 수 없어요` } : own;
  }

  lessons(a, r, keep, near) {
    const out = [], s = r.p[0], n = +base(r.p)[1], left = r.after._bingpai, best = Math.max(...near.map((c) => c.u));
    const add = (key, l2, l3, more) => out.push({ key, l2, l3, ...more });
    const fu = r.after._fulou.join(""), tiles = this.tilesOf(r.after), md = a.md;
    if (keep) {
      const y = this.ryanmen(r)[0];
      if (y && r.x <= 2) add("ryanmen", "양면을 유지해요", PRINCIPLE.ryanmen, { pics: [[y.s + y.n, y.s + (y.n + 1)], [y.s + (y.n - 1), y.s + (y.n + 2)]] });
      const alone = s === "z" ? !left.z[n] : ![n - 2, n - 1, n, n + 1, n + 2].some((k) => k >= 1 && k <= 9 && left[s][k]);
      if (alone) add(s === "z" ? "honor" : "lone", s === "z" ? `${josa(r.p, "은", "는")} 한 장뿐인 자패예요` : `${josa(r.p, "은", "는")} 이어지는 패가 없어요`, s === "z" ? PRINCIPLE.honor : n === 1 || n === 9 ? PRINCIPLE.edge : PRINCIPLE.lone);
      if (r.u === best) add("ukeire", `유효패가 ${r.u}장으로 가장 많아요`, PRINCIPLE.ukeire);
    }
    // 타점과 역: 버린 뒤의 손패만 보고 말한다
    if (!r.dora && Object.values(a.cand).some((c) => c.dora) && keep) add("dora", "도라를 버리지 않고 진행해요", PRINCIPLE.dora);
    const yao = (p) => p[0] === "z" || /[19]/.test(p[1]);
    if (yao(r.p) && !tiles.some(yao)) add("tanyao", "이제 2~8 숫자패만 남아요", PRINCIPLE.tanyao);
    for (const q of "mps") if (s !== "z" && s !== q && tiles.filter((p) => p[0] === q || p[0] === "z").length >= 10 && (!fu || !new RegExp("[mps]".replace(q, "")).test(fu))) add("honitsu", `${SUIT[q]}과 자패가 ${tiles.filter((p) => p[0] === q || p[0] === "z").length}장 모였어요`, PRINCIPLE.honitsu);
    for (const k of [5, 6, 7, md.zhuangfeng + 1, a.me + 1]) if (left.z[k] === 2 && s + n !== "z" + k && (a.seen["z" + k] || 0) < 4 && !out.some((v) => v.key === "yakuhai")) add("yakuhai", `${tileName("z" + k)} 두 장을 남겨요`, `${tileName("z" + k)} · ${PRINCIPLE.yakuhai}`);
    if (!keep) add("step", `${r.x}샹텐으로 돌아가는 추천이에요`, PRINCIPLE.shanten);
    else if (!out.length) add("keep", `${r.x}샹텐을 유지해요 · 유효패 ${r.u}장`, PRINCIPLE.shanten);
    return out;
  }
  tilesOf(sp) { const o = sp._fulou.flatMap((m) => m.match(/\d/g).map((n) => base(m[0] + n))); for (const s of "mpsz") for (let n = 1; n < sp._bingpai[s].length; n++) for (let i = 0; i < sp._bingpai[s][n]; i++) o.push(s + n); return o; }

  // 선택한 패(c)와 추천패(r)의 확인 가능한 차이. 불리한 점과 유리한 점이 함께 있으면 우열을 말하지 않는다(흰색).
  compare(a, c, r, lizhiMode) {
    if (a.adv.kind === "lizhi" && !lizhiMode && c.x === 0) return { tone: "even", l2: "추천은 리치예요", l3: PRINCIPLE.riichi };
    const cons = [], pros = [], nm = tileName(c.p), threat = a.threats.length > 0, d = c.risk !== null && r.risk !== null ? c.risk - r.risk : 0;
    const lost = r.safeFor.filter((l) => !c.safeFor.includes(l)), gain = c.safeFor.filter((l) => !r.safeFor.includes(l));
    const danger = threat && c.risk !== null && c.risk >= COACH.riskHigh && d >= COACH.riskGap;
    const far = c.x - r.x, what = c.x === 0 ? "대기패" : "유효패";
    if (danger) cons.push(["추천패보다 방총 위험이 높아요", "", "현물이 아니면 론당할 수 있어요"]);
    if (lost.length) cons.push([`${this.who(a, lost)}의 현물이 아니에요`, `${this.who(a, lost)}의 현물이 아니에요`, `${this.who(a, lost)}의 현물은 ${tileName(r.p)}${base(r.p) === "z3" ? "예요" : "이에요"}`, { river: lost.map((l) => this.safe[l].get(base(r.p))) }]);
    if (threat && !danger && d >= COACH.riskGap) cons.push(["추천패보다 방총 위험이 높아요", "방총 위험도 더 높아요", "Miai의 방총 예측을 비교했어요"]);
    if (far > 0) {
      const t = r.x === 0 ? (a.wasTenpai ? "텐파이가 깨져요" : "텐파이가 안 돼요") : `${c.x}샹텐으로 ${STEP[far]} 단계 멀어져요`, b = this.broken(r, c.p);
      cons.push(b && r.p !== c.p ? [b.text, t, t, { link: b.link }, t] : [t, t, PRINCIPLE.shanten]);
    }
    if (c.dora > r.dora) cons.push(["도라를 버리게 돼요", "도라도 버리게 돼요", PRINCIPLE.dora]);
    if (!far && c.u < r.u) cons.push([`${what}가 ${r.u - c.u}장 적어요`, `${what}도 ${r.u - c.u}장 적어요`, c.x === 0 ? "대기패가 많을수록 화료하기 쉬워요" : PRINCIPLE.ukeire]);
    if (gain.length) pros.push([`${this.who(a, gain)}의 현물이에요`]);
    if (threat && d <= -COACH.riskGap) pros.push(["방총 위험은 더 낮아요"]);
    if (far < 0) pros.push([c.x === 0 ? "텐파이가 돼요" : `${c.x}샹텐으로 더 가까워요`]);
    if (c.dora < r.dora) pros.push(["도라를 지켜요"]);
    if (!far && c.u > r.u) pros.push([`${what}는 ${c.u - r.u}장 더 많아요`]);
    if (!cons.length && !pros.length) return { tone: "even", l2: `추천패와 샹텐·${what}가 같아요`, l3: "" };
    const m = cons[0], tone = danger ? "bad" : cons.length && !pros.length ? "warn" : "even";
    if (!m) return { tone, l2: pros[0][0], l3: pros[1] ? pros[1][0] : "어느 쪽이 낫다고 단정할 수는 없어요" };
    if (pros.length && !danger) return { tone, l2: m[4] || m[0], l3: `대신 ${pros[0][0]}`, ...(m[3] || {}) };
    return { tone, l2: m[0], l3: m[4] ? m[4] : cons[1] ? cons[1][4] || cons[1][1] : m[2], ...(danger && cons[1] && cons[1][3] ? cons[1][3] : m[3] || {}) };
  }

  // 울기·론 선택
  callText(player, adv, o) {
    const U = this.M.Util, sp = player.shoupai, x0 = U.xiangting(sp), menzen = sp.menqian;
    const N = { hule: "론", daiminkan: "깡", gang: "깡", pon: "퐁", chi: "치", none: "스킵" };
    const card = (l2, l3 = "") => ({ title: `${N[adv.kind] || ""} 추천`, tone: "rec", info: "", head: x0 <= 0 ? "텐파이" : `${x0}샹텐`, risk: "", l2, l3 });
    if (!adv) return null;
    if (adv.kind === "hule") return card("지금 화료할 수 있어요");
    if (adv.kind === "daiminkan" || adv.kind === "gang") return card("같은 패 네 장을 모아요", "깡을 하면 도라 표시패가 늘어나요");
    const after = (m) => { const c = sp.clone().fulou(m); return Math.min(...c.get_dapai().map((p) => U.xiangting(c.clone().dapai(p.slice(0, 2))))); };
    const name = (x) => (x <= 0 ? "텐파이가" : `${x}샹텐이`), noRiichi = menzen ? "울면 리치는 할 수 없어요" : "";
    if (adv.m) { const x = after(adv.m); return card(x < x0 ? `울면 ${name(x)} 돼요` : "울어도 샹텐은 그대로예요", menzen ? "대신 리치는 할 수 없어요" : ""); }
    if (o.hule) return card("론하지 않는 추천이에요");
    const list = [...(o.peng || []), ...(o.chi || [])], best = list.length ? Math.min(...list.map(after)) : x0;
    return card(best >= x0 ? "울어도 샹텐이 줄지 않아요" : `울면 ${name(best)} 되지만 넘겨요`, noRiichi);
  }
}
