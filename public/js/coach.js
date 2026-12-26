// 코칭(최대 세 줄: 판단 / 추천의 이점 / 배울 원리): 규칙으로 확인한 사실(샹텐·유효패·현물·대기)과 Miai의 화료·방총 예측을 짧은 문장으로 바꾼다.
// 원칙: 확인할 수 없는 의도나 우열은 말하지 않는다. 근거가 서로 어긋나면 공수 상태를 숨기고 사실만 보여 준다.
import { yaku } from "./ko.js?v=11";
import { Compare } from "./compare.js?v=11";

// 실험적 기준값. 화료 예측은 "Miai처럼 계속 둘 때"의 값이며 공수의 손익 비교가 아니다.
export const COACH = {
  attackIn: 0.25, attackOut: 0.15, attackFirst: 0.20, // 공격 지속: 올라올 때 / 벗어날 때 / 첫 판정
  defendIn: 0.02, defendOut: 0.05, defendFirst: 0.03, // 수비 우선: 내려올 때 / 벗어날 때 / 첫 판정
  riskHigh: 0.05, riskSome: 0.02, // 이번 패 위험 표시
  riskGap: 0.03, // 위험 비교 문장을 쓰는 최소 차이
  bigDora: 3, // 도라가 이만큼이면, 추천이 실제로 안전한 패일 때만 "수비 우선"을 표시
  cheapRisk: 0.10, // 텐파이가 아닌데 이보다 위험하면 "공격 지속"을 단정하지 않음
  // 노란 경고를 줄 만큼 줄었는지. 유효패: 3장 이상이면서 20% 이상, 또는 장수와 관계없이 1/3 이상. 대기패: 25% 이상
  ukeMin: 3, ukeRate: 0.2, ukeBig: 1 / 3, waitRate: 0.25,
};
// 유효패(대기패) 감소가 경고할 만큼 큰지. 같은 샹텐끼리만 비교한다.
export function bigDrop(x, from, to) {
  const loss = from - to, rate = from ? loss / from : 0, eps = 1e-9;
  if (loss <= 0) return false;
  return x <= 0 ? rate >= COACH.waitRate - eps : rate >= COACH.ukeBig - eps || (loss >= COACH.ukeMin && rate >= COACH.ukeRate - eps);
}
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
  ryanmen: "양면은 최대 8장, 간짱은 최대 4장이에요", honor: "자패는 숫자처럼 이어 묶을 수 없어요", edge: "1과 9는 한쪽으로만 이어져요", lone: "가까운 숫자가 있어야 묶기 쉬워요",
  genbutsu: "현물 · 그 상대는 이 패로 론할 수 없어요", tanyao: "탕야오는 1·9·자패가 없는 역이에요", honitsu: "혼일색은 한 종류와 자패만 모아요", yakuhai: "세 장을 모으면 역이 돼요", riichi: "리치하면 역이 하나 생겨요",
  suji: "양면은 아니어도 다른 대기는 가능해요", decl: "선언패의 스지는 간짱 대기를 조심해요", small: "차이가 작아서 우열은 말하지 않아요",
};
const DEV = 3; // 대기가 이만큼 이상 넓어질 때만 센다
const mjai = (p) => (p[0] === "z" ? "ESWNPFC"[+p[1] - 1] : p[1] === "0" ? "5" + p[0] + "r" : p[1] + p[0]);
const physIndex = (p) => (p[1] === "0" ? 34 + "mps".indexOf(p[0]) : p[0] === "z" ? 26 + +p[1] : "mps".indexOf(p[0]) * 9 + +p[1] - 1);
const doraOf = (p) => { p = base(p); const n = +p[1]; return p[0] + (p[0] === "z" ? (n < 5 ? (n % 4) + 1 : ((n - 4) % 3) + 5) : (n % 9) + 1); };

// 화료 예측 → 3단계 (경계에서 깜빡이지 않도록 들어갈 때와 나올 때 기준이 다르다)
export function nextState(prev, win) {
  if (prev === "attack") return win >= COACH.attackOut ? "attack" : win < COACH.defendIn ? "defend" : "careful";
  if (prev === "defend") return win < COACH.defendOut ? "defend" : win >= COACH.attackIn ? "attack" : "careful";
  if (prev === "careful") return win >= COACH.attackIn ? "attack" : win < COACH.defendIn ? "defend" : "careful";
  return win >= COACH.attackFirst ? "attack" : win < COACH.defendFirst ? "defend" : "careful";
}

// 오라스(연장 포함): 동풍전은 동4국부터, 반장전은 남4국부터
export const isLast = (md, rule) => md.zhuangfeng * 4 + md.jushu >= ((rule && rule["場数"]) || 1) * 4 - 1;
const ro = (w) => { const k = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return w + (k > 0 && k !== 8 ? "으로" : "로"); }; // 받침(ㄹ 제외)이 있으면 "으로"
const won = (n) => n.toLocaleString("en-US");

