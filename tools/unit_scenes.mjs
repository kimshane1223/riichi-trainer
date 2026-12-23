// 8단계 검사: 장면 기록·재생, 비공개 정보 누출, 어려운 장면 기준, 다른 AI 의견, 기본 훈련 장면
// 사용: deno run --allow-read --deny-net tools/unit_scenes.mjs
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { Coach } = await import(P + "public/js/coach.js"), S = await import(P + "public/js/scenes.js"), { CASES, make } = await import(P + "tools/real_cases.mjs");
let ok = 0, bad = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : bad++; if (!s) console.log("FAIL", n, "\n  실제", JSON.stringify(a), "\n  기대", JSON.stringify(b)); };
const rule = Majiang.rule({ "場数": 1 });
class Pl extends Majiang.Player { action_kaiju() {} action_qipai() {} action_zimo() {} action_dapai() {} action_fulou() {} action_gang() {} action_hule() {} action_pingju() {} action_jieju() {} }
const play = (msgs, tape) => { const pl = new Pl(), co = new Coach(Majiang); for (const m of msgs) { if (tape) tape.add(m); pl.action(m, () => {}); co.observe(m); } return { pl, co }; };
const zimoP = (pl) => ({ kind: "zimo", dapai: pl.get_dapai(pl.shoupai), lizhi: pl.allow_lizhi(pl.shoupai) || [], gang: [] });

