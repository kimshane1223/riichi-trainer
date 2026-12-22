// kobalab 메시지 ↔ mjai 이벤트 변환 (브라우저·Deno 공용, Majiang은 인자로 받음)
const HON = ["E", "S", "W", "N", "P", "F", "C"];
export const k2m = (p) => p[0] === "z" ? HON[+p[1] - 1] : (p[1] === "0" ? "5" + p[0] + "r" : p[1] + p[0]);
export const m2k = (t) => { const h = HON.indexOf(t); if (h >= 0) return "z" + (h + 1); return t[1] + (t.endsWith("r") ? "0" : t[0]); };
const norm = (t) => t.replace(/r$/, "");

function handFromString(Majiang, str) {
  const sp = Majiang.Shoupai.fromString(str), out = [];
  for (const s of ["m", "p", "s", "z"]) {
    const b = sp._bingpai[s];
    for (let n = 1; n < b.length; n++) {
      let c = b[n]; if (!c) continue;
      if (s !== "z" && n === 5) { for (let i = 0; i < b[0]; i++) out.push(s + "0"); c -= b[0]; }
      for (let i = 0; i < c; i++) out.push(s + n);
    }
  }
  return out.map(k2m);
}

// 후로 문자열 해석 (m1-23, m555=, m5555+, m555=5, m5555)
export function parseMeld(m) {
  const s = m[0], dm = m.match(/[+=-]/), d = dm ? dm[0] : null;
  const digits = m.match(/\d/g);
  if (!d) return { kind: "ankan", tiles: digits.map((n) => s + n) };
  const calledIdx = m.indexOf(d) - 1; // 방향 기호 바로 앞 숫자
  const before = m.slice(1, m.indexOf(d)).match(/\d/g); // 기호 앞의 숫자들
  const after = (m.slice(m.indexOf(d) + 1).match(/\d/g) || []);
  if (after.length && before.length === 3 && new Set(before.concat(after).map((x) => x === "0" ? "5" : x)).size === 1 && /[+=-]\d$/.test(m))
    return { kind: "kakan", ponTiles: before.map((n) => s + n), added: s + after[0], dir: d };
  const called = s + m[calledIdx];
  const all = digits.map((n) => s + n);
  const consumed = all.slice(); consumed.splice(before.length - 1, 1);
  const same = new Set(digits.map((x) => x === "0" ? "5" : x)).size === 1;
  return { kind: digits.length === 4 ? "daiminkan" : same ? "pon" : "chi", called, consumed, dir: d };
}
const DIR_OFF = { "+": 1, "=": 2, "-": 3 };

// 한 플레이어가 받은 kobalab 메시지를 그 플레이어 시점 mjai 이벤트로 바꾼다.
export class Converter {
  constructor(Majiang, id) { this.M = Majiang; this.id = id; this.reset(); }
  reset() { this.qijia = 0; this.jushu = 0; this.inKyoku = false; this.pendingReach = null; this.seat = null; }
  ms(l) { return (l + this.jushu) % 4; } // kobalab 국 좌석 → mjai 좌석
  acceptReach(out) { if (this.pendingReach !== null) { out.push({ type: "reach_accepted", actor: this.pendingReach }); this.pendingReach = null; } }
  convert(msg) {
    const out = [];
    if (msg.kaiju) {
      this.reset(); this.qijia = msg.kaiju.qijia; this.seat = (this.id - this.qijia + 4) % 4;
      out.push({ type: "start_game", names: ["p0", "p1", "p2", "p3"] });
    } else if (msg.qipai) {
      const q = msg.qipai;
      if (this.inKyoku) out.push({ type: "end_kyoku" });
      this.jushu = q.jushu; this.inKyoku = true; this.pendingReach = null;
      const scores = [0, 0, 0, 0], tehais = [null, null, null, null];
      for (let l = 0; l < 4; l++) {
        scores[this.ms(l)] = q.defen[l];
        tehais[this.ms(l)] = q.shoupai[l] ? handFromString(this.M, q.shoupai[l]) : Array(13).fill("?");
      }
      out.push({ type: "start_kyoku", bakaze: "ESWN"[q.zhuangfeng], kyoku: q.jushu + 1, honba: q.changbang, kyotaku: q.lizhibang, oya: this.ms(0), dora_marker: k2m(q.baopai), scores, tehais });
    } else if (msg.zimo || msg.gangzimo) {
      const z = msg.zimo || msg.gangzimo;
      this.acceptReach(out);
      out.push({ type: "tsumo", actor: this.ms(z.l), pai: z.p ? k2m(z.p) : "?" });
    } else if (msg.dapai) {
      const d = msg.dapai, actor = this.ms(d.l), p = d.p.slice(0, 2);
      if (d.p.includes("*")) { out.push({ type: "reach", actor }); }
      out.push({ type: "dahai", actor, pai: k2m(p), tsumogiri: d.p.includes("_") });
      if (d.p.includes("*")) this.pendingReach = actor;
    } else if (msg.fulou) {
      this.acceptReach(out);
      const f = msg.fulou, actor = this.ms(f.l), pm = parseMeld(f.m);
      out.push({ type: pm.kind, actor, target: this.ms((f.l + DIR_OFF[pm.dir]) % 4), pai: k2m(pm.called), consumed: pm.consumed.map(k2m) });
    } else if (msg.gang) {
      this.acceptReach(out);
      const g = msg.gang, actor = this.ms(g.l), pm = parseMeld(g.m);
      if (pm.kind === "ankan") out.push({ type: "ankan", actor, consumed: pm.tiles.map(k2m) });
      else out.push({ type: "kakan", actor, pai: k2m(pm.added), consumed: pm.ponTiles.map(k2m) });
    } else if (msg.kaigang) {
      out.push({ type: "dora", dora_marker: k2m(msg.kaigang.baopai) });
    } else if (msg.hule) {
      const h = msg.hule; this.pendingReach = null;
      out.push({ type: "hora", actor: this.ms(h.l), target: this.ms(h.baojia ?? h.l) });
    } else if (msg.pingju) {
      this.acceptReach(out);
      out.push({ type: "ryukyoku" });
    } else if (msg.jieju) {
      if (this.inKyoku) out.push({ type: "end_kyoku" });
      this.inKyoku = false; out.push({ type: "end_game" });
    }
    return out;
  }
}

