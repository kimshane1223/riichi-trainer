// Deno: 실제 kobalab 대국을 Miai 4명(또는 Miai 3 + 추천 따라 두는 1명)으로 진행하며 연결부를 검증한다.
// 사용: deno run --allow-read --deny-net tools/selfplay.mjs <판수> <모델경로> [1 동풍전 | 2 반장전]
globalThis.window = globalThis;
const P = new URL("..", import.meta.url).pathname;
(0, eval)(await Deno.readTextFile(P + "public/vendor/majiang.js"));
const { createMikiriOfficial } = await import(P + "public/miai/mikiri-official.js");
const { SessionPool } = await import(P + "public/miai/pool.js");
const { makeMiaiPlayer, Advisor, withCtxCapture } = await import(P + "public/js/players.js");
const { Converter } = await import(P + "public/js/mjai.js");

const N = Number(Deno.args[0] || 3);
const mk = await createMikiriOfficial("file://" + P + "public/miai/mikiri.mjs");
mk.loadModel(await Deno.readFile(Deno.args[1]));
const LEN = +(Deno.args[2] || 1), pool = new SessionPool(mk); pool.setLength(LEN === 1);
const engine = { feed: (seat, events) => Promise.resolve().then(() => pool.feed(seat, events)) };
const errors = [];
const MiaiPlayer = makeMiaiPlayer(Majiang, MajiangAI, engine, (e) => errors.push(e));

// 정보 차단 검사: 각 플레이어 변환 결과에 상대 비공개 패가 없는지
let leak = 0, convChecked = 0;
const checkConv = (conv, events) => {
  for (const e of events) {
    convChecked++;
    if (e.type === "start_kyoku") e.tehais.forEach((h, i) => { if (i !== conv.seat && h.some((x) => x !== "?")) leak++; });
    if (e.type === "tsumo" && e.actor !== conv.seat && e.pai !== "?") leak++;
  }
};
const origConvert = Converter.prototype.convert;
Converter.prototype.convert = function (msg) { const ev = origConvert.call(this, msg); checkConv(this, ev); return ev; };

// 추천을 따라 두는 사람 역할 (Advisor 경로 검증)
let adviceCount = 0, adviceKinds = {}, adviceFollowFail = 0;
class AdvBase extends Majiang.Player {
  action_kaiju(){} action_qipai(){} action_zimo(){} action_dapai(){} action_fulou(){} action_gang(){} action_hule(){} action_pingju(){} action_jieju(){}
}
class AdvicePlayer extends withCtxCapture(AdvBase) {
  constructor() { super(); this.adv = new Advisor(Majiang, engine, (seq, a) => { this.lastAdv = { seq, a }; }, (e) => errors.push(e)); }
  action(msg, cb) {
    cb = cb || (() => {}); super.action(msg, () => {});
    const seq = this.adv.observe(this, msg);
    const ctx = this._ctx;
    if (!ctx) { const pass = msg.dapai && msg.dapai.l !== this._menfeng && this._model.shan.paishu === 0 && Majiang.Util.xiangting(this.shoupai) === 0 ? { daopai: "-" } : undefined; return cb(pass); }
    const wait = () => {
      if (!this.lastAdv || this.lastAdv.seq !== seq) return setTimeout(wait, 0);
      const a = this.lastAdv.a; if (!a) { adviceFollowFail++; return cb(ctx.kind === "dapai" ? undefined : { dapai: this.get_dapai(this.shoupai).pop() }); }
      adviceCount++; adviceKinds[a.kind] = (adviceKinds[a.kind] || 0) + 1;
      if (a.kind === "dapai") return cb({ dapai: a.tsumogiri ? a.p + "_" : a.p });
      if (a.kind === "lizhi") return cb({ dapai: (a.tsumogiri ? a.p + "_" : a.p) + "*" });
      if (a.kind === "hule") return cb({ hule: "-" });
      if (a.kind === "pingju") return cb({ daopai: "-" });
      if (a.kind === "gang") return cb({ gang: a.m });
      if (a.kind === "none") return cb(undefined);
      return cb({ fulou: a.m });
    };
    wait();
  }
}

const tally = { hule: 0, pingju: 0, lizhi: 0, fulou: 0, gang: 0, red: 0, kyoku: 0, extension: 0, renchan: 0 };
const t0 = performance.now();
for (let g = 0; g < N; g++) {
  const players = [new AdvicePlayer(), new MiaiPlayer(), new MiaiPlayer(), new MiaiPlayer()];
  await new Promise((done) => {
    const game = new Majiang.Game(players, (paipu) => {
      for (const kyoku of paipu.log) {
        tally.kyoku++;
        const q = kyoku[0].qipai; if (q.zhuangfeng >= LEN) tally.extension++; if (q.changbang > 0) tally.renchan++;
        for (const e of kyoku) {
          if (e.hule) tally.hule++; if (e.pingju) tally.pingju++; if (e.fulou) { tally.fulou++; if (/0/.test(e.fulou.m)) tally.red++; }
          if (e.gang) tally.gang++; if (e.dapai && e.dapai.p.includes("*")) tally.lizhi++;
        }
      }
      console.log(`판 ${g + 1}: ${paipu.log.map((k) => "동남서북"[k[0].qipai.zhuangfeng] + (k[0].qipai.jushu + 1)).join(" ")} 국 ${paipu.log.length} 점수 ${paipu.defen.join("/")} 순위 ${paipu.rank.join("")}`);
      done();
    }, Majiang.rule({ "場数": LEN }));
    game.speed = 0; game.kaiju();
  });
}
const miai = (ps) => ps;
console.log(JSON.stringify({ games: N, sec: ((performance.now() - t0) / 1000).toFixed(0), tally, errors: errors.slice(0, 10), errorCount: errors.length, poolErrors: pool.errors.slice(0, 5), leak, convChecked, adviceCount, adviceKinds, adviceFollowFail, memMB: mk.memoryMB().toFixed(1) }, null, 1));
