// 실제 대국(Miai 4명)에서 나온 모든 추천·선택 문장을 화면 코드와 별개의 방식으로 다시 계산해 대조한다.
// 사용: deno run --allow-read --deny-net tools/coach_selfplay.mjs <판수> <모델경로>
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { SessionPool } = await import(P + "public/miai/pool.js");
const { makeMiaiPlayer, Advisor, withCtxCapture } = await import(P + "public/js/players.js");
const { Coach, COACH } = await import(P + "public/js/coach.js");
const N = Number(Deno.args[0] || 1), U = Majiang.Util, rule = Majiang.rule({ "場数": 1 });
const mk = await createMikiriOfficial("file://" + P + "public/miai/mikiri.mjs"); mk.loadModel(await Deno.readFile(Deno.args[1]));
const pool = new SessionPool(mk), errors = [], bad = [], ms = [], cost = { on: [], off: [] };
const engine = { feed: (seat, ev, o = {}) => Promise.resolve().then(() => { const t = performance.now(), r = pool.feed(seat, ev, o.outcome); if (ev.length === 1) cost[o.outcome ? "on" : "off"].push(performance.now() - t); return r; }) };
const Miai = makeMiaiPlayer(Majiang, MajiangAI, engine, (e) => errors.push(e.error));
const b5 = (p) => p[0] + (p[1] === "0" ? "5" : p[1]);
const T34 = [..."mps"].flatMap((s) => [..."123456789"].map((n) => s + n)).concat([..."1234567"].map((n) => "z" + n));
const texts = {}, states = {}, ex = {}; let checked = 0, decisions = 0, longest = "", noText = 0;
class Base extends Majiang.Player { action_kaiju() {} action_qipai() {} action_zimo() {} action_dapai() {} action_fulou() {} action_gang() {} action_hule() {} action_pingju() {} action_jieju() {} }
class Me extends withCtxCapture(Base) {
  constructor() { super(); this.coach = new Coach(Majiang); this.log = []; this.adv = new Advisor(Majiang, engine, (seq, a, res) => { this.last = { seq, a, res }; }, (e) => errors.push(e.error)); }
  action(msg, cb) {
    cb = cb || (() => {}); super.action(msg, () => {}); this.coach.observe(msg);
    if (msg.qipai) this.log = []; if (msg.dapai) this.log.push(msg.dapai);
    const ctx = this._ctx, seq = this.adv.observe(this, msg);
    if (!ctx) return cb(msg.dapai && msg.dapai.l !== this._menfeng && this._model.shan.paishu === 0 && U.xiangting(this.shoupai) === 0 ? { daopai: "-" } : undefined);
    const wait = () => {
      if (!this.last || this.last.seq !== seq) return setTimeout(wait, 0);
      const a = this.last.a; if (!a) return cb(ctx.kind === "dapai" ? undefined : { dapai: this.get_dapai(this.shoupai).pop() });
      try { this.check(ctx, a, this.last.res); } catch (e) { bad.push("예외 " + e.stack); }
      cb(a.kind === "dapai" ? { dapai: a.tsumogiri ? a.p + "_" : a.p } : a.kind === "lizhi" ? { dapai: (a.tsumogiri ? a.p + "_" : a.p) + "*" } : a.kind === "hule" ? { hule: "-" } : a.kind === "pingju" ? { daopai: "-" } : a.kind === "gang" ? { gang: a.m } : a.kind === "none" ? undefined : { fulou: a.m });
    }; wait();
  }
  // 현물 여부를 버림 기록에서 따로 계산
  safe(l, p) { const i = this.log.findIndex((d) => d.l === l && d.p.includes("*")); return this.log.some((d, j) => b5(d.p) === b5(p) && (d.l === l || (i >= 0 && j > i))); }
  count(p) { const sp = this.shoupai.clone().dapai(p), x = U.xiangting(sp), md = this._model, all = []; // 유효패를 문자열 손패로 다시 세기
    for (const h of md.he) h._pai.forEach((q) => { if (!/[+=-]$/.test(q)) all.push(b5(q)); }); md.shoupai.forEach((s) => s._fulou.forEach((m) => m.match(/\d/g).forEach((n) => all.push(b5(m[0] + n))))); md.shan.baopai.forEach((q) => all.push(b5(q)));
    let s = ""; for (const c of this.shoupai.toString().split(",")[0]) { if (/[mpsz]/.test(c)) s = c; else if (/\d/.test(c)) all.push(b5(s + c)); }
    let n = 0; for (const t of T34) { const left = 4 - all.filter((q) => q === t).length; if (left <= 0) continue; const c = sp.clone().zimo(t); if (U.xiangting(c) < x) n += left; } return { x, n }; }
  check(ctx, adv, res) {
    if (ctx.kind === "dapai" || ctx.kind === "gang") { const c = this.coach.callText(this, adv, ctx.o); this.tally(c.text, { call: 1 }); return; }
    if (!ctx.o.dapai || !ctx.o.dapai.length || this.shoupai.lizhi) return;
    decisions++; const t0 = performance.now(), a = this.coach.onAdvice(this, ctx.o.dapai, adv, res, rule); const card = this.coach.card(a, null); ms.push(performance.now() - t0);
    states[card.label || "(없음)"] = (states[card.label || "(없음)"] || 0) + 1; if (!res.danger) bad.push("예측 없음");
    const md = this._model, rl = [0, 1, 2, 3].filter((l) => l !== this._menfeng && md.shoupai[l].lizhi), R = a.rec && this.count(a.rec.p);
    const show = (sel, lz) => {
      const c = this.coach.card(a, sel, lz), p = sel || (a.rec && a.rec.p), tx = c.text; this.tally(tx, { hand: this.shoupai.toString(), rec: adv.p, sel, label: c.label, risk: c.risk }); if (!p) return;
      checked++; const F = this.count(p), fail = (w) => bad.push(`${w}: "${tx}" ${this.shoupai} 추천${adv.p} 선택${sel} ${JSON.stringify(F)} ${JSON.stringify(R)}`);
      if (c.head !== (F.x <= 0 ? "텐파이" : F.x + "샹텐")) fail("샹텐");
      const all = rl.length > 0 && rl.every((l) => this.safe(l, p));
      if (/현물/.test(tx)) { const neg = /아니에요|아니/.test(tx); if (neg === all) fail("현물"); }
      if (c.risk === "안전" && !all) fail("안전 표시");
      let m; if (m = tx.match(/(\d+)장 적어요/)) { if (R.n - F.n !== +m[1] || R.x !== F.x) fail("적음"); } if (m = tx.match(/(\d+)장 더 많/)) { if (F.n - R.n !== +m[1] || R.x !== F.x) fail("많음"); }
      if (/샹텐·.*같아요/.test(tx) && (R.n !== F.n || R.x !== F.x)) fail("같음"); if (/깨져요|안 돼요/.test(tx) && !(R.x === 0 && F.x > 0)) fail("텐파이 이탈"); if ((m = tx.match(/(\d)샹텐으로 멀어/)) && !(F.x === +m[1] && F.x > R.x)) fail("멀어짐");
      if ((m = tx.match(/(\d+)장( 대기| ·)/)) && F.x === 0 && F.n !== +m[1]) fail("대기 장수"); if ((m = tx.match(/유효패가 가장 많아요 \((\d+)장/)) && F.n !== +m[1]) fail("최대 유효패");
      if (/(텐파이를|1샹텐을) 지키/.test(tx) && F.x !== a.minX) fail("유지");
      if (c.label === "수비 우선" && !rl.length && !a.open.length) fail("위협 없는 수비");
    };
    show(null, adv.kind === "lizhi"); for (const p of Object.keys(a.cand)) show(p, false);
  }
  tally(tx, e) { const k = tx.replace(/\d+장/g, "N장").replace(/[\d·]+[만통삭]( [동남서북백발중·]+)?/g, "X"); texts[k] = (texts[k] || 0) + 1; if (!tx) noText++; if (!ex[k]) ex[k] = tx; if (tx.length > longest.length) longest = tx; }
}
for (let g = 0; g < N; g++) await new Promise((done) => { const game = new Majiang.Game([new Me(), new Miai(), new Miai(), new Miai()], (pp) => { console.log(`판 ${g + 1} 국 ${pp.log.length} 점수 ${pp.defen.join("/")}`); done(); }, rule); game.speed = 0; game.kaiju(); });
const avg = (v) => +(v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)).toFixed(1);
console.log(JSON.stringify({ decisions, checked, mismatches: bad.length, sample: bad.slice(0, 5), errors, noText, longest, coachMs: avg(ms), coachMsMax: +Math.max(...ms).toFixed(1), inferOff: avg(cost.off), inferOn: avg(cost.on), states }, null, 1));
for (const [k, n] of Object.entries(texts).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(6), ex[k]);
if (bad.length) Deno.exit(1);