export class Coach {
  constructor(Majiang) { this.M = Majiang; this.cmp = new Compare(Majiang); this.told = {}; this.resetHand(); }
  resetHand() { this.safe = [0, 1, 2, 3].map(() => new Map()); this.count = [0, 0, 0, 0]; this.riichi = [false, false, false, false]; this.decl = [null, null, null, null]; this.state = null; this.shown = null; }
  // 현물 추적: 그 사람이 버린 패 + 그 사람의 리치 뒤에 통과된 모든 패
  observe(msg) {
    if (msg.qipai) return this.resetHand();
    if (!msg.dapai) return;
    const { l, p } = msg.dapai, t = base(p);
    const at = { l, i: this.count[l]++ }; // 근거가 되는 버림패의 위치(누구의 몇 번째 버림패)
    const old = this.safe[l].get(t); if (!old || old.l !== l) this.safe[l].set(t, at); // 처음 버린 위치를 남긴다
    for (let i = 0; i < 4; i++) if (i !== l && this.riichi[i] && !this.safe[i].has(t)) this.safe[i].set(t, at);
    if (p.includes("*")) { this.riichi[l] = true; this.decl[l] = at.i; }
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
      cand[p] = { p, x, tiles, u: tiles.reduce((a, t) => a + left(t), 0), live: tiles.filter((t) => left(t)), kinds: tiles.filter((t) => left(t)).length, dora: doraCount(p), risk: null, risks, after: c };
    }
    // 예측값은 상대별로 따로 나온 확률이다. 규칙상 론할 수 없는 상대(현물)는 0으로 두고, 나머지를 더한다(한 명 이상에게 방총할 확률의 상한).
    for (const c of Object.values(cand)) if (c.risks) { c.risks = c.risks.map((v, i) => (this.safe[opp[i]].has(base(c.p)) ? 0 : v)); c.risk = c.risks.reduce((a, b) => a + b, 0); }
    const all = Object.values(cand), minX = Math.min(...all.map((c) => c.x));
    const wasTenpai = !!(sp._zimo && sp._zimo.length === 2 && U.xiangting(sp.clone().dapai(sp._zimo)) === 0);
    // 리치가 없어도 두 번 이상 운 상대에게 실제로 위험한 패가 있으면 위협으로 본다.
    const open = opp.filter((l, i) => !md.shoupai[l].lizhi && md.shoupai[l]._fulou.filter((m) => /[+=-]/.test(m)).length >= 2 && all.some((c) => c.risks && c.risks[i] >= COACH.riskHigh));
    const threats = [...riichi, ...open];
    for (const c of all) { c.safeFor = threats.filter((l) => this.safe[l].has(base(c.p))); c.genbutsu = threats.length > 0 && c.safeFor.length === threats.length;
      // 위협으로 보지 않은 상대 가운데 이 패를 조심해야 할 사람
      const by = c.risks ? opp.map((l, i) => [l, c.risks[i]]).filter(([l]) => !threats.includes(l)).sort((x, y) => y[1] - x[1]) : [], sum = by.reduce((s, v) => s + v[1], 0);
      c.by = threats.length && sum >= COACH.riskSome ? (by[0][1] >= COACH.riskSome ? by.filter((v) => v[1] >= COACH.riskSome) : by.slice(0, 2)).map((v) => v[0]).sort((x, y) => ((x - me + 4) % 4) - ((y - me + 4) % 4)) : null;
      c.reads = threats.filter((l) => !c.safeFor.includes(l)).map((l) => ({ l, ...this.read(seen, c.p, l) })); }
    const scores = [me, ...opp].map((l) => md.defen[md.player_id[l]]);
    return { cand, minX, wasTenpai, riichi, open, threats, seen, hand, memo: {}, dora: [...hand, ...meldTiles(sp)].reduce((a, p) => a + doraCount(p), 0), menzen: sp.menqian,
      dealer: me === 0, last: isLast(md, player._rule), rank: 1 + scores.slice(1).filter((s) => s > scores[0]).length, me, river: md.he[me], md };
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

  // 내 차례가 아니거나 리치한 뒤: 텐파이면 대기를 알려 준다. 아니면 null.
  waiting(player, rule) {
    let sp = player.shoupai; const U = this.M.Util;
    if (sp._zimo) { if (!sp.lizhi || sp._zimo.length !== 2) return null; sp = sp.clone().dapai(sp._zimo); }
    if (U.xiangting(sp) !== 0 || !(U.tingpai(sp) || []).length) return null;
    const { seen } = this.visible(player), md = player._model, w = this.cmp.waits(sp, seen, md, player._menfeng, rule || player._rule), ron = player._neng_rong && !w.furiten, lz = player.shoupai.lizhi, none = w.list.filter((v) => !v.yaku.length);
    w.furiten = !ron; const nm = waitName(w.list.map((v) => v.p));
    const l3 = !ron ? "후리텐 · 지금은 론할 수 없어요" : lz ? "" : none.length === w.list.length ? "역이 없어 론은 안 돼요" : none.length ? `${waitName(none.map((v) => v.p))}${base(none.at(-1).p) === "z3" ? "는" : "은"} 역이 없어 론은 안 돼요` : "";
    if (lz) for (const v of w.list) v.yaku = ["立直"];
    return { title: "텐파이", tone: "", info: lz ? "리치 중" : "", head: "", risk: "", l2: w.list.length > 5 ? `${w.shape} 대기 · 안 보이는 패 ${w.left}장` : w.left ? `${nm} ${w.left}장 대기` : `${nm} 대기 · 남은 패 없음`, l3, side: this.waitView(w, []) };
  }

