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
  const c = new Coach(Majiang); (o.riichi || []).forEach((l) => { c.riichi[l] = true; }); for (const [l, ps] of Object.entries(o.safe || {})) ps.forEach((p, i) => c.safe[l].set(p, { l: +l, i }));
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
const D = "m1299p2468s1378z4z3", L = (c) => [c.l2, c.l3];
let t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { p4: .09, p6: .04, m9: .01, z3: .01 }, rec: "z4", win: .01 });
eq("수비 첫 전환", [t.card().title, t.card().info, t.card().risk, ...L(t.card())], ["북 추천", "수비 우선", "현물", "텐파이까지 세 단계 남았어요", "왼쪽 상대의 현물로 방총을 피해요"]);
eq("현물 강조 위치", t.card().river, [{ l: 3, i: 0 }]);
eq("빨강: 높은 위험", [t.card("p4").tone, ...L(t.card("p4"))], ["bad", "추천패보다 방총 위험이 높아요", "왼쪽 상대의 현물이 아니에요"]);
eq("노랑·흰색은 위험이 낮아도 현물 손실을 말함", [["warn", "even"].includes(t.card("p6").tone), /현물이 아니에요|멀어져요|깨져요/.test(t.card("p6").l2)], [true, true]);
eq("선택 취소 시 원래 해설", t.card(null) === t.card(), true);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { p4: .09 }, rec: "z4", win: .01, state: "defend" });
eq("상태 전환 뒤 현물 설명", t.a.changed ? "첫 표시" : L(t.card()), "첫 표시");
{ const c = new Coach(Majiang); c.observe({ dapai: { l: 1, p: "p2" } }); c.observe({ dapai: { l: 1, p: "m9*" } }); c.observe({ dapai: { l: 2, p: "s5" } }); c.observe({ dapai: { l: 1, p: "z1_" } });
  eq("현물 추적: 버림패와 통과패의 위치", ["p2", "m9", "s5", "z1", "s6"].map((p) => c.safe[1].get(p) || null), [{ l: 1, i: 0 }, { l: 1, i: 1 }, { l: 2, i: 0 }, { l: 1, i: 2 }, null]); eq("리치 안 한 상대는 자기 버림패만", [...c.safe[2].keys()], ["s5"]); }
