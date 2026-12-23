// Miai 상대 플레이어와 사용자 추천 연결 (브라우저·Deno 공용)
import { Converter, chooseLegal, k2m } from "./mjai.js?v=10";

// 이번 메시지가 이 플레이어의 판단을 요구하는지 (kobalab 기준)
export function decisionCtx(player, msg) {
  const me = player._menfeng, sp = player.shoupai;
  const dir = () => ["", "+", "=", "-"][(4 + player._model.lunban - me) % 4];
  // 합법 행동은 판단 시점에 바로 계산해 둔다 (kobalab은 메시지 처리 직후 후리텐 등 상태를 바꾸기 때문)
  if (msg.zimo || msg.gangzimo) {
    const z = msg.zimo || msg.gangzimo; if (z.l !== me) return null;
    const g = !!msg.gangzimo;
    return { kind: "zimo", gangzimo: g, o: { hule: !!player.allow_hule(sp, null, g), pingju: !!player.allow_pingju(sp), gang: player.get_gang_mianzi(sp) || [], lizhi: player.allow_lizhi(sp) || [], dapai: player.get_dapai(sp) || [] } };
  }
  if (msg.dapai) {
    if (msg.dapai.l === me) return null;
    const p = msg.dapai.p.slice(0, 2) + dir();
    const o = { hule: !!player.allow_hule(sp, p), gang: player.get_gang_mianzi(sp, p) || [], peng: player.get_peng_mianzi(sp, p) || [], chi: player.get_chi_mianzi(sp, p) || [] };
    return o.hule || o.gang.length || o.peng.length || o.chi.length ? { kind: "dapai", p, o } : null;
  }
  if (msg.fulou) return msg.fulou.l === me && !/^[mpsz]\d{4}/.test(msg.fulou.m) ? { kind: "fulou", o: { dapai: player.get_dapai(sp) || [] } } : null;
  if (msg.gang) {
    if (msg.gang.l === me || /^[mpsz]\d{4}$/.test(msg.gang.m)) return null;
    const p = msg.gang.m[0] + msg.gang.m.slice(-1) + dir();
    return player.allow_hule(sp, p, true) ? { kind: "gang", p, o: { hule: true } } : null;
  }
  return null;
}

// action_* 안에서 판단 상황을 캡처한다. kobalab Player는 action_dapai가 끝난 직후 후리텐 등 상태를 바꾸므로
// 메시지 처리 후에 계산하면 론 가능 여부가 틀어진다.
export function withCtxCapture(Base) {
  return class extends Base {
    action(msg, cb) { this._msg = msg; this._ctx = null; return super.action(msg, cb); }
    action_zimo(...a) { this._ctx = decisionCtx(this, this._msg); return super.action_zimo(...a); }
    action_dapai(...a) { this._ctx = decisionCtx(this, this._msg); return super.action_dapai(...a); }
    action_fulou(...a) { this._ctx = decisionCtx(this, this._msg); return super.action_fulou(...a); }
    action_gang(...a) { this._ctx = decisionCtx(this, this._msg); return super.action_gang(...a); }
  };
}

