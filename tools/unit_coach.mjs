// 해설 단위 검사: 상태 경계, 충돌 시 숨김, 비교 문장. 사용: deno run --allow-read --deny-net tools/unit_coach.mjs
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { Coach, nextState, waitName, STATE, bigDrop } = await import(P + "public/js/coach.js");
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
  for (const [p, v] of Object.entries(o.risk || {})) danger[ix(p)] = Array.isArray(v) ? v : [v, 0, 0];
  if (o.declAt) for (const [l, i] of Object.entries(o.declAt)) c.decl[l] = i;
  if (o.state) c.state = o.state;
  const a = c.onAdvice(player, sp.get_dapai(), { kind: o.lizhi ? "lizhi" : "dapai", p: o.rec }, { win: o.win, danger, top_k: o.top }, rule, o.can || []);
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
eq("수비 첫 전환", [t.card().title, t.card().info, t.card().risk, ...L(t.card())], ["북 추천", "수비 우선", "현물", "왼쪽 상대 현물 · 텐파이까지 세 단계", "완성이 멀수록 안전패의 가치가 커져요"]);
eq("현물 강조 위치", t.card().river, [{ l: 3, i: 0 }]);
eq("빨강: 높은 위험", [t.card("p4").tone, ...L(t.card("p4"))], ["bad", "추천패보다 방총 위험이 높아요", "양쪽 양면에 모두 걸릴 수 있어요"]);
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
t = mk({ hand: T, rec: "z4", win: .4 }); eq("텐파이 대기", L(t.card()), ["양면 6·9삭 8장 대기", "핑후로 론할 수 있어요"]);
eq("양면 깨짐", [t.card("s7").tone, ...L(t.card("s7")), t.card("s7").link], ["warn", "7·8삭 양면이 깨져요", "텐파이가 깨져요", ["s8"]]);
eq("묶음 깨짐", [...L(t.card("m5")), t.card("m5").link], ["4·5·6만 묶음이 깨져요", "텐파이가 깨져요", ["m4", "m6"]]);
t = mk({ hand: T, rec: "z4", win: .4, river: { 0: ["s9"] } }); eq("후리텐", L(t.card()), ["양면 6·9삭 7장 대기", "후리텐 · 버렸던 패라 론은 못 해요"]);
t = mk({ hand: "m456p456s78z44z1,s234-", rec: "z1", win: .3 }); eq("후로 역 없음", L(t.card()), ["양면 6·9삭 8장 대기", "론할 역이 없어요"]);
t = mk({ hand: T, rec: "z4", win: .4, lizhi: true }); eq("리치 추천", [t.card().title, t.card().l3, t.card("z4").l2, t.card("z4", true).title], ["북 리치 추천", "핑후에 리치를 더해요", "추천은 리치예요", "✓ 북 리치 추천"]);
// 모양·타점
t = mk({ hand: "m456p456s34778z44m9", rec: "m9", win: .3 }); let ks = t.c.lessons(t.a, t.a.rec, true, Object.values(t.a.cand).filter((c) => c.x === t.a.minX));
eq("양면 유지 그림", ks.find((k) => k.key === "ryanmen")?.pics, [["s3", "s4"], ["s2", "s5"]]); eq("한 대국에서 원리가 반복되면 다른 이점", (() => { const f = t.a.lesson.key; t.c.told[f] = 5; return t.c.reason(t.a, t.a.rec).key !== f; })(), true);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z3", rec: "z1", win: .3 }); eq("같은 가치는 흰색", [t.card("z2").tone, t.card("z2").l2], ["even", "추천패와 샹텐·유효패가 같아요"]);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z1", rec: "z1", win: .3 }); eq("도라 버림은 노랑", [t.card("z2").tone, ...L(t.card("z2"))], ["warn", "도라를 버리게 돼요", "도라는 화료하면 판수를 높여줘요"]);
t = mk({ hand: "m234p23405s6788z1z2", dora: "z1", rec: "z2", win: .3 }); eq("추천과 달라도 장점만 있으면 경고 안 함", [t.card("z1").tone, t.card("z1").l2], ["even", "도라를 지켜요"]);
eq("예측이 없으면 상태 없음", mk({ hand: T, riichi: [1], rec: "z4", win: undefined }).a.state, null);
{ const sp = Majiang.Shoupai.fromString("m456p456s2333478"), c = new Coach(Majiang), k = c.callText({ shoupai: sp }, { kind: "none" }, { peng: ["s333-"], chi: [] }); eq("울기 스킵", [k.title, k.l3], ["스킵 추천", "울면 리치는 할 수 없어요"]); }
// 3. 경고 기준: 유효패 3장·20%, 1/3 이상, 대기패 25%
eq("유효패 기준", [[20, 19], [20, 17], [20, 16], [10, 8], [10, 7], [4, 3], [3, 2], [6, 4], [15, 12], [16, 13]].map(([a, b]) => bigDrop(1, a, b)), [false, false, true, false, true, false, true, true, true, false]);
eq("대기패 기준", [[8, 7], [8, 6], [4, 3], [5, 4], [2, 2], [4, 8], [0, 0]].map(([a, b]) => bigDrop(0, a, b)), [false, true, true, false, false, false, false]);
// 4. 스지·벽. 왼쪽 상대(좌석 3) 리치. 손: m1299p2468s1378z4z3
const R3 = (safe, risk, more = {}) => mk({ hand: D, riichi: [3], safe: { 3: ["z4", ...safe] }, risk: { z4: 0, ...risk }, rec: "z4", win: .01, ...more });
t = R3(["s4"], { s7: .03, s1: .01, s3: .06 });
eq("한쪽 스지 1은 전체 스지", [t.a.cand.s1.reads[0].kind, t.card("s1").risk], ["suji", "스지"]);
eq("스지 7: 근거 강조와 주의", [t.card("s7").risk, t.card("s7").l2, t.card("s7").mark, t.card("s7").river], ["주의", "현물이 아니라 4삭의 스지예요", "suji", [{ l: 3, i: 1 }]]);
eq("스지여도 손의 손해는 다음 줄", (() => { const u = mk({ hand: "m234p567s2378z4456", riichi: [3], safe: { 3: ["z6", "s4"] }, risk: { s7: .01 }, rec: "z6", win: .1 }), k = u.card("s7"); return [k.tone, k.risk, k.l2, /멀어져요|깨져요|안 돼요/.test(k.l3), k.mark]; })(), ["warn", "스지", "현물이 아니라 4삭의 스지예요", true, "suji"]);
eq("3은 4의 스지가 아님", [t.a.cand.s3.reads[0].kind, t.a.cand.s3.reads[0].open], [null, [[4, 5]]]);
t = R3(["p1"], { p4: .03 }); eq("4는 1만으로 반쪽 스지", [t.a.cand.p4.reads[0].kind, t.card("p4").risk, t.card("p4").l2, t.c.guardLines(t.a, t.a.cand.p4).note], ["half", "주의", "1통 쪽만 스지라 부족해요", "5·6통 양면에는 걸릴 수 있어요"]);
t = R3(["p1", "p7"], { p4: .01 }); eq("4는 1·7이 모두 있어야 스지", [t.a.cand.p4.reads[0].kind, t.card("p4").risk, t.card("p4").l2], ["suji", "스지", "현물이 아니라 1·7통의 스지예요"]);
t = R3(["s4"], { s7: .03, s1: .01 }, { declAt: { 3: 1 } }); eq("선언패 스지는 스지 표지 없음", [t.a.cand.s1.reads[0].kind, t.card("s1").risk, t.card("s1").l3], ["decl", "", "선언패의 스지는 간짱 대기를 조심해요"]);
t = R3(["s4"], { s7: .09 }); eq("스지라도 위험하면 빨강", [t.card("s7").tone, t.card("s7").risk, t.card("s7").l3], ["bad", "위험", "양면은 아니어도 다른 대기는 가능해요"]);
t = R3(["z4"], { z3: .001 }); eq("자패에는 스지 없음", t.a.cand.z3.reads[0].kind, null);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { m9: .01, m2: .03 }, rec: "z4", win: .01, river: { 1: ["m8", "m8"], 2: ["m8", "m8"] } }); eq("벽: 8만 네 장", [t.a.cand.m9.reads[0].kind, t.card("m9").risk, t.card("m9").l2, t.a.cand.m2.reads[0].kind], ["wall", "벽", "현물은 아니지만 8만이 벽이에요", null]);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { m9: .01 }, rec: "z4", win: .01, river: { 1: ["m8", "m8"], 2: ["m8"] } }); eq("세 장은 벽이 아님", t.a.cand.m9.reads[0].kind, null);
// 5. 부분 안전
t = mk({ hand: D, riichi: [1, 3], safe: { 1: ["s7"], 3: ["s4"] }, risk: { s7: [.2, 0, .01] }, rec: "s7", win: .01 }); eq("한 명 현물·한 명 스지", [t.a.rec.risk, ...L(t.card()), t.card().risk], [.01, "오른쪽 상대의 현물이에요", "왼쪽 상대에게는 스지일 뿐이에요", "스지"]);
t = mk({ hand: D, riichi: [1, 3], safe: { 3: ["s4"], 1: ["z4"] }, risk: { s7: [.03, 0, .01], z4: 0 }, rec: "z4", win: .01 }); eq("한 명의 스지만으로 안전하다고 하지 않음", [t.card("s7").risk, /스지/.test(t.card("s7").risk), t.c.guardLines(t.a, t.a.cand.s7).l3], ["주의", false, "오른쪽 상대에게는 양면도 조심해요"]);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { z4: [0, .04, 0] }, rec: "z4", win: .01 }); eq("현물이어도 다른 상대 주의를 숨기지 않음", [t.card().risk, ...L(t.card())], ["주의", "왼쪽 상대의 현물이에요", "맞은편 상대에게는 주의가 필요해요"]);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { z4: [0, .09, 0] }, rec: "z3", win: .01 }); eq("현물이어도 다른 상대에게 위험하면 빨강", [t.card("z4").tone, t.card("z4").risk, t.card("z4").l3], ["bad", "위험", "왼쪽에겐 현물 · 맞은편은 주의해요"]);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4", "p4"] }, risk: { p4: [0, .03, 0] }, rec: "z4", win: .01 }); eq("현물을 골라도 주의할 상대를 알려 줌", [t.card("p4").risk, t.card("p4").l3], ["주의", "왼쪽에겐 현물 · 맞은편은 주의해요"]);
t = mk({ hand: D, riichi: [3], safe: { 3: ["z4", "p4"] }, risk: { p4: [.012, .013, 0] }, rec: "z4", win: .01 }); eq("두 상대를 합쳐 주의가 되면 둘 다 표시", [t.card("p4").risk, t.card("p4").l3], ["주의", "왼쪽에겐 현물 · 나머지는 주의해요"]);
eq("현물 상대의 예측값은 0", mk({ hand: D, riichi: [3], safe: { 3: ["z4"] }, risk: { z4: [0, 0, .3] }, rec: "z4", win: .01 }).a.rec.risk, 0);
// 6. 안전을 얻은 선택과 수비 중의 후퇴는 노랑이 아니다
t = mk({ hand: D, riichi: [3], safe: { 3: ["m9", "z4"] }, risk: { p4: .09 }, rec: "z4", win: .01 }); eq("수비 중 같은 현물", t.card("m9").tone, "even");
t = mk({ hand: "m456p456s34778z44m9", rec: "m9", win: .3 }); eq("고립 끝패·유효패 종류", [t.a.rec.kinds, t.c.lessons(t.a, t.a.rec, true, [t.a.rec]).map((k) => k.key).includes("lone")], [t.a.rec.live.length, true]);
t = mk({ hand: "m123p456s34z1122m89", rec: "m9", win: .3 }); eq("변짱 풀기", (({ l2, l3 }) => [l2, l3])(t.c.lessons(t.a, t.a.rec, true, [t.a.rec]).find((k) => k.key === "penchan") || {}), ["8·9만 변짱을 풀어요", "변짱은 7만 한 종류만 기다려요"]);
{ const c = new Coach(Majiang), o = (l, p) => c.observe({ dapai: { l, p } }); o(3, "m4"); o(3, "m4*"); eq("먼저 버린 패가 있으면 선언패 스지로 보지 않음", c.read({}, "m1", 3).kind, "suji"); const e = new Coach(Majiang); e.observe({ dapai: { l: 3, p: "m4*" } }); eq("선언패 스지", e.read({}, "m7", 3).kind, "decl"); e.observe({ dapai: { l: 1, p: "p6_" } }); eq("리치 뒤 통과된 패의 스지", [e.read({}, "p9", 3).kind, e.read({}, "p9", 2).kind], ["suji", null]); }
{ const t = mk({ hand: "m456p456s2333378z4", rec: undefined, win: .3 }); t.a.adv = { kind: "gang" }; t.a.memo = {}; eq("깡 추천일 때 다른 패를 추천이라고 하지 않음", [t.card("z4").title, t.card("z4").tone, t.card("z4").l2], ["북 선택", "even", "추천은 깡이에요"]); }
console.log("통과", ok, "실패", bad); if (bad) Deno.exit(1);
