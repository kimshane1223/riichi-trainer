// 실제 사례를 Miai에 그대로 넣어 추천·선택 확률·방총 예측을 본다. 모델 파일이 있어야 한다.
// 사용: deno run --allow-read --deny-net tools/real_cases_miai.mjs <모델경로>
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { SessionPool } = await import(P + "public/miai/pool.js");
const { Converter, m2k } = await import(P + "public/js/mjai.js");
const { CASES, make } = await import(P + "tools/real_cases.mjs");
const rule = Majiang.rule({ "場数": 1 }), mk = await createMikiriOfficial("file://" + P + "public/miai/mikiri.mjs"); mk.loadModel(await Deno.readFile(Deno.args[0]));
const pool = new SessionPool(mk), pc = (v) => (v * 100).toFixed(1) + "%"; let fail = 0;
const ix = (p) => (p[1] === "0" ? 34 + "mps".indexOf(p[0]) : p[0] === "z" ? 26 + +p[1] : "mps".indexOf(p[0]) * 9 + +p[1] - 1);
for (const c of CASES) {
  console.log("## " + c.name);
  const hand = [...new Set(c.hand.match(/[mpsz]\d+/g).flatMap((g) => [...g.slice(1)].map((n) => g[0] + n)))];
  const opts = [{}, { tg: true }, ...hand.map((swap) => ({ swap }))], tally = {}, sum = {};
  for (const o of opts) {
    const conv = new Converter(Majiang, 0); let res;
    const msgs = make(c, rule, o); msgs.forEach((m, i) => { res = pool.feed(conv.seat ?? 0, conv.convert(m), i === msgs.length - 1); });
    const top = res.top_k.map((t) => [t.mjai.pai ? m2k(t.mjai.pai) : t.label, t.prob]); tally[top[0][0]] = (tally[top[0][0]] || 0) + 1; for (const [p, v] of top) (sum[p] = sum[p] || []).push(v);
    if (o === opts[0]) console.log("기본", top.map(([p, v]) => `${p} ${pc(v)}`).join(" · "), "| 화료 예측", res.wins.map(pc).join(" "), "| 방총 예측(오른쪽/맞은편/왼쪽)", [c.rec, c.alt].map((p) => `${p} ${res.danger[ix(p)].map(pc).join("/")}`).join(" · "));
  }
  console.log(`알 수 없는 정보를 바꾼 ${opts.length}가지에서 1순위:`, JSON.stringify(tally), "| 확률 범위", Object.entries(sum).filter(([p]) => p === c.rec || p === c.alt).map(([p, v]) => `${p} ${pc(Math.min(...v))}~${pc(Math.max(...v))} (n=${v.length})`).join(" · "));
}