// 상대 AI: Miai가 판단하고, 실패하면 kobalab AI 판단으로 대체하며 그 사실을 기록한다.
export function makeMiaiPlayer(Majiang, MajiangAI, engine, log) {
  return class MiaiPlayer extends withCtxCapture(MajiangAI) {
    constructor() { super(); this.stats = { miai: 0, fallback: 0, second: 0 }; this.source = "miai"; }
    action(msg, cb0) {
      const callback = cb0 || (() => {});
      let kob, got = false;
      super.action(msg, (r) => { kob = r; got = true; });
      if (msg.kaiju) this.conv = new Converter(Majiang, msg.kaiju.id);
      const events = this.conv.convert(msg);
      const ctx = this._ctx;
      const seat = this.conv.seat;
      if (!ctx) { engine.feed(seat, events).catch(() => {}); return callback(kob); }
      engine.feed(seat, events).then((res) => {
        if (res.skipped) throw new Error("세션 재동기화 대기");
        if (!res.acted) { if (ctx.kind === "dapai") { this.source = "miai"; return callback(kob && kob.daopai ? kob : undefined); } throw new Error("Miai가 판단하지 않음"); }
        const out = chooseLegal(this, res, ctx);
        if (out.error) { const e = new Error(out.error); e.detail = { ctx, reply: res.reply, hand: this.shoupai.toString(), neng_rong: this._neng_rong }; throw e; }
        if (out.rank) { this.stats.second++; log && log({ seat, id: this.conv.id, second: true, error: `1순위 불가(${out.firstError}) → ${out.rank + 1}순위 ${out.label}` }); }
        this.stats.miai++; this.source = "miai";
        callback(out.reply === null ? (kob && kob.daopai ? kob : undefined) : out.reply);
      }).catch((e) => {
        this.stats.fallback++; this.source = "kobalab";
        log && log({ seat, id: this.conv.id, error: String(e.message || e), msg: Object.keys(msg)[0], detail: e.detail });
        callback(kob);
      });
    }
  };
}

// 사용자 추천: 사용자 시점 메시지를 Miai 세션에 넣고, 판단 지점이면 추천을 돌려준다.
export class Advisor {
  constructor(Majiang, engine, onAdvice, log) { this.M = Majiang; this.engine = engine; this.onAdvice = onAdvice; this.log = log; this.seq = 0; this.ok = true; }
  observe(player, msg, pendingId = 0, ctxIn = undefined) {
    if (msg.kaiju) this.conv = new Converter(this.M, msg.kaiju.id);
    if (!this.conv) return;
    this.pendingId = pendingId;
    const seq = ++this.seq, events = this.conv.convert(msg), ctx = ctxIn !== undefined ? ctxIn : player._ctx;
    this.engine.feed(this.conv.seat, events, { priority: true, outcome: !!ctx && (ctx.kind === "zimo" || ctx.kind === "fulou") }).then((res) => {
      if (!ctx) return;
      if (res.skipped) throw new Error("세션 재동기화 대기");
      if (!res.acted) { if (ctx.kind === "dapai") return this.onAdvice(seq, { kind: "none" }, res); throw new Error("Miai가 판단하지 않음"); }
      const out = chooseLegal(player, res, ctx);
      if (out.error) { const e = new Error(out.error); e.detail = { ctx, reply: res.reply, hand: player.shoupai.toString(), neng_rong: player._neng_rong }; throw e; }
      this.ok = true;
      if (out.rank) this.log && this.log({ seat: this.conv.seat, advisor: true, second: true, error: `1순위 불가(${out.firstError}) → ${out.rank + 1}순위 ${out.label}` });
      const adv = toAdvice(out.reply, out.rank ? { reply: res.top_k[out.rank].mjai } : res); if (adv) adv.rank = out.rank;
      if (res.wins) res.win = res.wins[out.rank || 0];
      this.onAdvice(seq, adv, res);
    }).catch((e) => { this.ok = false; this.log && this.log({ seat: this.conv.seat, advisor: true, error: String(e.message || e), detail: e.detail }); this.onAdvice(seq, null, null); });
    return seq;
  }
}

export function toAdvice(reply, res) {
  const t = res.reply.type;
  if (!reply) return { kind: "none" };
  if (reply.dapai) {
    const p = reply.dapai.replace(/[_*]/g, ""), tg = reply.dapai.includes("_");
    return { kind: reply.dapai.endsWith("*") ? "lizhi" : "dapai", p, tsumogiri: tg };
  }
  if (reply.hule) return { kind: "hule" };
  if (reply.daopai) return { kind: "pingju" };
  if (reply.gang) return { kind: "gang", m: reply.gang };
  if (reply.fulou) return { kind: t === "daiminkan" ? "daiminkan" : t, m: reply.fulou };
  return null;
}
export { k2m };
