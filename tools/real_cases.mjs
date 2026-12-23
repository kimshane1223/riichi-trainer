// 실제 플레이어가 화면과 함께 보낸 두 국면(2026-12-23). 버림패·후로·남은 패 수를 화면과 똑같이 복원한다.
// 알 수 없는 것(손에서 냈는지 쯔모기리인지, 내가 앞서 뽑은 패)은 make()의 인자로 바꿔 볼 수 있다. 상대 손패는 비워 둔다.
export const CASES = [
  { name: "사례 1 · 8만과 9삭", me: 2, paishu: 62, final: "m8p34577s3446z677s9", rec: "m8", alt: "s9",
    qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: "z5" },
    hand: "m8p34577s3446z677", early: ["z1"], last: "s9", drew: "z1",
    // [좌석, 버림패] 또는 [좌석, 후로, 버림패]
    seq: [[0, "s1"], [1, "s8"], [0, "s888+", "z4"], [1, "p2"], ["me"], [3, "m1"], [0, "p9"], [1, "p3"], ["now"]] },
  { name: "사례 2 · 동과 발", me: 1, paishu: 60, final: "m1056p12256s67z16m2", rec: "z6", alt: "z1",
    qipai: { zhuangfeng: 0, jushu: 1, changbang: 1, lizhibang: 1, defen: [25000, 26000, 26000, 22000], baopai: "m1" },
    hand: "m1056p12256s67z16", early: ["z3", "p9"], last: "m2", drew: "z3",
    seq: [[0, "m9"], ["me"], [2, "z4"], [3, "z1"], [0, "m8"], ["me"], [2, "p1"], [3, "z3"], [0, "p7"], ["now"]] },
];
const split = (s) => { let c = ""; const o = []; for (const x of s) { if (/[mpsz]/.test(x)) c = x; else o.push(c + x); } return o; };
const join = (a) => ["m", "p", "s", "z"].map((s) => { const v = a.filter((p) => p[0] === s).map((p) => p[1]).sort((x, y) => (x === "0" ? 5 : +x) - (y === "0" ? 5 : +y)); return v.length ? s + v.join("") : ""; }).join("");
// 국면을 만드는 kobalab 메시지 목록. tg: 상대가 모두 쯔모기리했다고 볼지, swap: 내가 마지막에 뽑은 것으로 볼 손패
export function make(c, rule, { tg = false, swap = null } = {}) {
  const start = [...split(c.hand), ...c.early], draws = c.early.slice(); // 배패에는 버린 패 대신 뽑은 패가 빠져 있다
  if (swap) draws[0] = swap;
  for (const d of draws) start.splice(start.indexOf(d), 1);
  const msgs = [{ kaiju: { id: 0, rule, title: "실제 사례", player: ["나", "A", "B", "C"], qijia: (4 - c.me - c.qipai.jushu + 8) % 4 } }];
  msgs.push({ qipai: { ...c.qipai, shoupai: [0, 1, 2, 3].map((l) => (l === c.me ? join(start) : "")) } });
  let k = 0;
  for (const [l, a, b] of c.seq) {
    if (l === "me") { msgs.push({ zimo: { l: c.me, p: draws[k] } }, { dapai: { l: c.me, p: c.early[k] + (draws[k] === c.early[k] ? "_" : "") } }); k++; continue; }
    if (l === "now") { msgs.push({ zimo: { l: c.me, p: c.last } }); continue; }
    if (b) msgs.push({ fulou: { l, m: a } }, { dapai: { l, p: b } });
    else msgs.push({ zimo: { l } }, { dapai: { l, p: a + (tg ? "_" : "") } });
  }
  return msgs.map((m) => (m.zimo && m.zimo.l !== c.me ? { zimo: { l: m.zimo.l, p: "" } } : m));
}
