// 변환 단위 검사: 적5, 울기 방향·소비패, 리치 선언패 론, 좌석 매핑
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { Converter, parseMeld, k2m, m2k } = await import(P + "public/js/mjai.js");
let ok = 0, bad = 0; const eq = (name, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : bad++; if (!s) console.log("FAIL", name, JSON.stringify(a), "≠", JSON.stringify(b)); };
eq("k2m red", [k2m("m0"), k2m("p5"), k2m("z5")], ["5mr", "5p", "P"]);
eq("m2k red", [m2k("5sr"), m2k("5s"), m2k("C")], ["s0", "s5", "z7"]);
eq("chi kamicha", parseMeld("m1-23"), { kind: "chi", called: "m1", consumed: ["m2", "m3"], dir: "-" });
eq("chi middle red", parseMeld("p40-6"), { kind: "chi", called: "p0", consumed: ["p4", "p6"], dir: "-" });
eq("pon toimen red", parseMeld("s505="), { kind: "pon", called: "s5", consumed: ["s5", "s0"], dir: "=" });
eq("daiminkan shimocha", parseMeld("z1111+"), { kind: "daiminkan", called: "z1", consumed: ["z1", "z1", "z1"], dir: "+" });
eq("kakan", parseMeld("p555=0"), { kind: "kakan", ponTiles: ["p5", "p5", "p5"], added: "p0", dir: "=" });
eq("ankan", parseMeld("m5550"), { kind: "ankan", tiles: ["m5", "m5", "m5", "m0"] });
// 좌석 매핑: id 2, 기가 1 → mjai 좌석 1. 동2국(jushu 1)에서 kobalab l=0(친)은 mjai 1
const c = new Converter(Majiang, 2);
c.convert({ kaiju: { id: 2, qijia: 1 } });
eq("seat", c.seat, 1);
const q = c.convert({ qipai: { zhuangfeng: 0, jushu: 1, changbang: 2, lizhibang: 1, defen: [25000, 25000, 25000, 25000], baopai: "m0", shoupai: ["", "m0123456789p1s1", "", ""] } });
eq("start_kyoku oya", [q[0].oya, q[0].kyoku, q[0].honba, q[0].kyotaku, q[0].dora_marker], [1, 2, 2, 1, "5mr"]);
eq("my tehai at mjai seat 2", q[0].tehais[2].slice(0, 3), ["1m", "2m", "3m"]);
eq("red in tehai", q[0].tehais[2].includes("5mr"), true);
eq("others masked", q[0].tehais[0].every((x) => x === "?"), true);
// 리치 선언패 론: dapai* → reach, dahai, (reach_accepted 없이) hora
const r1 = c.convert({ dapai: { l: 3, p: "s5*" } });
eq("reach dahai", r1.map((e) => e.type), ["reach", "dahai"]);
const r2 = c.convert({ hule: { l: 1, baojia: 3 } });
eq("ron on riichi tile", r2.map((e) => [e.type, e.actor, e.target]), [["hora", 2, 0]]);
// 리치 후 다음 쯔모에서 reach_accepted
const c2 = new Converter(Majiang, 0); c2.convert({ kaiju: { id: 0, qijia: 0 } });
c2.convert({ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: "z1", shoupai: ["m123456789p1234", "", "", ""] } });
c2.convert({ dapai: { l: 0, p: "p4*" } });
eq("reach_accepted on next tsumo", c2.convert({ zimo: { l: 1, p: "" } }).map((e) => e.type), ["reach_accepted", "tsumo"]);
// 울기: 하가(l=1)가 내 버림(l=0) 퐁 → target 0
eq("pon target", c2.convert({ fulou: { l: 1, m: "m111-" } })[0], { type: "pon", actor: 1, target: 0, pai: "1m", consumed: ["1m", "1m"] });
eq("next qipai ends kyoku", c2.convert({ qipai: { zhuangfeng: 0, jushu: 1, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: "z1", shoupai: ["", "", "", "m123456789p1234"] } }).map((e) => e.type), ["end_kyoku", "start_kyoku"]);
console.log(`단위 검사 ${ok}/${ok + bad} 통과`);