  // 내 차례 추천이 도착했을 때 한 번 호출한다. 이후 패 선택에 따라 card()로 문장을 고른다.
  onAdvice(player, dapai, adv, res, rule, lizhi = []) {
    const a = this.analyze(player, dapai, res);
    a.adv = adv; a.rule = rule; a.player = player; a.lizhi = (lizhi || []).map((p) => p.slice(0, 2)); a.look = {}; a.top = (res && res.top_k) || [];
    a.rec = adv && adv.p ? a.cand[adv.p] || null : null;
    a.win = res && typeof res.win === "number" ? res.win : null;
    if (a.win !== null && a.rec) this.state = nextState(this.state, a.win);
    a.state = a.rec && a.win !== null ? this.guard(a) : null;
    a.changed = !!(a.state && this.shown && this.shown !== a.state) || (a.state === "defend" && this.shown !== "defend");
    this.shown = a.state;
    a.rival = a.rec ? this.rival(a) : null;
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

  // ----- 수비 읽기: 이 패를 기다릴 수 있는 양면 모양을 하나씩 지운다 -----
  // 스지: 같은 양면의 반대쪽 패가 그 상대의 현물이면 후리텐이라 론할 수 없다. 벽: 양면에 필요한 패가 네 장 다 보이면 만들 수 없다.
  // 간짱·변짱·샹폰·단기는 지우지 못하므로 "안전"이라고 말하지 않는다.
  read(seen, p, l) {
    const s = p[0], n = +base(p)[1]; if (s === "z") return { kind: null, open: [], sides: 0, suji: [], walls: [] };
    const shapes = []; if (n >= 4) shapes.push({ two: [n - 2, n - 1], end: n - 3 }); if (n <= 6) shapes.push({ two: [n + 1, n + 2], end: n + 3 });
    for (const h of shapes) { h.at = this.safe[l].get(s + h.end) || null; h.decl = !!h.at && h.at.l === l && h.at.i === this.decl[l]; h.wall = h.two.find((k) => (seen[s + k] || 0) >= 4) || 0; }
    const open = shapes.filter((h) => !h.at && !h.wall), sj = shapes.filter((h) => h.at), wl = shapes.filter((h) => !h.at && h.wall);
    const kind = open.length ? (sj.length ? "half" : null) : sj.length === shapes.length ? (sj.some((h) => h.decl) ? "decl" : "suji") : sj.length ? "mix" : "wall";
    return { s, kind, sides: shapes.length, open: open.map((h) => h.two), suji: sj.map((h) => ({ n: h.end, ...h.at })), walls: wl.map((h) => h.wall) };
  }
  // 현물이 아닌 위협 상대에 대한 설명. l2/l3: 단독 설명, con: 현물 추천과 비교할 때의 첫 줄, note: 보조 줄
  guardLines(a, c) {
    const rd = c.reads, full = rd.filter((r) => r.kind && r.kind !== "half"), nm = tileName(c.p); if (!rd.length || c.p[0] === "z") return null;
    const river = (rs) => { const o = rs.flatMap((r) => r.suji.map(({ l, i }) => ({ l, i }))); return o.length ? { river: o, mark: "suji" } : {}; };
    if (rd.length > 1) {
      if (full.length === rd.length) return { full: true, l2: `${this.who(a, rd.map((r) => r.l))} 모두 양면은 피해요`, l3: PRINCIPLE.suji, con: "현물은 아니지만 양면은 피해요", note: PRINCIPLE.suji, ...river(rd) };
      if (full.length) { const rest = this.who(a, rd.filter((r) => !full.includes(r)).map((r) => r.l)); return { full: false, l2: `${this.who(a, full.map((r) => r.l))}에게만 양면을 피해요`, l3: `${rest}에게는 양면도 조심해요`, note: `${rest}에게는 양면도 조심해요`, ...river(full) }; }
      return { full: false, note: "여러 상대의 양면에 걸릴 수 있어요" };
    }
    const r = rd[0], d = this.who(a, [r.l]), two = (v) => run(r.s, v), ends = run(r.s, r.suji.map((v) => v.n).sort()), own = r.suji.every((v) => v.l === r.l), wall = run(r.s, [...new Set(r.walls)].sort());
    if (r.kind === "decl") return { full: true, decl: true, l2: r.sides > 1 ? `${ends} 양쪽 스지 · 선언패 포함` : `${this.dir(a, r.l)} 리치 선언패 ${ends}의 스지예요`, l3: PRINCIPLE.decl, con: `현물이 아니라 선언패의 스지예요`, note: PRINCIPLE.decl, ...river(rd) };
    if (r.kind === "suji") return { full: true, l2: r.sides > 1 ? `${d}에게 ${ends} 양쪽 스지예요` : own ? `${d}가 버린 ${ends}의 스지예요` : `${this.dir(a, r.l)} 리치 뒤 통과된 ${ends}의 스지예요`, l3: PRINCIPLE.suji, con: `현물이 아니라 ${ends}의 스지예요`, note: PRINCIPLE.suji, ...river(rd) };
    if (r.kind === "wall") return { full: true, wall: true, l2: `${wall} 네 장이 모두 보여요`, l3: `양면으로는 ${nm}을 기다릴 수 없어요`, con: `현물은 아니지만 ${wall}이 벽이에요`, note: "벽이어도 양면 말고 다른 대기는 있어요", ...(r.walls.length === 1 || wall.length === 2 ? { pics: [[1, 2, 3, 4].map(() => r.s + r.walls[0]), []] } : {}) };
    if (r.kind === "mix") return { full: true, l2: `${ends} 스지와 ${wall} 벽으로 양면을 피해요`, l3: PRINCIPLE.suji, con: `현물이 아니라 스지와 벽이에요`, note: PRINCIPLE.suji, ...river(rd) };
    if (r.kind === "half") return { full: false, l2: `${d}에게 ${ends} 쪽만 스지예요`, l3: `${two(r.open[0])} 양면에는 걸릴 수 있어요`, con: `${ends} 쪽만 스지라 부족해요`, note: `${two(r.open[0])} 양면에는 걸릴 수 있어요`, ...river(rd) };
    return { full: false, note: r.open.length > 1 ? "양쪽 양면에 모두 걸릴 수 있어요" : `${two(r.open[0])} 양면에 걸릴 수 있어요` };
  }

  dir(a, l) { return ["", "오른쪽", "맞은편", "왼쪽"][(l - a.me + 4) % 4]; }
  who(a, ls) { return ls.length === 1 ? `${this.dir(a, ls[0])} 상대` : ls.length === 2 ? `${this.dir(a, ls[0])}·${this.dir(a, ls[1])}` : "세 상대"; }

  // 카드 내용. sel: 선택한 패(없으면 추천 설명).
  // 반환 { title, tone, info, head, risk, l2, l3, pics, river, link } — river: 강조할 버림패 위치, link: 강조할 손패(둘을 동시에 쓰지 않는다)
  card(a, sel, lizhiMode = false) {
    const key = (sel || "") + (lizhiMode ? "*" : ""); return a.memo[key] || (a.memo[key] = { ...this.makeCard(a, sel, lizhiMode), side: this.side(a, sel) });
  }
  // 첫 줄 표지. 다른 상대의 위험을 현물 표시로 가리지 않도록 위험을 먼저 본다.
  chip(a, c) {
    if (c.risk !== null && c.risk >= COACH.riskHigh) return "위험";
    if (c.risk !== null && c.risk >= COACH.riskSome) return "주의";
    if (c.genbutsu) return "현물";
    if (c.risk === null || c.safeFor.length && c.reads.some((r) => !r.kind || r.kind === "half")) return "";
    const ks = c.reads.map((r) => r.kind); return ks.every((k) => k === "suji" || k === "mix") ? "스지" : ks.every((k) => k === "wall") ? "벽" : "";
  }
  makeCard(a, sel, lizhiMode) {
    const r = a.rec, c = sel ? a.cand[sel] : r, x = c ? c.x : a.minX, threat = a.threats.length > 0;
    const info = a.state ? STATE[a.state] : a.riichi.length > 1 ? `${a.riichi.length}명 리치` : a.riichi.length ? `${this.dir(a, a.riichi[0])} 리치` : a.open.length ? "운 상대 주의" : "";
    const risk = threat && c ? this.chip(a, c) : "";
    const o = { state: a.state, info, head: x <= 0 ? "텐파이" : `${x}샹텐`, risk, tone: "rec", l2: "", l3: "" };
    if (!c) {
      const k = a.adv && a.adv.kind, T = { hule: ["화료 추천", "지금 화료할 수 있어요"], gang: ["깡 추천", "같은 패 네 장이 모였어요"], pingju: ["유국 추천", "이번 국을 다시 시작할 수 있어요"] }[k] || ["", ""];
      return { ...o, title: T[0], l2: T[1] };
    }
    const lz = a.adv.kind === "lizhi", other = !!(sel && r && (sel !== r.p || (lz && !lizhiMode)));
    if (other) return { ...o, title: `${tileName(sel)} 선택`, compare: true, ...this.compare(a, c, r, lizhiMode) };
    if (sel && !r) { const k = { hule: "화료", gang: "깡", pingju: "유국" }[a.adv.kind]; return { ...o, title: `${tileName(sel)} 선택`, tone: "even", compare: true, l2: k ? `추천은 ${k}${k === "화료" ? "예요" : "이에요"}` : "추천과 비교할 수 없어요", l3: "" }; }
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

  // 텐파이 추천. Miai는 "리치하고 버리기"와 "그냥 버리기"를 따로 비교하므로, 리치할 수 있는데 고르지 않은 것도 추천의 일부다.
  // 다만 다마텐이 더 낫다는 증명은 아니므로 "리치하지 않는 추천"이라고만 말한다.
  tenpaiLines(a, c) {
    const w = this.waitsOf(a, c), lz = a.adv.kind === "lizhi", can = lz || a.lizhi.includes(c.p), none = w.list.filter((v) => !v.yaku.length), names = w.list.length ? w.list[0].yaku.filter((n) => w.list.every((v) => v.yaku.includes(n))).map(yaku) : [];
    const l2 = c.tiles.length > 5 ? `${w.shape} 대기 · 안 보이는 패 ${w.left}장` : `${w.shape ? w.shape + " " : ""}${waitName(c.tiles)} ${w.left ? `${w.left}장 대기` : "대기 · 남은 패 없음"}`, all = none.length === w.list.length;
    let l3 = "텐파이 · 한 장만 더 오면 완성이에요";
    if (w.furiten) l3 = "후리텐 · 버렸던 패라 론은 못 해요";
    else if (lz) l3 = all ? "지금은 역이 없고, 리치하면 역이 생겨요" : none.length ? `${waitName(none.map((v) => v.p))} 대기는 리치해야 론할 수 있어요` : names.length ? `${names[0]}에 리치를 더해요` : PRINCIPLE.riichi;
    else if (none.length) l3 = a.menzen ? (all ? "역이 없어 쯔모로만 화료해요" : `${waitName(none.map((v) => v.p))}${base(none.at(-1).p) === "z3" ? "는" : "은"} 쯔모로만 화료해요`) : all ? "론할 역이 없어요" : `${waitName(none.map((v) => v.p))}${base(none.at(-1).p) === "z3" ? "는" : "은"} 론할 역이 없어요`;
    else if (names.length) l3 = can ? `리치 없이 ${ro(names[0])} 론할 수 있어요` : `${ro(names[0])} 론할 수 있어요`;
    return { key: lz ? "riichi" : can ? "dama" : "tenpai", topic: "리치·다마텐", l2, l3 };
  }
  waitsOf(a, c) {
    if (!c.waits) { c.waits = this.cmp.waits(c.after, a.seen, a.md, a.me, a.rule); c.waits.furiten = c.waits.furiten || c.tiles.includes(base(c.p)); }
    return c.waits;
  }

  // ----- 후보 비교 -----
  // 추천과 견줄 만한 후보 하나. Miai의 2순위라서가 아니라 샹텐이 같고 종류와 유효패가 비슷해 사람이 헷갈릴 만한 패를 고른다.
  rival(a) {
    const r = a.rec; if (a.adv.kind !== "dapai" || r.x !== a.minX || r.x <= 0) return null;
    const alone = (c) => { const s = c.p[0], n = +base(c.p)[1], b = c.after._bingpai[s]; return s === "z" ? !b[n] : ![n - 2, n - 1, n, n + 1, n + 2].some((k) => k >= 1 && k <= 9 && b[k]); };
    const list = Object.values(a.cand).filter((c) => c.x === r.x && base(c.p) !== base(r.p)); if (!list.length) return null;
    const prob = (p) => { const t = a.top.find((v) => v.mjai && v.mjai.type === "dahai" && v.mjai.pai === mjai(p)); return t ? t.prob : 0; };
    const kind = (c) => (c.p[0] === "z" ? "z" : "n"), ra = alone(r);
    const score = (c) => (c.u === r.u ? 4 : bigDrop(r.x, Math.max(r.u, c.u), Math.min(r.u, c.u)) ? 0 : 2) + (alone(c) === ra ? 2 : 0) + (kind(c) === kind(r) ? 1 : 0) - (c.dora > r.dora ? 2 : 0) + prob(c.p);
    const best = list.reduce((m, c) => (score(c) > score(m) ? c : m)); return score(best) >= 2 ? best : null;
  }
  // 두 후보의 확인된 차이. fav: 누구를 버리는 쪽에 유리한 사실인지("r" 추천 / "c" 비교 후보). rec: 추천 설명용, sel: 그 후보를 골랐을 때용
  facts(a, r, c) {
    const k = c.p; if (a.look[k]) return a.look[k];
    const memo = (a.nextMemo = a.nextMemo || {}), R = tileName(r.p), C = tileName(c.p), out = [], add = (fav, key, topic, rec, sel, note = "") => out.push({ fav, key, topic, rec, sel, note });
    const same = r.x === c.x, d = same ? this.cmp.dev(a.seen, r, c, memo) : null, md = a.md;
    const hr = this.cmp.honor(base(r.p), a.seen, md, a.me), hc = this.cmp.honor(base(c.p), a.seen, md, a.me);
    const single = (v, q) => v.after._bingpai[q[0]][+base(q)[1]] === 0;
    if (c.dora > r.dora) add("r", "dora", "역과 타점", `도라 ${josa(c.p, "을", "를")} 지켜요`, "도라를 버리게 돼요");
    if (c.dora < r.dora) add("c", "dora", "역과 타점", `${C} 버리기는 도라를 지켜요`, "도라를 지켜요");
    const yao = (p) => p[0] === "z" || /[19]/.test(p[1]), tan = (v) => !this.tilesOf(v.after).some(yao);
    if (tan(r) !== tan(c)) tan(r) ? add("r", "tanyao", "역과 타점", "버리면 2~8만 남아 탕야오가 보여요", "추천은 탕야오를 노릴 수 있어요") : add("c", "tanyao", "역과 타점", `탕야오는 ${C} 버리기가 가까워요`, "2~8만 남아 탕야오가 보여요");
    if (hr && hc && single(r, r.p) && single(c, c.p)) {
      const dbl = (h) => h.opp.find((o) => o.han === 2), on = (o) => (o.l === 0 ? "친" : `${this.dir(a, o.l)} 상대`);
      if (!hr.mine && hc.mine) add("r", "honor", "자패 처리", `${josa(r.p, "은", "는")} 세 장 모아도 역이 없어요`, `${josa(c.p, "은", "는")} 세 장이면 역이 돼요`);
      if (hr.mine && !hc.mine) add("c", "honor", "자패 처리", `역이 되는 패는 ${R}이에요`.replace("서이", "서"), `${josa(c.p, "은", "는")} 모아도 역이 없는 패예요`);
      if (dbl(hc) && hc.blocked) add("r", "double", "자패 처리", `${on(dbl(hc))}에게 2판인 ${josa(c.p, "을", "를")} 쥐어 퐁을 막아요`, hc.open ? `지금 ${on(dbl(hc))}이 퐁하면 2판이에요`.replace("상대이", "상대가") : `이제 아무도 ${josa(c.p, "을", "를")} 퐁할 수 없어요`);
      else if (dbl(hc)) add("r", "double", "자패 처리", `${josa(c.p, "은", "는")} ${on(dbl(hc))}에게 2판이에요`, `${on(dbl(hc))}에게 2판인 패를 일찍 정리해요`);
      if (dbl(hr)) hr.open ? add("r", "double", "자패 처리", `${on(dbl(hr))}에게 2판인 ${josa(r.p, "을", "를")} 일찍 정리해요`, `${josa(r.p, "은", "는")} ${on(dbl(hr))}에게 2판이라 늦으면 부담돼요`) : add("r", "double", "자패 처리", `${josa(r.p, "은", "는")} 이제 아무도 퐁할 수 없어요`, `${josa(r.p, "은", "는")} 이제 아무도 퐁할 수 없어요`);
    }
    if (d) {
      const g = d.keepR.n - d.keepC.n, far = Math.abs(g) >= 4;
      const more = (q, n) => `안 보이는 패는 ${josa(q, "이", "가")} ${n}장 많아요`, zz = hr && hc, zd = zz ? hr.left - hc.left : 0; // 자패끼리는 겹칠 수 있는 장수로 말한다
      if (zz) { if (zd) { const t = more(zd > 0 ? r.p : c.p, Math.abs(zd)); add(zd > 0 ? "c" : "r", "dev", "자패 처리", t, t); } }
      else if (g > 0) add("c", "dev", "고립패 정리", far ? `발전만 보면 ${C} 버리기가 좋아요` : `발전할 패는 ${R} 쪽이 ${g}장 많아요`, `발전할 패는 ${g}장 더 남아요`);
      else if (g < 0) add("r", "dev", "고립패 정리", `남긴 ${C}의 발전패가 ${-g}장 더 많아요`, `발전할 패가 ${-g}장 줄어요`);
      out.at(-1) && g && (out.at(-1).far = far);
    }
    // 남겨 둔 숫자패가 나중에 양면에 걸릴 여지. 위협이 없을 때만 참고로 말한다.
    if (!a.threats.length && !hr && !hc) {
      const er = this.cmp.ryanmenRoom(a.seen, r.p), ec = this.cmp.ryanmenRoom(a.seen, c.p), why = (e, p) => (e.scarce.length ? `${tileName(e.scarce[0])}이 ${a.seen[e.scarce[0]] >= 4 ? "네" : "세"} 장 보여 ${josa(p, "은", "는")} 양면에 덜 걸려요` : `${josa(p, "은", "는")} 한쪽 양면만 조심하면 돼요`);
      const less = (x, y) => x.room <= y.room / 2 && (x.scarce.length || x.sides < y.sides);
      if (less(ec, er)) add("r", "later", "공격과 수비 전환", `${josa(c.p, "은", "는")} 나중에 양면에 덜 걸려요`, `${josa(r.p, "은", "는")} 나중에 양면에 더 걸려요`, why(ec, c.p));
      if (less(er, ec)) add("c", "later", "공격과 수비 전환", `${josa(r.p, "은", "는")} 남겨도 양면에 덜 걸려요`, `${josa(r.p, "은", "는")} 나중에 양면에 덜 걸려요`, why(er, r.p));
    }
    return (a.look[k] = { list: out, dev: d, hr, hc, sameU: same && r.u === c.u });
  }
  // 추천 설명: 비교 후보와 무엇이 같고 무엇이 다른지
  versus(a, r, c) {
    const f = this.facts(a, r, c), C = tileName(c.p), g = r.u - c.u, pro = f.list.filter((v) => v.fav === "r" && (v.key !== "dev" || g <= 0)), con = f.list.filter((v) => v.fav === "c" && (v.key !== "dev" || v.far)), miss = r.live.filter((t) => !c.live.includes(t));
    const l2 = !g ? `${josa(c.p, "과", "와")} 샹텐·유효패가 같아요` : g > 0 ? `${C} 버리기보다 유효패가 ${g}장 많아요` : `유효패는 ${C} 버리기가 ${-g}장 많아요`;
    const later = pro.find((v) => v.key === "later"), dev = con.find((v) => v.key === "dev");
    let l3 = "", topic = "";
    if (dev && later && pro.length === 1) { l3 = `발전은 ${C}, 수비는 ${tileName(r.p)} 버리기예요`; topic = "고립패 정리"; }
    else if (pro.length) { l3 = pro[0].rec; topic = pro[0].topic; }
    else if (g > 0) { l3 = miss.length && waitName(miss).length <= 11 ? `${C} 버리면 ${waitName(miss)}을 놓쳐요` : PRINCIPLE.ukeire; topic = "유효패 손실"; }
    else if (con.length) { l3 = con[0].rec; topic = con[0].topic; }
    else l3 = "계산으로는 우열을 가리지 못했어요";
    return { key: "versus", topic, l2, l3 };
  }
  // 오른쪽 비교판. 패 그림으로 보여 줄 자료만 만든다. 같은 수치는 한 줄로 줄인다.
  side(a, sel) {
    const r = a.rec, c = sel && r && sel !== r.p ? a.cand[sel] : !sel || (r && sel === r.p) ? a.rival : null, t = sel ? a.cand[sel] : r;
    if (a.adv.kind === "lizhi" || (t && t.x === 0)) return t && t.x === 0 ? this.waitSide(a, t) : null;
    if (!r || !c || a.threats.length || base(c.p) === base(r.p) || c.x !== r.x || r.x !== a.minX) return null;
    const f = this.facts(a, r, c), row = (v, h) => ({ p: v.p, tiles: v.tiles, n: v.n, tag: h ? this.honorTag(a, h) : v.ryanmen.length ? `${tileName(v.ryanmen[0])}이 오면 양면` : "" });
    const rows = [row(f.dev.keepR, f.hr), row(f.dev.keepC, f.hc)], over = f.dev.keepR.n >= f.dev.keepC.n ? f.dev.keepC : f.dev.keepR, far = f.list.find((v) => v.key === "later");
    const note = over.over.length && over.over.length < 4 ? `${waitName(over.over)}은 ${tileName(over.p)} 없이도 도움이 돼요` : "";
    return { type: "cmp", head: f.sameU ? `둘 다 ${r.x}샹텐 · 유효패 ${r.u}장` : `유효패 ${tileName(r.p)} ${r.u}장 · ${tileName(c.p)} ${c.u}장`, rows, notes: [note, far ? far.note : ""].filter(Boolean).slice(0, 2) };
  }
  honorTag(a, h) {
    const two = h.opp.find((o) => o.han === 2), who = two && (two.l === 0 ? "친" : this.dir(a, two.l));
    return h.mine === 2 ? "내게 2판" : two ? `${who}에게 2판${h.mine ? " · 내게 1판" : ""}` : h.mine ? "역패 1판" : "내게는 역이 아님";
  }
  // 대기판: 패마다 남은 장수와 역. 점수는 론 기준이며 뒷도라·일발은 넣지 않는다.
  waitSide(a, c) {
    const w = this.waitsOf(a, c), lz = a.adv.kind === "lizhi" && a.rec && c.p === a.rec.p, can = lz || a.lizhi.includes(c.p), notes = [], span = (k) => { const v = w.list.map((x) => x[k]); return Math.min(...v) === Math.max(...v) ? won(v[0]) : `${won(Math.min(...v))}~${won(Math.max(...v))}`; };
    const none = w.list.every((v) => !v.dama);
    if (can) notes.push(w.furiten ? `리치해도 쯔모만 돼요 · 1,000점 공탁` : `론 ${none ? "불가" : span("dama") + "점"} → 리치 ${span("riichi")}점`);
    else if (!w.furiten && !none) notes.push(`론 ${span("dama")}점`);
    if (can && !a.last) { const better = this.widen(a, c, w); notes.push(better || (a.riichi.length ? "이미 리치한 상대가 있어요" : "리치하면 1,000점을 내고 손을 못 바꿔요")); }
    if (a.last) notes.push(this.standing(a));
    return this.waitView(w, notes.slice(0, 2));
  }
  waitView(w, notes) { return { type: "wait", head: `${w.shape ? w.shape + " " : ""}대기 · ${w.left ? `안 보이는 패 ${w.left}장` : "남은 패 없음"}`, furiten: w.furiten, waits: w.list.map((v) => ({ p: v.p, n: v.left, no: !v.yaku.length })), notes }; }
  // 리치하지 않고 한 장 더 바꾸면 대기가 넓어지는 패가 있는지
  widen(a, c, w) {
    if (w.left > 5) return ""; const memo = (a.nextMemo = a.nextMemo || {}); let n = 0;
    for (const s of "mpsz") for (let k = 1; k <= (s === "z" ? 7 : 9); k++) { const t = s + k, l = 4 - (a.seen[t] || 0); if (l <= 0 || c.tiles.includes(t)) continue; const v = this.cmp.next(c.after, a.seen, t, memo); if (v.x === 0 && v.u >= w.left + DEV) n += l; }
    return n ? `기다리면 대기가 넓어질 패 ${n}장` : "";
  }
  standing(a) {
    const md = a.md, sc = [0, 1, 2, 3].map((l) => md.defen[md.player_id[l]]), mine = sc[a.me], up = Math.min(...sc.filter((v) => v > mine));
    return a.rank === 1 ? `오라스 1위 · 2위와 ${won(mine - Math.max(...sc.filter((_, l) => l !== a.me)))}점 차` : `오라스 ${a.rank}위 · 위와 ${won(up - mine)}점 차`;
  }

  // 추천패 설명: 확인된 이점 가운데 이번 대국에서 덜 보여 준 것을 고른다.
  reason(a, r) {
    const all = Object.values(a.cand), keep = r.x === a.minX, near = all.filter((c) => c.x === a.minX);
    if (a.adv.kind === "lizhi") return this.tenpaiLines(a, r);
    if (a.threats.length && r.safeFor.length) return this.safeLines(a, r, keep);
    if (a.threats.length && r.risk !== null) {
      const safest = Math.min(...all.map((c) => c.risk)), low = r.risk <= safest + 0.005, noSafe = all.every((c) => !c.safeFor.length), g = this.guardLines(a, r);
      if (keep && r.x <= 1 && r.risk >= COACH.riskHigh) return { key: "push", l2: `위험하지만 ${r.x ? "1샹텐을" : "텐파이를"} 지켜요`, l3: "현물이 아니라서 론당할 수 있어요", ...(g && g.note ? { l3: g.note, ...(g.river ? { river: g.river, mark: "suji" } : {}) } : {}) };
      if (!keep && near.every((c) => c.risk > r.risk + 0.005)) return { key: "retreat", l2: `${STEP[r.x - a.minX]} 단계 돌아가고 위험을 낮춰요`, l3: "방총하면 그 점수를 혼자 내야 해요" };
      if (g && g.full && r.risk < COACH.riskHigh && a.state !== "attack") return { key: g.wall ? "wall" : "suji", l2: g.l2, l3: g.l3, ...this.hl(g) };
      if (r.risk >= COACH.riskHigh || !keep) return { key: "least", l2: low ? "Miai 예측 위험이 가장 낮은 패예요" : "방총 위험이 있는 패예요", l3: noSafe ? "현물이 없으면 덜 위험한 패를 찾아요" : "현물이 아니면 론당할 수 있어요" };
      if (r.p[0] === "z" && a.seen[r.p] >= 3 && a.state !== "attack") return { key: "honor3", l2: `${tileName(r.p)}${r.p === "z3" ? "가" : "이"} 이미 ${a.seen[r.p]}장 보여요`, l3: "많이 보인 자패는 론당할 모양이 적어요" };
    }
    if (r.x === 0) return this.tenpaiLines(a, r);
    if (!a.threats.length && a.rival) return this.versus(a, r, a.rival);
    const list = this.lessons(a, r, keep, near);
    return list.reduce((m, v) => ((this.told[v.key] || 0) < (this.told[m.key] || 0) ? v : m));
  }

  hl(g) { return g.river ? { river: g.river, mark: g.mark } : g.pics ? { pics: g.pics } : {}; }

  safeLines(a, r, keep) {
    const ls = r.safeFor, river = ls.map((l) => this.safe[l].get(base(r.p))), rest = a.threats.filter((l) => !ls.includes(l)), nm = tileName(r.p);
    if (rest.length) return { key: "safe1", river, l2: `${this.who(a, ls)}의 현물이에요`, l3: r.reads.length && r.reads.every((v) => v.kind === "suji") ? `${this.who(a, rest)}에게는 스지일 뿐이에요` : `${this.who(a, rest)}에게는 현물이 아니에요` };
    if (r.by !== null) return { key: "safeBut", river, l2: `${this.who(a, ls)}의 현물이에요`, l3: `${this.who(a, r.by)}에게는 주의가 필요해요` };
    if (ls.length > 1) return { key: "safeAll", river, l2: `${this.who(a, ls)} 모두의 현물이에요`, l3: "현물 · 그 상대들은 론할 수 없어요" };
    const d = this.who(a, ls);
    if (a.changed && a.state === "defend" && r.x >= 1) return { key: "defend", river, l2: `${d} 현물 · ${r.x > 4 ? `아직 ${r.x}샹텐` : `텐파이까지 ${STEP[r.x]} 단계`}`, l3: "완성이 멀수록 안전패의 가치가 커져요" };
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
      if (y && r.x <= 2) add("ryanmen", "양면을 남겨요", PRINCIPLE.ryanmen, { pics: [[y.s + y.n, y.s + (y.n + 1)], [y.s + (y.n - 1), y.s + (y.n + 2)]] });
      const alone = s === "z" ? !left.z[n] : ![n - 2, n - 1, n, n + 1, n + 2].some((k) => k >= 1 && k <= 9 && left[s][k]);
      if (alone) add(s === "z" ? "honor" : "lone", s === "z" ? `${josa(r.p, "은", "는")} 한 장뿐인 자패예요` : `${josa(r.p, "은", "는")} 이어지는 패가 없어요`, s === "z" ? PRINCIPLE.honor : n === 1 || n === 9 ? PRINCIPLE.edge : PRINCIPLE.lone);
      const w = s !== "z" && this.weakPair(r); if (w) add(w.key, `${run(s, w.two)} ${w.name}을 풀어요`, `${w.name}은 ${run(s, [w.want])} 한 종류만 기다려요`);
      if (r.u === best) add("ukeire", `유효패 ${r.kinds}종 ${r.u}장으로 가장 많아요`, PRINCIPLE.ukeire);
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
  // 버리는 패가 다른 패와 섞이지 않은 변짱·간짱의 한 장인지
  weakPair(r) {
    const s = r.p[0], n = +base(r.p)[1], b = r.after._bingpai[s], near = (k, skip) => [k - 2, k - 1, k, k + 1, k + 2].filter((v) => v >= 1 && v <= 9 && v !== skip && b[v]);
    const ns = near(n); if (ns.length !== 1 || ns[0] === n || b[ns[0]] !== 1) return null;
    const m = ns[0]; if (near(m).some((v) => v !== m)) return null;
    const two = [Math.min(n, m), Math.max(n, m)], [lo, hi] = two;
    if (hi - lo === 2) return { key: "kanchan", name: "간짱", two, want: lo + 1 };
    return lo === 1 ? { key: "penchan", name: "변짱", two, want: 3 } : hi === 9 ? { key: "penchan", name: "변짱", two, want: 7 } : null;
  }
  tilesOf(sp) { const o = sp._fulou.flatMap((m) => m.match(/\d/g).map((n) => base(m[0] + n))); for (const s of "mpsz") for (let n = 1; n < sp._bingpai[s].length; n++) for (let i = 0; i < sp._bingpai[s][n]; i++) o.push(s + n); return o; }

  // 선택한 패(c)와 추천패(r)의 확인 가능한 차이.
  // 불이익은 큰 것(major)과 작은 것으로 나눈다. 큰 불이익만 있을 때 노랑, 장점이 함께 있거나 차이가 작으면 흰색이다.
  compare(a, c, r, lizhiMode) {
    if (a.adv.kind === "lizhi" && !lizhiMode && c.x === 0) return { tone: "even", topic: "리치·다마텐", l2: "추천은 리치예요", l3: c.p === r.p && this.waitsOf(a, c).list.every((v) => !v.yaku.length) ? "그냥 버리면 역이 없어 론은 안 돼요" : PRINCIPLE.riichi };
    const cons = [], pros = [], threat = a.threats.length > 0, d = c.risk !== null && r.risk !== null ? c.risk - r.risk : 0, some = c.risk === null || c.risk >= COACH.riskSome;
    const con = (major, lead, also, l3, hl = {}) => cons.push({ major, lead, also, l3, hl });
    const lost = r.safeFor.filter((l) => !c.safeFor.includes(l)), gain = c.safeFor.filter((l) => !r.safeFor.includes(l)), g = threat ? this.guardLines(a, c) : null;
    const danger = threat && c.risk !== null && c.risk >= COACH.riskHigh && d >= COACH.riskGap, by = c.by !== null && c.genbutsu ? `${c.safeFor.length > 1 ? "두 명" : this.dir(a, c.safeFor[0])}에겐 현물 · ${c.by.length > 1 ? "나머지는" : `${this.dir(a, c.by[0])}은`} 주의해요` : "";
    const far = c.x - r.x, what = c.x === 0 ? "대기패" : "유효패";
    // 수비 우선일 때 추천패만큼 안전하거나 예측 위험이 낮으면, 손이 늦어지는 것은 큰 불이익으로 보지 않는다.
    const fold = a.state === "defend" && ((!lost.length && d <= 0.005) || !some), grow = !fold;
    if (danger) con(true, "추천패보다 방총 위험이 높아요", "", (g && g.note) || by || "현물이 아니면 론당할 수 있어요", g && g.river ? this.hl(g) : {});
    if (lost.length) {
      const one = a.threats.length === 1, no = `${this.who(a, lost)}의 현물이 아니에요`;
      if (one && g && g.con) con(some, g.con, no, g.note, g.river ? this.hl(g) : {});
      else con(some, no, no, some ? (g && g.note) || `${this.who(a, lost)}의 현물은 ${tileName(r.p)}${base(r.p) === "z3" ? "예요" : "이에요"}` : "Miai 예측 위험은 낮은 편이에요", some && !(g && g.note) ? { river: lost.map((l) => this.safe[l].get(base(r.p))) } : {});
    }
    if (threat && !danger && d >= COACH.riskGap) con(true, "추천패보다 방총 위험이 높아요", "방총 위험도 더 높아요", (g && g.note) || by || "Miai의 방총 예측을 비교했어요", g && g.river ? this.hl(g) : {}), (cons.at(-1).gap = true);
    if (far > 0) {
      const t = r.x === 0 ? (a.wasTenpai ? "텐파이가 깨져요" : "텐파이가 안 돼요") : `${c.x}샹텐으로 ${STEP[far]} 단계 멀어져요`, b = grow && r.p !== c.p ? this.broken(r, c.p) : null;
      if (b) { con(true, b.text, t, t, { link: b.link }); cons.at(-1).step = t; } else con(grow, t, t, grow ? PRINCIPLE.shanten : "지금은 안전이 먼저인 상황이에요");
    }
    if (c.dora > r.dora) con(grow, "도라를 버리게 돼요", "도라도 버리게 돼요", PRINCIPLE.dora);
    if (!far && c.u < r.u) {
      const big = grow && bigDrop(c.x, r.u, c.u), miss = r.live.filter((t) => !c.live.includes(t)), nm = waitName(miss), ga = miss.length && miss.at(-1) === "z3" ? "가" : "이";
      const why = !miss.length || nm.length > 11 ? (c.x === 0 ? "대기패가 많을수록 화료하기 쉬워요" : PRINCIPLE.ukeire) : c.x === 0 ? `${nm}${ga} 나와도 화료할 수 없어요` : `${nm}${ga} 와도 진전이 없어요`;
      if (!c.u) con(true, `남은 ${what}가 없어요`, `남은 ${what}도 없어요`, "네 장이 모두 보이면 기다릴 수 없어요");
      else con(big, `${what}가 ${r.u - c.u}장 적어요`, `${what}도 ${r.u - c.u}장 적어요`, big ? why : grow ? PRINCIPLE.small : "지금은 안전이 먼저인 상황이에요");
    }
    if (c.x === 0 && r.x === 0) { const fc = this.tenpai(a.player, c, a.rule).furiten, fr = this.tenpai(a.player, r, a.rule).furiten; if (fc && !fr) con(true, "후리텐이 돼서 론할 수 없어요", "후리텐이라 론도 못 해요", "내가 버린 패로는 론할 수 없어요"); if (fr && !fc) pros.push("후리텐이 아니라 론할 수 있어요"); }
    if (gain.length) pros.push(`${this.who(a, gain)}의 현물이에요`);
    // 위험이 3%p 이상 낮거나, 절반 이하이면서 1%p 이상 낮으면 안전을 얻은 선택으로 본다.
    if (threat && (d <= -COACH.riskGap || (d <= -0.01 && c.risk <= r.risk / 2))) pros.push("방총 위험은 더 낮아요");
    if (far < 0) pros.push(c.x === 0 ? "텐파이가 돼요" : `${c.x}샹텐으로 더 가까워요`);
    if (c.dora < r.dora) pros.push("도라를 지켜요");
    if (!far && c.u > r.u) pros.push(`${what}는 ${c.u - r.u}장 더 많아요`);
    // 샹텐이 같고 수치로 갈리지 않으면 발전·자패·수비의 차이를 찾는다. 추천에 불리한 사실도 그대로 말한다.
    const fs = !threat && !far && c.x > 0 && base(c.p) !== base(r.p) ? this.facts(a, r, c).list.filter((v) => v.key !== "dora") : [];
    if (!cons.length && !pros.length) { const v = fs.find((q) => q.key !== "later") || fs[0]; return { tone: "even", topic: v ? v.topic : "", l2: `추천패와 샹텐·${what}가 같아요`, l3: by || (v ? v.sel : c.x > 0 && !threat ? "계산으로는 우열을 가리지 못했어요" : "") }; }
    // 현물 대신 스지·벽인 패를 골랐으면 그 차이를 먼저 알려 주고, 손의 손해는 다음 줄에 둔다.
    const read = !danger && g && g.con ? cons.find((v) => v.lead === g.con) : null, rank = (v) => (v === read ? 0 : v.major ? 1 : 2);
    const list = cons.slice().sort((x, y) => rank(x) - rank(y)), m = list[0], tone = danger ? "bad" : cons.some((v) => v.major) && !pros.length ? "warn" : "even";
    if (!m) return { tone, l2: pros[0], l3: by || pros[1] || "어느 쪽이 낫다고 단정할 수는 없어요", ...(gain.length ? { river: gain.map((l) => this.safe[l].get(base(c.p))) } : {}) };
    if (by && !danger) return { tone, l2: m.step || m.lead, l3: by, ...m.hl }; // 현물인데 주의 표시가 붙은 까닭을 먼저 알려 준다
    if (pros.length && !danger) return { tone, l2: m.step || m.lead, l3: m === read ? pros[0] : `대신 ${pros[0]}`, ...m.hl };
    if (!m.major && !threat && fs.length && m.l3 === PRINCIPLE.small) return { tone, topic: fs[0].topic, l2: m.lead, l3: fs.find((v) => v.fav === "c") ? `대신 ${fs.find((v) => v.fav === "c").sel}` : fs[0].sel, ...m.hl };
    const nx = list.slice(1).find((v) => !(m === read && v.gap)); // 스지 설명 뒤에 같은 위험 이야기를 되풀이하지 않는다
    if (m !== read && !danger && threat && g && g.full && !m.hl.link && !(nx && nx.major)) return { tone, l2: m.lead, l3: g.note, ...(g.river ? this.hl(g) : {}) };
    return { tone, l2: m.lead, l3: m.step || (danger || !nx || !nx.major ? m.l3 : nx.step || nx.also), ...m.hl };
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