t = mk({ hand: D, rec: "z4", win: .01 }); eq("위협 없으면 상태 없음", [t.card().info, t.card().risk], ["", ""]);
t = mk({ hand: D, rec: "z4", win: .5 }); eq("위협 없으면 공격 지속도 표시 안 함", t.card().info, "");
t = mk({ hand: D, riichi: [1, 2], safe: { 1: ["z4"], 2: [] }, risk: { p4: .09 }, rec: "z4", win: .01 }); eq("한 명 현물은 그 상대에게만", [t.a.rec.genbutsu, t.card().risk === "현물", ...L(t.card())], [false, false, "오른쪽 상대의 현물이에요", "맞은편 상대에게는 현물이 아니에요"]);
t = mk({ hand: D, riichi: [1, 2], safe: { 1: ["z4"], 2: ["z4"] }, risk: { p4: .09 }, rec: "z4", win: .01 }); eq("두 명 모두 현물", L(t.card()), ["오른쪽·맞은편 모두의 현물이에요", "현물 · 그 상대들은 론할 수 없어요"]);
const oras = { hand: D, riichi: [1], safe: { 1: ["z4"] }, risk: { p4: .09 }, rec: "z4", win: .01, jushu: 3 };
eq("오라스 4위는 수비 단정 금지", mk({ ...oras, scores: [10000, 30000, 30000, 30000] }).card().info, "오른쪽 리치");
eq("오라스 1위는 수비 유지", mk({ ...oras, me: 1, riichi: [2], safe: { 2: ["z4"] }, scores: [20000, 40000, 20000, 20000] }).card().info, "수비 우선");
eq("오라스 친 연장", mk({ ...oras, scores: [40000, 20000, 20000, 20000] }).card().info, "오른쪽 리치");
const D3 = { ...oras, jushu: 0, dora: "m8", hand: "m1999p2468s1378z4z3" };
eq("도라 3장: 추천이 현물이면 수비 표시", mk(D3).card().info, "수비 우선");
eq("도라 3장: 추천이 현물이 아니면 숨김", mk({ ...D3, safe: {}, risk: { p4: .09, z4: .01 } }).card().info, "오른쪽 리치");
eq("안전패 없음", L(mk({ hand: D, riichi: [1], risk: Object.fromEntries("m1 m2 m9 p2 p4 p6 p8 s1 s3 s7 s8 z4 z3".split(" ").map((p) => [p, p === "z3" ? .06 : .1])), rec: "z3", win: .01 }).card()), ["Miai 예측 위험이 가장 낮은 패예요", "현물이 없으면 덜 위험한 패를 찾아요"]);
const T = "m456p456s2333478z4";
t = mk({ hand: T, riichi: [1], risk: { z4: .06, s7: .1 }, rec: "z4", win: .4 });
eq("밀기", [t.card().info, t.card().head, t.card().risk, t.card().l2], ["공격 지속", "텐파이", "위험", "위험하지만 텐파이를 지켜요"]);
t = mk({ hand: T, rec: "z4", win: .4 }); eq("텐파이 대기", L(t.card()), ["6·9삭 8장 대기", "핑후 · 역이 있어 론할 수 있어요"]);
eq("양면 깨짐", [t.card("s7").tone, ...L(t.card("s7")), t.card("s7").link], ["warn", "7·8삭 양면이 깨져요", "텐파이가 깨져요", ["s8"]]);
eq("묶음 깨짐", [...L(t.card("m5")), t.card("m5").link], ["4·5·6만 묶음이 깨져요", "텐파이가 깨져요", ["m4", "m6"]]);
t = mk({ hand: T, rec: "z4", win: .4, river: { 0: ["s9"] } }); eq("후리텐", L(t.card()), ["6·9삭 7장 대기", "후리텐 · 내가 버린 대기패라 론은 못 해요"]);
t = mk({ hand: "m456p456s78z44z1,s234-", rec: "z1", win: .3 }); eq("후로 역 없음", L(t.card()), ["6·9삭 8장 대기", "론할 역이 없어요"]);
t = mk({ hand: T, rec: "z4", win: .4, lizhi: true }); eq("리치 추천", [t.card().title, t.card().l3, t.card("z4").l2, t.card("z4", true).title], ["북 리치 추천", "리치하면 역이 하나 생겨요", "추천은 리치예요", "✓ 북 리치 추천"]);
// 모양·타점
t = mk({ hand: "m456p456s34778z44m9", rec: "m9", win: .3 }); let ks = t.c.lessons(t.a, t.a.rec, true, Object.values(t.a.cand).filter((c) => c.x === t.a.minX));
eq("양면 유지 그림", ks.find((k) => k.key === "ryanmen")?.pics, [["s3", "s4"], ["s2", "s5"]]); eq("한 대국에서 원리가 반복되면 다른 이점", (() => { const f = t.a.lesson.key; t.c.told[f] = 5; return t.c.reason(t.a, t.a.rec).key !== f; })(), true);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z3", rec: "z1", win: .3 }); eq("같은 가치는 흰색", [t.card("z2").tone, t.card("z2").l2], ["even", "추천패와 샹텐·유효패가 같아요"]);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z1", rec: "z1", win: .3 }); eq("도라 버림은 노랑", [t.card("z2").tone, ...L(t.card("z2"))], ["warn", "도라를 버리게 돼요", "유효패도 1장 적어요"]);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z1", rec: "z2", win: .3 }); eq("추천과 달라도 장점만 있으면 경고 안 함", [t.card("z1").tone, t.card("z1").l2], ["even", "도라를 지켜요"]);
eq("예측이 없으면 상태 없음", mk({ hand: T, riichi: [1], rec: "z4", win: undefined }).a.state, null);
{ const sp = Majiang.Shoupai.fromString("m456p456s2333478"), c = new Coach(Majiang), k = c.callText({ shoupai: sp }, { kind: "none" }, { peng: ["s333-"], chi: [] }); eq("울기 스킵", [k.title, k.l3], ["스킵 추천", "울면 리치는 할 수 없어요"]); }
console.log("통과", ok, "실패", bad); if (bad) Deno.exit(1);
