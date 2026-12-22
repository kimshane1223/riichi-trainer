// 해설 단위 검사: 상태 경계, 충돌 시 숨김, 비교 문장. 사용: deno run --allow-read --deny-net tools/unit_coach.mjs
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { Coach, nextState, waitName, STATE } = await import(P + "public/js/coach.js");
let ok = 0, bad = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : bad++; if (!s) console.log("FAIL", n, JSON.stringify(a), "≠", JSON.stringify(b)); };
const rule = Majiang.rule({ "場数": 1 });
// 가짜 대국 상황. seat 0이 나. o: hand, dora, riichi[좌석], safe{좌석:[패]}, melds{좌석:[후로]}, scores, jushu, me
function mk(o) {
  const sh = [0, 1, 2, 3].map((l) => ({ _fulou: (o.melds || {})[l] || [], lizhi: (o.riichi || []).includes(l) }));
  const he = [0, 1, 2, 3].map((l) => { const h = new Majiang.He(); for (const p of (o.river || {})[l] || []) h.dapai(p); return h; });
  const me = o.me || 0, sp = Majiang.Shoupai.fromString(o.hand); sh[me] = sp;
  const player = { _menfeng: me, shoupai: sp, _neng_rong: true, _model: { he, shoupai: sh, shan: { baopai: [o.dora || "z1"] }, defen: o.scores || [25000, 25000, 25000, 25000], player_id: [0, 1, 2, 3], zhuangfeng: 0, jushu: o.jushu || 0 } };
  const c = new Coach(Majiang); (o.riichi || []).forEach((l) => { c.riichi[l] = true; }); for (const [l, ps] of Object.entries(o.safe || {})) ps.forEach((p) => c.safe[l].add(p));
  const danger = Array.from({ length: 37 }, () => [0, 0, 0]);
  const ix = (p) => p[1] === "0" ? 34 + "mps".indexOf(p[0]) : p[0] === "z" ? 26 + +p[1] : "mps".indexOf(p[0]) * 9 + +p[1] - 1;
  for (const [p, v] of Object.entries(o.risk || {})) danger[ix(p)] = [v, 0, 0];
  if (o.state) c.state = o.state;
  const a = c.onAdvice(player, sp.get_dapai(), { kind: o.lizhi ? "lizhi" : "dapai", p: o.rec }, { win: o.win, danger }, rule);
  return { c, a, card: (sel, lz) => c.card(a, sel, lz) };
}
// 1. 경계와 완충
eq("첫 판정", [0.2, 0.19, 0.03, 0.029].map((w) => nextState(null, w)), ["attack", "careful", "careful", "defend"]);
eq("공격 유지·이탈", [0.15, 0.149, 0.019].map((w) => nextState("attack", w)), ["attack", "careful", "defend"]);
eq("수비 유지·이탈", [0.049, 0.05, 0.25].map((w) => nextState("defend", w)), ["defend", "careful", "attack"]);
eq("조심 유지", [0.249, 0.25, 0.02, 0.019].map((w) => nextState("careful", w)), ["careful", "attack", "careful", "defend"]);
eq("대기 이름", waitName(["p3", "p6", "z5"]), "3·6통 백");
// 2. 상황별
const H2 = "m13579p2468s13z14z3"; // 멀리 있는 손
let t = mk({ hand: "m1299p2468s1378z4z3", riichi: [1], safe: { 1: ["z4"] }, risk: { p4: .09, p6: .08, m9: .01, z3: .01 }, rec: "z4", win: .01 });
eq("수비 우선+현물", [t.card().label, t.card().risk, t.card().text], ["수비 우선", "안전", "리치 상대의 현물이에요"]);
eq("비현물 비교", t.card("p4").text, "리치 상대의 현물이 아니에요"); eq("비현물 위험", t.card("p4").risk, "위험");
t = mk({ hand: "m1299p2468s1378z4z3", rec: "z4", win: .01 }); eq("위협 없으면 수비 표시 안 함", t.card().label, "");
t = mk({ hand: "m1299p2468s1378z4z3", riichi: [1, 2], safe: { 1: ["z4"], 2: [] }, risk: { p4: .09 }, rec: "z4", win: .01 }); eq("한 명 현물은 두 명 현물이 아님", [t.a.rec.genbutsu, /현물/.test(t.card().text)], [false, false]);
t = mk({ hand: "m1299p2468s1378z4z3", riichi: [1, 2], safe: { 1: ["z4"], 2: ["z4"] }, risk: { p4: .09 }, rec: "z4", win: .01 }); eq("두 명 모두 현물", t.card().text, "리치한 모두의 현물이에요");
const oras = { hand: "m1299p2468s1378z4z3", riichi: [1], safe: { 1: ["z4"] }, risk: { p4: .09 }, rec: "z4", win: .01, jushu: 3 };
eq("오라스 4위는 수비 단정 금지", mk({ ...oras, scores: [10000, 30000, 30000, 30000] }).card().label, "상대 리치");
eq("오라스 1위는 수비 유지", mk({ ...oras, me: 1, riichi: [2], safe: { 2: ["z4"] }, scores: [20000, 40000, 20000, 20000] }).card().label, "수비 우선");
eq("오라스 친 연장", mk({ ...oras, scores: [40000, 20000, 20000, 20000] }).card().label, "상대 리치");
eq("도라 3장은 수비 단정 금지", mk({ ...oras, jushu: 0, dora: "m8" , hand: "m1999p2468s1378z4z3" }).card().label, "상대 리치");
eq("안전패 없음", mk({ hand: "m1299p2468s1378z4z3", riichi: [1], risk: Object.fromEntries("m1 m2 m9 p2 p4 p6 p8 s1 s3 s7 s8 z4 z3".split(" ").map((p) => [p, p === "z3" ? .06 : .1])), rec: "z3", win: .01 }).card().text, "그나마 덜 위험한 패예요");
// 텐파이: 456m 456p 33s 78s 234s + 북
const T = "m456p456s2347833z4".replace("s2347833", "s2333478");
t = mk({ hand: T, riichi: [1], risk: { z4: .06, s7: .1 }, rec: "z4", win: .4 });
eq("밀기", [t.card().label, t.card().head, t.card().risk, t.card().text], ["공격 지속", "텐파이", "위험", "위험하지만 텐파이를 지켜요"]);
t = mk({ hand: T, rec: "z4", win: .4 }); eq("텐파이 대기", t.card().text, "6·9삭 8장 대기 · 핑후"); eq("깨짐", t.card("s7").text, "텐파이가 깨져요");
t = mk({ hand: "m456p456s233347z4s8", rec: "z4", win: .4 }); eq("새로 텐파이", t.card("s7").text, "텐파이가 안 돼요");
t = mk({ hand: T, rec: "z4", win: .4, river: { 0: ["s9"] } }); eq("후리텐", t.card().text, "6·9삭 7장 · 후리텐(론 불가)");
t = mk({ hand: "m456p456s78z44z1,s234-", rec: "z1", win: .3 }); eq("후로 역 없음", t.card().text, "6·9삭 대기 · 론할 역이 없어요");
t = mk({ hand: T, rec: "z4", win: .4, lizhi: true }); eq("리치 추천", [t.card().text, t.card("z4").text, t.card("z4", true).text], ["6·9삭 8장 대기", "추천은 리치예요", "6·9삭 8장 대기"]);
// 도라·유효패·동일 비교
t = mk({ hand: "m234p2340s67889z1z2", dora: "z3", rec: "z1", win: .3 }); eq("같은 가치", t.card("z2").text, "추천패와 샹텐·유효패가 같아요");
t = mk({ hand: "m234p23405s6788z1z2", dora: "z1", rec: "z1", win: .3 }); eq("도라 버림", t.card("z2").text, "도라를 버리게 돼요");
eq("예측이 없으면 상태 없음", mk({ hand: T, riichi: [1], rec: "z4", win: undefined }).a.state, null);
console.log("통과", ok, "실패", bad); if (bad) Deno.exit(1);
