// 7단계 검사: 실제 사례 두 건, 같은 샹텐·유효패 비교, 고립패 중복, 자패 가치, 울린 패 중복 계산, 대기·리치·다마텐·후리텐
// 사용: deno run --allow-read --deny-net tools/unit_compare.mjs
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { Coach, isLast } = await import(P + "public/js/coach.js"), { Compare } = await import(P + "public/js/compare.js"), { CASES, make } = await import(P + "tools/real_cases.mjs");
let ok = 0, bad = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : bad++; if (!s) console.log("FAIL", n, "\n  실제", JSON.stringify(a), "\n  기대", JSON.stringify(b)); };
const rule = Majiang.rule({ "場数": 1 }), U = Majiang.Util;
class Pl extends Majiang.Player { action_kaiju() {} action_qipai() {} action_zimo() {} action_dapai() {} action_fulou() {} action_gang() {} action_hule() {} action_pingju() {} action_jieju() {} }
const play = (msgs) => { const pl = new Pl(), co = new Coach(Majiang); for (const m of msgs) { pl.action(m, () => {}); co.observe(m); } return { pl, co }; };
const ask = ({ pl, co }, p, o = {}) => { const a = co.onAdvice(pl, pl.get_dapai(pl.shoupai), { kind: o.lizhi ? "lizhi" : "dapai", p }, { top_k: [] }, rule, pl.allow_lizhi(pl.shoupai) || []); return { a, card: (s, l) => co.card(a, s || null, l) }; };
const T34 = [..."mps"].flatMap((s) => [..."123456789"].map((n) => s + n)).concat([..."1234567"].map((n) => "z" + n));

// 1. 실제 사례: 국면 복원과 독립 재계산(모든 패를 하나씩 넣어 보는 방식)
for (const c of CASES) {
  const g = play(make(c, rule)), { pl, co } = g; eq(c.name + " 남은 패", pl._model.shan.paishu, c.paishu); eq(c.name + " 손패", pl.shoupai.toString(), Majiang.Shoupai.fromString(c.final).toString());
  const { seen } = co.visible(pl), brute = (p) => { const s = pl.shoupai.clone().dapai(p), x = U.xiangting(s), ts = T34.filter((t) => 4 - (seen[t] || 0) > 0 && U.xiangting(s.clone().zimo(t)) < x); return [x, ts.reduce((n, t) => n + 4 - (seen[t] || 0), 0), ts.length]; };
  eq(c.name + " 두 후보의 샹텐·유효패", [brute(c.rec), brute(c.alt)], c.me === 2 ? [[2, 12, 4], [2, 12, 4]] : [[3, 35, 10], [3, 35, 10]]);
  eq(c.name + " 추천이 달라져도 비교 대상은 상대편", [ask(g, c.rec).a.rival.p, ask(g, c.alt).a.rival.p], [c.alt, c.me === 2 ? "m8" : "z6"]);
}
{ const g = play(make(CASES[0], rule)), { seen } = g.co.visible(g.pl), t = ask(g, "m8"), s = t.card().side;
  eq("사례 1 8삭은 세 장 공개", [seen.s8, g.pl._model.he[1]._pai[0], g.pl._model.shoupai[0]._fulou], [3, "s8+", ["s888+"]]);
  eq("사례 1 발전패와 중복", s.rows.map((r) => [r.p, r.tiles.join(""), r.n]), [["m8", "m6m7m8m9", 15], ["s9", "s9", 3]]);
  eq("사례 1 문구", [t.card().l2, t.card().l3, ...s.notes], ["9삭과 샹텐·유효패가 같아요", "발전은 9삭, 수비는 8만 버리기예요", "7·8삭은 9삭 없이도 도움이 돼요", "8삭이 세 장 보여 9삭은 양면에 덜 걸려요"]);
  eq("사례 1 9삭 선택: 경고 없음", [t.card("s9").tone, t.card("s9").l2, t.card("s9").l3], ["even", "추천패와 샹텐·유효패가 같아요", "발전할 패는 12장 더 남아요"]);
  const u = ask(g, "s9"); eq("사례 1 반대로 9삭이 추천이면 문구도 뒤집힘", u.card().l3, "남긴 8만의 발전패가 12장 더 많아요"); }
{ const g = play(make(CASES[1], rule)), { seen } = g.co.visible(g.pl), t = ask(g, "z6"), s = t.card().side, f = t.a.look.z1;
  eq("사례 2 동 두 장·발 한 장 보임", [seen.z1, seen.z6], [2, 1]); eq("사례 2 자패 가치", [f.hc.mine, f.hc.opp.map((o) => o.han), f.hc.left, f.hc.blocked, f.hr.mine, f.hr.opp.map((o) => o.han), f.hr.left], [1, [1, 1, 2], 2, true, 1, [1, 1, 1], 3]);
  eq("사례 2 문구", [t.card().l2, t.card().l3, ...s.rows.map((r) => r.tag)], ["동과 샹텐·유효패가 같아요", "친에게 2판인 동을 쥐어 퐁을 막아요", "역패 1판", "친에게 2판 · 내게 1판"]);
  eq("사례 2 동 선택", [t.card("z1").tone, t.card("z1").l3], ["even", "지금 친이 퐁하면 2판이에요"]);
  eq("사례 2 반대로 동이 추천이면 일찍 정리", ask(g, "z1").card().l3, "친에게 2판인 동을 일찍 정리해요"); }

