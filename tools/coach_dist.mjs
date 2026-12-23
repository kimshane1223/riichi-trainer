// 경고 기준 분포와 위험 표시의 실제 적중을 재는 자동 대국. 상대의 실제 손패는 채점에만 쓰고 해설에는 주지 않는다.
// 사용: deno run --allow-read --allow-write --deny-net tools/coach_dist.mjs <판수> <모델경로> <비교할 예전 coach.js> <기록.jsonl>
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { SessionPool } = await import(P + "public/miai/pool.js");
const { makeMiaiPlayer, Advisor, withCtxCapture } = await import(P + "public/js/players.js");
const { Coach } = await import(P + "public/js/coach.js"), { Coach: Old } = await import("file://" + Deno.args[2]);
const rule = Majiang.rule({ "場数": 1 }), mk = await createMikiriOfficial("file://" + P + "public/miai/mikiri.mjs"); mk.loadModel(await Deno.readFile(Deno.args[1]));
const pool = new SessionPool(mk), errors = [], out = [], ms = { new: [], old: [] };
const engine = { feed: (seat, ev, o = {}) => Promise.resolve().then(() => pool.feed(seat, ev, o.outcome)) };
const Miai = makeMiaiPlayer(Majiang, MajiangAI, engine, (e) => errors.push(e.error));
const ix = (p) => (p[1] === "0" ? 34 + "mps".indexOf(p[0]) : p[0] === "z" ? 26 + +p[1] : "mps".indexOf(p[0]) * 9 + +p[1] - 1);
let game = null, turn = 0;
// 추천대로 두는 자리. kobalab AI의 판단(kob)은 "Miai가 아닌 사람이 고를 만한 패"의 대용이다.
class Me extends withCtxCapture(MajiangAI) {
  constructor() { super(); this.n = new Coach(Majiang); this.o = new Old(Majiang); this.adv = new Advisor(Majiang, engine, (seq, a, res) => { this.last = { seq, a, res }; }, (e) => errors.push(e.error)); }
  action(msg, cb0) {
    const cb = cb0 || (() => {}); let kob; super.action(msg, (r) => { kob = r; }); this.n.observe(msg); this.o.observe(msg);
    const ctx = this._ctx, seq = this.adv.observe(this, msg); if (!ctx) return cb(kob);
    const wait = () => {
      if (!this.last || this.last.seq !== seq) return setTimeout(wait, 0);
      const a = this.last.a; if (!a) return cb(kob);
      try { this.record(ctx, a, this.last.res, kob); } catch (e) { errors.push(e.stack); }
      cb(a.kind === "dapai" ? { dapai: a.tsumogiri ? a.p + "_" : a.p } : a.kind === "lizhi" ? { dapai: (a.tsumogiri ? a.p + "_" : a.p) + "*" } : a.kind === "hule" ? { hule: "-" } : a.kind === "pingju" ? { daopai: "-" } : a.kind === "gang" ? { gang: a.m } : a.kind === "none" ? (kob && kob.daopai ? kob : undefined) : { fulou: a.m });
    }; wait();
  }
  record(ctx, adv, res, kob) {
    if (ctx.kind === "dapai" || ctx.kind === "gang" || !ctx.o.dapai || !ctx.o.dapai.length || this.shoupai.lizhi || !["dapai", "lizhi"].includes(adv.kind) || !res.danger) return;
    let t = performance.now(); const a = this.n.onAdvice(this, ctx.o.dapai, adv, res, rule); for (const p in a.cand) this.n.card(a, p); ms.new.push(performance.now() - t);
    t = performance.now(); const b = this.o.onAdvice(this, ctx.o.dapai, adv, res, rule); for (const p in b.cand) this.o.card(b, p); ms.old.push(performance.now() - t);
    const me = this._menfeng, pick = kob && kob.dapai ? kob.dapai.slice(0, 2) : null, id = ++turn; if (!a.rec) return;
    const truth = (p) => [1, 2, 3].map((d) => { const l = (me + d) % 4, pl = game._players[this._model.player_id[l]]; return pl.allow_hule(pl.shoupai, p + ["", "-", "=", "+"][d]) ? 1 : 0; });
    for (const p in a.cand) { const c = a.cand[p], r = a.rec, cn = this.n.card(a, p), co = this.o.card(b, p);
      out.push({ id, p, rec: p === adv.p, kob: p === pick, x: c.x, u: c.u, rx: r.x, ru: r.u, dora: c.dora - r.dora, state: a.state, thr: a.threats.map((l) => (l - me + 4) % 4), ri: a.riichi.map((l) => (l - me + 4) % 4), risk: c.risk, rrisk: r.risk, raw: res.danger[ix(p)], hit: truth(p), safe: [1, 2, 3].map((d) => this.n.safe[(me + d) % 4].has(p[0] + (p[1] === "0" ? "5" : p[1]))), kind: [1, 2, 3].map((d) => this.n.read(a.seen, p, (me + d) % 4).kind), tn: cn.tone, to: co.tone, ln: cn.l2 + " / " + cn.l3, lo: co.l2 + " / " + co.l3, rk: cn.risk, rko: co.risk }); }
  }
}
for (let g = 0; g < +Deno.args[0]; g++) await new Promise((done) => { game = new Majiang.Game([new Me(), new Miai(), new Miai(), new Miai()], () => done(), rule); game.speed = 0; game.kaiju(); });
await Deno.writeTextFile(Deno.args[3], out.map((r) => JSON.stringify(r)).join("\n") + "\n");
const avg = (v) => (v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)).toFixed(2);
console.log(JSON.stringify({ turns: turn, cards: out.length, errors: errors.slice(0, 3), msNew: avg(ms.new), msOld: avg(ms.old), maxNew: Math.max(...ms.new).toFixed(1) }));
