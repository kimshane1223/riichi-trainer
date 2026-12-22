const T = Deno.env.get("MIAI_TEST") || new URL("../../miai-iphone-test", import.meta.url).pathname; // 실측 환경 폴더
const P = new URL("..", import.meta.url).pathname;

const { createMikiri } = await import(T + "/public/mikiri-core.js");
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { maskFor } = await import(T + "/public/mask.js");
const model = await Deno.readFile(T + "/data/riichi-4p-2612.safetensors");
const jak = await createMikiri(await Deno.readFile(T + "/public/mikiri.wasm")); jak.loadModel(model);
const off = await createMikiriOfficial("file://" + P + "public/miai/mikiri.mjs"); off.loadModel(model);
const { scenarios } = JSON.parse(await Deno.readTextFile(T + "/public/scenarios.json"));
let same = 0, legal = 0;
for (const sc of scenarios) {
  const a = jak.createSession(sc.seat, 1, 8), b = off.createSession(sc.seat, 1, 8);
  let ra, rb; for (const ev of sc.events) { const m = maskFor(ev, sc.seat); ra = jak.feed(a, m); rb = off.feed(b, m); }
  const la = ra.top_k.map(c => c.label), lb = rb.top_k.map(c => c.label);
  const sameTop = la[0] === lb[0], maxDiff = Math.max(...ra.top_k.map((c, i) => Math.abs(c.prob - (rb.top_k[i]?.prob ?? 0))));
  const sameLegal = la.slice().sort().join() === lb.slice().sort().join();
  if (sameTop) same++; if (sameLegal) legal++;
  console.log(sc.id.padEnd(12), "top", sameTop ? "같음" : "다름", lb[0], "| 후보집합", sameLegal ? "같음" : "다름", "| 확률차 최대", maxDiff.toExponential(1), "| mac", sc.macTop[0].label === lb[0] ? "일치" : "불일치");
  jak.destroySession(a); off.destroySession(b);
}
console.log("1순위 일치", same + "/" + scenarios.length, "후보 집합 일치", legal + "/" + scenarios.length, "mem official", off.memoryMB().toFixed(1));