// 2. 반례와 자패
const base = (o) => ({ kaiju: { id: 0, rule, title: "", player: ["", "", "", ""], qijia: (4 - (o.me || 0) - (o.jushu || 0) + 8) % 4 } });
const deal = (hand, z, o = {}) => { const l = o.me || 0, q = { zhuangfeng: o.zf || 0, jushu: o.jushu || 0, changbang: 0, lizhibang: 0, defen: o.defen || [25000, 25000, 25000, 25000], baopai: o.dora || "z4", shoupai: ["", "", "", ""].map((_, i) => (i === l ? hand : "")) }; return play([base(o), { qipai: q }, ...(o.pre || []), { zimo: { l, p: z } }]); };
let g = deal("m234p23405s6788z3", "z4", { dora: "s1" }); eq("객풍 둘: 근거 없이 우열을 말하지 않음", [ask(g, "z3").card().l3, ask(g, "z3").card("z4").l3], ["계산으로는 우열을 가리지 못했어요", "계산으로는 우열을 가리지 못했어요"]);
g = deal("m234p23405s6788z4", "z6", { dora: "s1" }); eq("객풍과 역패", ask(g, "z4").card().l3, "북은 세 장 모아도 역이 없어요"); eq("역패를 버리라는 추천이면 불리한 사실도 말함", ask(g, "z6").card().l3, "역이 되는 패는 발이에요");
g = deal("m234p23405s6788z1", "z6", { dora: "s1", me: 1 }); eq("친의 더블 역패: 안 보이는 패가 세 장이면 막는다고 하지 않음", ask(g, "z6").card().l3, "동은 친에게 2판이에요");
g = deal("m234p23405s6788z2", "z6", { dora: "s1", me: 0, zf: 1 }); eq("남장의 더블 역패는 남가", ask(g, "z6").card().l3, "남은 오른쪽 상대에게 2판이에요");
g = deal("m234p23405s6788z1", "z6", { dora: "s1", me: 1, pre: [{ zimo: { l: 0, p: "" } }, { dapai: { l: 0, p: "z1" } }] }); eq("내 자리에서 막을 수 있는 경우", ask(g, "z6").card().l3, "친에게 2판인 동을 쥐어 퐁을 막아요");
{ const c = new Compare(Majiang); eq("양면 여지", [c.ryanmenRoom({ s8: 3 }, "s9"), c.ryanmenRoom({}, "p5").room, c.ryanmenRoom({}, "z1")], [{ sides: 1, room: 4, scarce: ["s8"] }, 32, null]); }

// 3. 울린 패를 두 번 세지 않는지: 치·퐁·명깡·가깡·안깡·리치 선언패·적도라
const seenAfter = (msgs) => { const { pl, co } = play([base({}), { qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: "z4", shoupai: ["m111p111s111z1112", "", "", ""] } }, ...msgs]); return co.visible(pl).seen; };
const d = (l, p) => [{ zimo: { l, p: "" } }, { dapai: { l, p } }];
eq("치", ["s6", "s7", "s8"].map((t) => seenAfter([...d(1, "s8"), { fulou: { l: 2, m: "s678-" } }])[t]), [1, 1, 1]);
eq("퐁", seenAfter([...d(1, "s8"), { fulou: { l: 3, m: "s888=" } }]).s8, 3);
eq("명깡", seenAfter([...d(1, "s8"), { fulou: { l: 0 + 2, m: "s8888-" } }]).s8, 4);
eq("가깡", seenAfter([...d(1, "s8"), { fulou: { l: 2, m: "s888-" } }, { dapai: { l: 2, p: "z5" } }, { zimo: { l: 2, p: "" } }, { gang: { l: 2, m: "s888-8" } }]).s8, 4);
eq("안깡", seenAfter([{ zimo: { l: 1, p: "" } }, { gang: { l: 1, m: "s8888" } }]).s8, 4);
eq("울린 리치 선언패", seenAfter([...d(1, "s8*"), { fulou: { l: 2, m: "s888-" } }]).s8, 3);
eq("적도라 치·퐁", [seenAfter([...d(1, "p0"), { fulou: { l: 2, m: "p40-6" } }]).p5, seenAfter([...d(1, "m5"), { fulou: { l: 3, m: "m505=" } }]).m5], [1, 3]);
{ const { co } = play([base({}), { qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: "z4", shoupai: ["m111p111s111z1112", "", "", ""] } }, ...d(1, "s8"), { fulou: { l: 2, m: "s888-" } }]); eq("울려도 현물 정보는 남음", co.safe[1].get("s8"), { l: 1, i: 0 }); }

