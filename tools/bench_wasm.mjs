// 사용: deno run --allow-read --deny-net tools/bench_wasm.mjs <mikiri.mjs 경로...>  (작세이 빌드와 비교)
const T = Deno.env.get("MIAI_TEST") || new URL("../../miai-iphone-test", import.meta.url).pathname; // 실측 환경 폴더
const P = new URL("..", import.meta.url).pathname;

const { createMikiri } = await import(T + "/public/mikiri-core.js");
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { convertMjlog, maskFor } = await import(T + "/tools/mjlog2mjai.js");
const model = await Deno.readFile(T + "/data/riichi-4p-2612.safetensors");
const f = [...Deno.readDirSync(T + "/data/tenhou")][0].name;
const evs = convertMjlog(Deno.readTextFileSync(T + "/data/tenhou/" + f)).events;
const list = [["jakusei", await createMikiri(await Deno.readFile(T + "/public/mikiri.wasm"))]];
for (const p of Deno.args) list.push([p.split("/").slice(-5).join("/"), await createMikiriOfficial("file://" + p)]);
for (const [name, mk] of list) {
  mk.loadModel(model); const s = mk.createSession(1, 1, 8);
  const t = performance.now(); for (const e of evs) mk.feed(s, maskFor(e, 1));
  console.log(name, evs.length, "events", ((performance.now() - t) / evs.length).toFixed(1), "ms/event");
}