// Miai 응답을 kobalab 응답으로 바꾸고, 판단 시점에 계산해 둔 합법 행동(ctx.o)과 대조한다. 실패하면 { error }.
export function toKobalab(player, res, ctx) {
  const r = res.reply; if (!r) return { error: "응답 없음" };
  const o = ctx.o || {};
  const tilesOf = (m) => { const s = m[0]; return m.match(/\d/g).map((n) => k2m(s + n)); };
  const sameMulti = (a, b) => a.length === b.length && a.slice().sort().join() === b.slice().sort().join();
  const pickDapai = (list, p, tg) => { const want = tg ? p + "_" : p; return list.includes(want) ? want : list.includes(p) ? p : list.includes(p + "_") ? p + "_" : null; };
  switch (r.type) {
    case "dahai": {
      const d = pickDapai(o.dapai || [], m2k(r.pai), r.tsumogiri);
      return d ? { reply: { dapai: d } } : { error: "합법이 아닌 타패 " + r.pai };
    }
    case "reach_dahai": {
      const d = pickDapai(o.lizhi || [], m2k(r.pai), r.tsumogiri);
      return d ? { reply: { dapai: d + "*" } } : { error: "합법이 아닌 리치 " + r.pai };
    }
    case "reach": {
      const t = (res.top_k || []).find((c) => c.mjai && c.mjai.type === "reach_dahai");
      if (!t) return { error: "리치 타패 정보 없음" };
      const d = pickDapai(o.lizhi || [], m2k(t.mjai.pai), t.mjai.tsumogiri);
      return d ? { reply: { dapai: d + "*" } } : { error: "합법이 아닌 리치 " + t.mjai.pai };
    }
    case "hora": return o.hule ? { reply: { hule: "-" } } : { error: ctx.kind === "zimo" ? "화료 불가" : "론 불가" };
    case "ryukyoku": return o.pingju ? { reply: { daopai: "-" } } : { error: "구종구패 불가" };
    case "ankan": case "kakan": {
      const want = r.type === "ankan" ? r.consumed.map(norm) : [norm(r.pai)];
      const m = (o.gang || []).find((c) => (r.type === "ankan" ? /^[mpsz]\d{4}$/.test(c) : /[+=-]\d$/.test(c)) && want.every((t) => tilesOf(c).map(norm).includes(t)));
      return m ? { reply: { gang: m } } : { error: "합법이 아닌 " + r.type };
    }
    case "chi": case "pon": case "daiminkan": {
      const cands = (r.type === "chi" ? o.chi : r.type === "pon" ? o.peng : o.gang) || [];
      let m = cands.find((c) => sameMulti(parseMeld(c).consumed.map(k2m), r.consumed));
      if (!m) m = cands.find((c) => sameMulti(parseMeld(c).consumed.map(k2m).map(norm), r.consumed.map(norm)));
      return m ? { reply: { fulou: m } } : { error: "합법이 아닌 " + r.type };
    }
    case "none": return { reply: null };
    default: return { error: "모르는 응답 " + r.type };
  }
}

// 1순위가 합법이 아니면 Miai 후보 순서대로 첫 합법 행동을 고른다. rank: 0이면 1순위.
export function chooseLegal(player, res, ctx) {
  const first = toKobalab(player, res, ctx);
  if (!first.error) return { ...first, rank: 0 };
  const cands = res.top_k || [];
  for (let i = 1; i < cands.length; i++) {
    const c = cands[i]; if (!c.mjai) continue;
    const out = toKobalab(player, { reply: c.mjai, top_k: cands }, ctx);
    if (!out.error) return { ...out, rank: i, firstError: first.error, label: c.label };
  }
  return first;
}