// 4. 대기 모양
const shape = (h) => { const sp = Majiang.Shoupai.fromString(h); return new Compare(Majiang).shapeName(sp, U.tingpai(sp)); };
eq("대기 모양", ["m123p456s789m45z11", "m123p456s789m46z11", "m123p456s789m12z11", "m123p456s789m89z11", "m123p456s789z1122", "m123p456s789m111z1", "m1234p456s789z111", "m123p456s789m55p99", "m1122p3344s5566z1", "m19p19s19z1234567"].map(shape), ["양면", "간짱", "변짱", "변짱", "샹폰", "단기", "노베탄", "샹폰", "단기", "13면"]);
eq("삼면 이상", [shape("m23456p456s789z11"), shape("m1112345678999")], ["3면", "9면"]);

// 5. 리치·다마텐·역 없음·후리텐·점수
g = deal("m123p456s78z22m789", "z4", { me: 0, dora: "s1" }); let t = ask(g, "z4", { lizhi: true }), v = t.card().side;
eq("리치 추천: 역 없음", [t.card().title, t.card().l2, t.card().l3], ["북 리치 추천", "양면 6·9삭 8장 대기", "핑후에 리치를 더해요"]);
g = deal("m123p456s78z66m789", "z4", { me: 0, dora: "s1" }); t = ask(g, "z4", { lizhi: true }); v = t.card().side;
eq("머리가 역패라 역 없음", [t.card().l3, v.waits.map((w) => [w.p, w.n, w.no])], ["지금은 역이 없고, 리치하면 역이 생겨요", [["s6", 4, true], ["s9", 4, true]]]);
eq("역 없음: 점수 줄", v.notes, ["론 불가 → 리치 2,000점", "리치하면 1,000점을 내고 손을 못 바꿔요"]); // 친 1판 40부 론 = 2,000
eq("리치 추천인데 그냥 버리면", t.card("z4").l3, "그냥 버리면 역이 없어 론은 안 돼요");
t = ask(g, "z4"); eq("다마 추천: 역 없음", [t.card().title, t.card().l3], ["북 추천", "역이 없어 쯔모로만 화료해요"]);
g = deal("m234p456s67p88m678", "z4", { me: 1, dora: "z3" }); t = ask(g, "z4"); eq("다마 추천: 역 있음(5삭·8삭)", [t.card().l2, t.card().l3], ["양면 5·8삭 8장 대기", "리치 없이 핑후로 론할 수 있어요"]);
eq("자 핑후·탕야오 론 점수", t.card().side.notes[0], "론 2,000점 → 리치 3,900점"); // 2판 30부 2,000 / 3판 30부 3,900
g = deal("m123p456s78z66m789", "z4", { me: 0, dora: "s1", pre: [{ zimo: { l: 0, p: "s9" } }, { dapai: { l: 0, p: "s9_" } }] }); t = ask(g, "z4"); eq("후리텐", [t.card().side.furiten, t.card().l3, t.card().side.notes[0]], [true, "후리텐 · 버렸던 패라 론은 못 해요", "리치해도 쯔모만 돼요 · 1,000점 공탁"]);
g = deal("m123p456s78z66m789", "z4", { me: 0, dora: "s1", defen: [900, 40000, 30000, 29100] }); t = ask(g, "z4"); eq("1,000점이 없으면 리치 이야기를 하지 않음", [t.a.lizhi, t.card().side.notes], [[], []]);
g = deal("m123p456s79z66m789", "z4", { me: 1, dora: "s1", jushu: 3, defen: [30000, 20000, 26000, 24000] }); t = ask(g, "z4"); eq("오라스 순위 줄", t.card().side.notes.at(-1), "오라스 4위 · 위와 4,000점 차");
eq("오라스 판정", [[0, 2, 1], [0, 3, 1], [1, 0, 1], [0, 3, 2], [1, 2, 2], [1, 3, 2], [2, 0, 2]].map(([z, j, n]) => isLast({ zhuangfeng: z, jushu: j }, { "場数": n })), [false, true, true, false, false, true, true]);
{ // 리치한 뒤에도 대기가 계속 보이는지, 리치 중 새로 뽑은 패가 있어도 같은지
  g = deal("m123p456s78z66m789", "z4", { me: 0, dora: "s1" }); g.pl.action({ dapai: { l: 0, p: "z4_*" } }, () => {}); g.co.observe({ dapai: { l: 0, p: "z4_*" } }); const a = g.co.waiting(g.pl, rule); g.pl.action({ zimo: { l: 1, p: "" } }, () => {}); g.pl.action({ dapai: { l: 1, p: "p1" } }, () => {}); g.pl.action({ zimo: { l: 0, p: "z5" } }, () => {}); const b = g.co.waiting(g.pl, rule);
  eq("리치 뒤 대기 표시", [a.info, a.l2, a.side.waits, b && b.l2], ["리치 중", "6·9삭 8장 대기", [{ p: "s6", n: 4, no: false }, { p: "s9", n: 4, no: false }], "6·9삭 8장 대기"]); }
console.log("통과", ok, "실패", bad); if (bad) Deno.exit(1);
