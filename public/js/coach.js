// 한 줄 코칭: 규칙으로 확인한 사실(샹텐·유효패·현물·대기)과 Miai의 화료·방총 예측을 짧은 문장으로 바꾼다.
// 원칙: 확인할 수 없는 의도나 우열은 말하지 않는다. 근거가 서로 어긋나면 공수 상태를 숨기고 사실만 보여 준다.
import { yaku } from "./ko.js";

// 실험적 기준값. 화료 예측은 "Miai처럼 계속 둘 때"의 값이며 공수의 손익 비교가 아니다.
export const COACH = {
  attackIn: 0.25, attackOut: 0.15, attackFirst: 0.20, // 공격 지속: 올라올 때 / 벗어날 때 / 첫 판정
  defendIn: 0.02, defendOut: 0.05, defendFirst: 0.03, // 수비 우선: 내려올 때 / 벗어날 때 / 첫 판정
  riskHigh: 0.05, riskSome: 0.02, // 이번 패 위험 표시
  riskGap: 0.03, // 위험 비교 문장을 쓰는 최소 차이
  bigDora: 3, // 도라가 이만큼이면 "수비 우선"을 단정하지 않음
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
  constructor(Majiang) { this.M = Majiang; this.resetHand(); }
  resetHand() { this.safe = [0, 1, 2, 3].map(() => new Set()); this.riichi = [false, false, false, false]; this.state = null; this.shown = null; }
  // 현물 추적: 그 사람이 버린 패 + 그 사람의 리치 뒤에 통과된 모든 패
  observe(msg) {
    if (msg.qipai) return this.resetHand();
    if (!msg.dapai) return;
    const { l, p } = msg.dapai, t = base(p);
    this.safe[l].add(t);
    for (let i = 0; i < 4; i++) if (this.riichi[i]) this.safe[i].add(t);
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
      cand[p] = { p, x, tiles, u: tiles.reduce((a, t) => a + left(t), 0), dora: doraCount(p), risk: risks ? risks.reduce((a, b) => a + b, 0) : null, risks,
        genbutsu: riichi.length > 0 && riichi.every((l) => this.safe[l].has(base(p))), after: c };
    }
    const all = Object.values(cand), minX = Math.min(...all.map((c) => c.x));
    const wasTenpai = !!(sp._zimo && sp._zimo.length === 2 && U.xiangting(sp.clone().dapai(sp._zimo)) === 0);
    // 리치가 없어도 두 번 이상 운 상대에게 실제로 위험한 패가 있으면 위협으로 본다.
    const open = opp.filter((l, i) => !md.shoupai[l].lizhi && md.shoupai[l]._fulou.filter((m) => /[+=-]/.test(m)).length >= 2 && all.some((c) => c.risks && c.risks[i] >= COACH.riskHigh));
    const scores = [me, ...opp].map((l) => md.defen[md.player_id[l]]);
    return { cand, minX, wasTenpai, riichi, open, dora: [...hand, ...meldTiles(sp)].reduce((a, p) => a + doraCount(p), 0), menzen: sp.menqian,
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
    const left = tiles.reduce((a, t) => a + Math.max(0, 4 - (seen[t] || 0)), 0);
    return { state: null, label: sp.lizhi ? "리치 중" : "", head: "텐파이", risk: "", text: !left ? `${waitName(tiles)} 대기 · 남은 패 없음` : `${waitName(tiles)} ${left}장` + (player._neng_rong ? " 대기" : " · 후리텐(론 불가)") };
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
    return a;
  }

  // 근거가 부족하거나 추천 행동과 어긋나면 상태를 숨긴다(null).
  guard(a) {
    const s = this.state, r = a.rec, threat = a.riichi.length + a.open.length;
    if (!threat) return s === "attack" ? s : null; // 위협이 없을 때 낮은 화료 예측은 수비 근거가 아니다
    if (r.risk === null) return null;
    const safest = Math.min(...Object.values(a.cand).map((c) => c.risk));
    if (s === "defend") {
      if (a.last && (a.rank === 4 || a.dealer)) return null; // 화료나 연장이 필요할 수 있다
      if (a.dora >= COACH.bigDora) return null; // 타점이 높아 화료율만으로 정할 수 없다
      if (r.risk >= COACH.riskSome && r.risk > safest + COACH.riskSome) return null; // 더 안전한 패가 있는데 위험한 패를 추천
    }
    if (s === "attack") {
      if (r.x > a.minX) return null; // 손을 물리는 추천
      if (r.x > 0 && r.risk >= COACH.cheapRisk) return null;
      if ((a.last && a.rank === 1 || a.riichi.length >= 2) && r.risk >= COACH.riskHigh) return null;
    }
    return s;
  }

  // 카드 내용. sel: 선택한 패(없으면 추천 설명). 반환 { state, head, risk, text, compare }
  card(a, sel, lizhiMode = false) {
    const c = sel ? a.cand[sel] : a.rec, r = a.rec;
    const x = c ? c.x : a.minX, head = x <= 0 ? "텐파이" : `${x}샹텐`;
    const threat = a.riichi.length + a.open.length > 0;
    const label = a.state ? STATE[a.state] : a.riichi.length ? (a.riichi.length > 1 ? `${a.riichi.length}명 리치` : "상대 리치") : a.open.length ? "운 상대 주의" : "";
    const risk = threat && c && c.risk !== null ? (c.genbutsu && c.risk < COACH.riskSome ? "안전" : c.risk >= COACH.riskHigh ? "위험" : c.risk >= COACH.riskSome ? "약간 위험" : "위험 낮음") : "";
    const compare = !!(sel && r && (sel !== r.p || (a.adv.kind === "lizhi" && !lizhiMode)));
    return { state: a.state, label, head, risk, compare, text: compare ? this.compareText(a, c, r, lizhiMode) : this.reasonText(a, c) };
  }

  tenpaiText(a, c) {
    const t = this.tenpai(a.player, c, a.rule);
    if (!t.left) return `${t.name} 대기 · 남은 패 없음`;
    if (t.furiten) return `${t.name} ${t.left}장 · 후리텐(론 불가)`;
    if (!a.menzen && t.noYaku.length) return t.noYaku.length === t.tiles.length ? `${t.name} 대기 · 론할 역이 없어요` : `${waitName(t.noYaku)}${t.noYaku.at(-1) === "z3" ? "는" : "은"} 론할 역이 없어요`;
    const s = `${t.name} ${t.left}장 대기`;
    return a.adv.kind !== "lizhi" && t.yaku.length && (s + t.yaku[0]).length <= 15 ? `${s} · ${t.yaku[0]}` : s;
  }

  // 추천패의 근거 한 가지
  reasonText(a, r) {
    if (!r) {
      const k = a.adv && a.adv.kind;
      return k === "hule" ? "화료할 수 있어요" : k === "gang" ? "깡을 추천해요" : k === "pingju" ? "유국 선언을 추천해요" : "";
    }
    const all = Object.values(a.cand), keep = r.x === a.minX, best = Math.max(...all.filter((c) => c.x === a.minX).map((c) => c.u));
    if (a.adv.kind === "lizhi") return this.tenpaiText(a, r);
    if (a.riichi.length && r.genbutsu) {
      if (keep && r.x <= 1) return `${r.x ? "1샹텐을" : "텐파이를"} 지키는 현물이에요`;
      return a.riichi.length > 1 ? "리치한 모두의 현물이에요" : "리치 상대의 현물이에요";
    }
    if (a.riichi.length + a.open.length && r.risk !== null) {
      const safest = Math.min(...all.map((c) => c.risk));
      if (r.risk >= COACH.riskHigh) return keep && r.x <= 1 ? `위험하지만 ${r.x ? "1샹텐을" : "텐파이를"} 지켜요` : r.risk <= safest + 0.005 ? "그나마 덜 위험한 패예요" : r.x <= a.minX ? "위험하지만 손을 유지해요" : "위험이 있는 패예요";
      if (!keep) return r.risk <= safest + 0.005 ? "위험이 가장 낮은 패예요" : "손을 물리고 위험을 낮춰요";
    }
    if (r.x === 0) return this.tenpaiText(a, r);
    if (keep && r.u === best) return `유효패가 가장 많아요 (${r.u}장)`;
    if (keep) {
      const wide = all.find((c) => c.x === a.minX && c.u === best);
      if (wide.dora > r.dora) return "도라를 지켜요";
      return `손을 유지해요 · 유효패 ${r.u}장`;
    }
    const near = all.filter((c) => c.x === a.minX);
    return near.length && near.every((c) => c.dora > r.dora) ? "도라를 지켜요" : `유효패는 ${r.u}장이에요`;
  }

  // 선택한 패(c)와 추천패(r)의 확인 가능한 차이 한 가지. 우열이 불확실하면 사실만 말한다.
  compareText(a, c, r, lizhiMode) {
    if (a.adv.kind === "lizhi" && !lizhiMode && c.x === 0) return "추천은 리치예요";
    const far = c.x > r.x, farText = r.x === 0 ? (a.wasTenpai ? "텐파이가 깨져요" : "텐파이가 안 돼요") : `${c.x}샹텐으로 멀어져요`;
    if (a.riichi.length) {
      if (r.genbutsu && !c.genbutsu) return a.riichi.length > 1 ? "모두의 현물은 아니에요" : "리치 상대의 현물이 아니에요";
      if (c.genbutsu && !r.genbutsu) return far ? `현물이지만 ${farText}` : "리치 상대의 현물이에요";
    }
    if (a.riichi.length + a.open.length && c.risk !== null && r.risk !== null) {
      if (c.risk - r.risk >= COACH.riskGap) return "추천패보다 위험해요";
      if (r.risk - c.risk >= COACH.riskGap) return far ? `덜 위험하지만 ${farText}` : "추천패보다 덜 위험해요";
    }
    if (far) return farText;
    if (c.x < r.x) return c.x === 0 ? "텐파이가 돼요" : `${c.x}샹텐으로 더 가까워요`;
    if (c.dora > r.dora) return "도라를 버리게 돼요";
    const what = c.x === 0 ? "대기패" : "유효패", d = c.u - r.u;
    if (d < 0) return `${what}가 ${-d}장 적어요`;
    if (d > 0) return `${what}는 ${d}장 더 많아요`;
    if (r.dora > c.dora) return "도라를 지켜요";
    return `추천패와 샹텐·${what}가 같아요`;
  }

  // 울기·론 선택
  callText(player, adv, o) {
    const U = this.M.Util, x0 = U.xiangting(player.shoupai);
    const head = x0 <= 0 ? "텐파이" : `${x0}샹텐`;
    if (!adv) return { head, text: "" };
    if (adv.kind === "hule") return { head, text: "화료할 수 있어요" };
    if (adv.kind === "daiminkan" || adv.kind === "gang") return { head, text: "깡을 추천해요" };
    const after = (m) => { const c = player.shoupai.clone().fulou(m); return Math.min(...c.get_dapai().map((p) => U.xiangting(c.clone().dapai(p.slice(0, 2))))); };
    const name = (x) => (x <= 0 ? "텐파이가" : `${x}샹텐이`);
    if (adv.m) { const x = after(adv.m); return { head, text: x < x0 ? `울면 ${name(x)} 돼요` : `울어도 샹텐은 그대로예요` }; }
    if (o.hule) return { head, text: "론하지 않는 추천이에요" };
    const list = [...(o.peng || []), ...(o.chi || [])];
    const best = list.length ? Math.min(...list.map(after)) : x0;
    return { head, text: best >= x0 ? "울어도 샹텐이 줄지 않아요" : "울지 않는 추천이에요" };
  }
}