// 1. 기록한 장면을 되살리면 국면이 똑같다. 그 뒤 진행과 상대 패는 들어 있지 않다
for (const c of CASES) {
  const tape = new S.Tape(), { pl, co } = play(make(c, rule), tape), adv = { kind: "dapai", p: c.rec, tsumogiri: false }, res = { top_k: [], win: 0.3 }, PD = zimoP(pl), a = co.onAdvice(pl, PD.dapai, adv, res, rule, PD.lizhi), h = S.classify(co, pl, PD, a);
  eq(c.name + " 장점이 엇갈리는 장면만 고름", h.kinds, c.me === 2 ? ["discard"] : ["discard"]);
  const sc = S.makeScene({ tape, player: pl, P: PD, a, adv, res, coach: co, prev: null, hard: h, games: 1, opp: "x", model: "m", src: "saved" }), re = play(JSON.parse(JSON.stringify(sc)).msgs);
  const st = (p) => JSON.stringify([p.shoupai.toString(), p._model.he.map((v) => v._pai), p._model.shoupai.map((v) => v._fulou), p._model.shan.paishu, p._model.shan.baopai, p._model.defen, p._menfeng]);
  eq(c.name + " 재생", st(re.pl), st(pl)); eq(c.name + " 누출 없음", S.leakIn(sc.msgs), []); eq(c.name + " 요약의 상대 손패 없음", /"_/.test(JSON.stringify(sc.view)), false);
  eq(c.name + " 요약의 미확인 장수", [sc.view.unseen.s8, sc.view.unseen.z1], c.me === 2 ? [1, 3] : [4, 2]);
  eq(c.name + " 후보 수치", sc.view.candidates.find((v) => v.discard === c.rec).ukeire, c.me === 2 ? 12 : 35);
  const k = S.kobalabPick(MajiangAI, sc.msgs); eq(c.name + " kobalab도 합법 행동", k.kind === "dapai" && PD.dapai.some((d) => d.slice(0, 2) === k.p), true);
}
// 2. 누출 검사기가 실제로 잡아내는지
{ const m = make(CASES[0], rule); m[1].qipai.shoupai[0] = "m123456789p1234"; eq("배패 누출 검출", S.leakIn(m).length, 1); const n = make(CASES[0], rule); n.find((v) => v.zimo && v.zimo.l !== 2).zimo.p = "m1"; eq("쯔모 누출 검출", S.leakIn(n).length, 1); }
// 3. 기준: 같은 조건이라도 엇갈리지 않으면 고르지 않는다
const base = (o) => ({ kaiju: { id: 0, rule, title: "", player: ["", "", "", ""], qijia: (4 - (o.me || 0) - (o.jushu || 0) + 8) % 4 } });
const deal = (hand, z, o = {}) => { const l = o.me || 0, q = { zhuangfeng: 0, jushu: o.jushu || 0, changbang: 0, lizhibang: 0, defen: o.defen || [25000, 25000, 25000, 25000], baopai: o.dora || "z4", shoupai: ["", "", "", ""].map((_, i) => (i === l ? hand : "")) }; return play([base(o), { qipai: q }, ...(o.pre || []), { zimo: { l, p: z } }]); };
const cls = (g, p, o = {}) => { const PD = zimoP(g.pl), a = g.co.onAdvice(g.pl, PD.dapai, { kind: o.lz ? "lizhi" : "dapai", p }, { top_k: [], danger: o.danger, win: 0.1 }, rule, PD.lizhi); return S.classify(g.co, g.pl, PD, a); };
eq("우열 근거가 없는 객풍 둘", cls(deal("m234p23405s6788z3", "z4", { dora: "s1" }), "z3").kinds, []);
eq("핑후 텐파이는 리치 판단", cls(deal("m234p234s23678z33", "z4", { dora: "s1", me: 1 }), "z4", { lz: 1 }).kinds, ["riichi"]);
eq("역 없는 넓은 텐파이는 고르지 않음", cls(deal("m123p789s78999z66", "z4", { dora: "p1" }), "z4", { lz: 1 }).kinds, []);
{ const pre = [{ zimo: { l: 0, p: "" } }, { dapai: { l: 0, p: "z1*" } }], hi = Array.from({ length: 37 }, () => [0.0, 0.0, 0.12]), lo = Array.from({ length: 37 }, () => [0, 0, 0.001]);
  eq("위험이 없으면 밀기 문제가 아님", cls(deal("m234p23405s6788z1", "p9", { dora: "s1", me: 1, pre }), "p9", { danger: lo }).kinds, []);
  const mix = hi.map((v, i) => (i === 27 ? [0, 0, 0] : v)); const k = cls(deal("m234p23405s6788z1", "p9", { dora: "s1", me: 1, pre }), "z1", { danger: mix }).kinds; eq("손을 지키는 패만 위험하면 밀기 문제", k.includes("push"), !k.includes("discard") && k.length > 0); }
// 4. 응답 해석
eq("응답", [S.readReply({ dapai: "m1_*" }), S.readReply({ fulou: "m1-23" }).kind, S.readReply({ fulou: "m055=" }).kind, S.readReply({ fulou: "m5555=" }).kind, S.readReply(undefined).kind, S.readReply({ hule: "-" }).kind], [{ kind: "lizhi", p: "m1" }, "chi", "pon", "daiminkan", "none", "hule"]);
eq("적5와 5는 같은 선택", S.sameAct({ kind: "dapai", p: "m0" }, { kind: "dapai", p: "m5" }), true); eq("리치와 다마는 다른 선택", S.sameAct({ kind: "dapai", p: "m1" }, { kind: "lizhi", p: "m1" }), false);
// 5. 기본 훈련 장면: 전부 재생되고, 누출이 없고, 다시 분류해도 같은 유형이 나온다
const packs = JSON.parse(await Deno.readTextFile(P + "public/scenes/starter.json")), cnt = {};
for (const sc of packs) {
  for (const k of sc.kinds) cnt[k] = (cnt[k] || 0) + 1; const l = S.leakIn(sc.msgs); if (l.length) { eq(sc.id + " 누출", l, []); continue; }
  const g = play(sc.msgs), last = sc.msgs.at(-1), call = !!last.dapai; let PD;
  if (call) { class Q extends Majiang.Player { action_kaiju() {} action_qipai() {} action_zimo() {} action_fulou() {} action_gang() {} action_dapai(d) { if (d.l === this._menfeng) return; const q = d.p.slice(0, 2) + ["", "+", "=", "-"][(4 + this._model.lunban - this._menfeng) % 4]; this.PD = { kind: "call", peng: this.get_peng_mianzi(this.shoupai, q), chi: this.get_chi_mianzi(this.shoupai, q), gang: [] }; } } const q = new Q(); for (const m of sc.msgs) q.action(m, () => {}); PD = q.PD; const h = S.classify(g.co, q, PD, null); if (JSON.stringify([h.kinds, h.why]) !== JSON.stringify([sc.kinds, sc.why])) eq(sc.id, [h.kinds, h.why], [sc.kinds, sc.why]); else ok++; continue; }
  PD = zimoP(g.pl); g.co.state = sc.prev; const a = g.co.onAdvice(g.pl, PD.dapai, sc.adv, sc.res, rule, PD.lizhi), h = S.classify(g.co, g.pl, PD, a); if (JSON.stringify([h.kinds, h.why]) !== JSON.stringify([sc.kinds, sc.why])) eq(sc.id, [h.kinds, h.why], [sc.kinds, sc.why]); else ok++;
}
console.log("기본 장면", packs.length, JSON.stringify(cnt)); console.log(`통과 ${ok} 실패 ${bad}`); if (bad) Deno.exit(1);
