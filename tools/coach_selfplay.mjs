// 실제 대국(Miai 4명)에서 나온 모든 추천·선택 문장을 화면 코드와 별개의 방식으로 다시 계산해 대조한다.
// 사용: deno run --allow-read --allow-write --deny-net tools/coach_selfplay.mjs <판수> <모델경로> [문장 저장 경로] [제한 시간(초)]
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
const DEV_MAX = 15, LIMIT = +(Deno.args[3] || 0); // LIMIT초가 지나면 그때까지의 결과로 끝낸다
const T34 = [..."mps"].flatMap((s) => [..."123456789"].map((n) => s + n)).concat([..."1234567"].map((n) => "z" + n));
const top1 = []; let sides = 0, devs = 0, waitsN = 0, riichiCan = 0, damaRec = 0; const chips = {}, texts = {}, states = {}, ex = {}; let checked = 0, decisions = 0, marks = 0, shapes = 0, noText = 0; const all = new Set(), heads = new Set(), tones = {};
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
  dirs(tx) { const m = tx.match(/((?:왼쪽|맞은편|오른쪽)·(?:왼쪽|맞은편|오른쪽)|(?:왼쪽|맞은편|오른쪽)(?= 상대))/); return m ? m[1].split("·").map((d) => (this._menfeng + { 오른쪽: 1, 맞은편: 2, 왼쪽: 3 }[d]) % 4) : tx.includes("세 상대") ? [1, 2, 3].map((d) => (this._menfeng + d) % 4) : []; }
  has(p) { return this.tilesNow().filter((q) => q === p).length; }
  tilesNow() { let s = "", o = []; for (const c of this.shoupai.toString().split(",")[0]) { if (/[mpsz]/.test(c)) s = c; else if (/\d/.test(c)) o.push(b5(s + c)); } return o; }
  // 현물 여부를 버림 기록에서 따로 계산
  safe(l, p) { const i = this.log.findIndex((d) => d.l === l && d.p.includes("*")); return this.log.some((d, j) => b5(d.p) === b5(p) && (d.l === l || (i >= 0 && j > i))); }
  // 스지·벽을 버림 기록과 보이는 패에서 따로 계산: 이 패를 끝으로 하는 양면마다 막혔는지. 선언패만 근거면 decl
  sj(l, p) { if (p[0] === "z") return null; const n = +b5(p)[1], s = p[0], md = this._model, seen = []; for (const h of md.he) h._pai.forEach((q) => { if (!/[+=-]$/.test(q)) seen.push(b5(q)); }); md.shoupai.forEach((v) => v._fulou.forEach((m) => m.match(/\d/g).forEach((k) => seen.push(b5(m[0] + k))))); md.shan.baopai.forEach((q) => seen.push(b5(q))); seen.push(...this.tilesNow());
    const four = (k) => seen.filter((q) => q === s + k).length === 4, res = []; for (const lo of [n - 2, n + 1]) { const hi = lo + 1; if (lo < 2 || hi > 8) continue; const end = lo > n ? hi + 1 : lo - 1; const own = this.log.filter((q) => q.l === l), i = own.findIndex((q) => b5(q.p) === s + end); res.push(this.safe(l, s + end) ? (i >= 0 && own[i].p.includes("*") ? "decl" : "suji") : four(lo) || four(hi) ? "wall" : "open"); }
    return res; }
  count(p) { return this.memo["c" + p] || (this.memo["c" + p] = this.countRaw(p)); }
  countRaw(p) { if (!this.shoupai.get_dapai().some((q) => q.slice(0, 2) === p)) p = p[0] + "0"; const sp = this.shoupai.clone().dapai(p), x = U.xiangting(sp), md = this._model, all = []; // 유효패를 문자열 손패로 다시 세기
    for (const h of md.he) h._pai.forEach((q) => { if (!/[+=-]$/.test(q)) all.push(b5(q)); }); md.shoupai.forEach((s) => s._fulou.forEach((m) => m.match(/\d/g).forEach((n) => all.push(b5(m[0] + n))))); md.shan.baopai.forEach((q) => all.push(b5(q)));
    let s = ""; for (const c of this.shoupai.toString().split(",")[0]) { if (/[mpsz]/.test(c)) s = c; else if (/\d/.test(c)) all.push(b5(s + c)); }
    let n = 0; for (const t of T34) { const left = 4 - all.filter((q) => q === t).length; if (left <= 0) continue; const c = sp.clone().zimo(t); if (U.xiangting(c) < x) n += left; } return { x, n }; }
  // 보이는 패를 화면 코드와 따로 센다. 울려서 가져간 버림패는 후로에서만 센다.
  seenOf(t) { if (!this.memo.seen) { const o = (this.memo.seen = {}); for (const q of T34) o[q] = this.seenRaw(q); } return this.memo.seen[t]; }
  seenRaw(t) { const md = this._model, all = [...this.tilesNow()]; for (const h of md.he) h._pai.forEach((q) => { if (!/[+=-]$/.test(q)) all.push(b5(q)); }); md.shoupai.forEach((v) => v._fulou.forEach((m) => m.match(/\d/g).forEach((k) => all.push(b5(m[0] + k))))); md.shan.baopai.forEach((q) => all.push(b5(q))); return all.filter((q) => q === t).length; }
  // p를 버리고 t를 뽑은 뒤의 최선 [샹텐, 유효패]: 모든 패를 하나씩 넣어 보는 방식으로 다시 계산
  after2(p, t) { const z = this.shoupai.clone().dapai(p).zimo(t); let x = 99, u = 0; for (const d of new Set(z.get_dapai().map((q) => q.slice(0, 2)))) { const b = z.clone().dapai(d), y = U.xiangting(b); if (y > x) continue; let n = 0; for (const q of T34) { const l = 4 - this.seenOf(q) - (q === t ? 1 : 0); if (l > 0 && U.xiangting(b.clone().zimo(q)) < y) n += l; } if (y < x || n > u) { x = y; u = n; } } return [x, u]; }
  checkSide(a, c, sel, fail) {
    const v = c.side; if (!v) return; sides++;
    if (v.type === "wait") {
      waitsN++; const p = sel || a.rec.p, sp = this.shoupai.clone().dapai(p), md = this._model; let n = 0;
      for (const t of T34) { const w = v.waits.find((q) => q.p === t), is = this.tilesNow().filter((q) => q === t).length < 4 + (b5(p) === t ? 1 : 0) && U.xiangting(sp.clone().zimo(t)) < 0; if (is !== !!w) fail("대기판 패 " + t); if (!w) continue; if (w.n !== Math.max(0, 4 - this.seenOf(t))) fail("대기판 장수 " + t); n += w.n; if (w.no === Majiang.Game.allow_hule(rule, sp, t + "=", md.zhuangfeng, this._menfeng, false, true)) fail("대기판 역 " + t); }
      const fr = v.waits.some((w) => w.p === b5(p) || this.log.some((d) => d.l === this._menfeng && b5(d.p) === w.p)); if (fr !== v.furiten) fail("대기판 후리텐"); if (n && !v.head.includes(`${n}장`)) fail("대기판 합계"); return;
    }
    const [x, y] = v.rows.map((q) => q.p); if (x !== a.rec.p || a.threats.length) fail("비교판 대상"); if (sel && sel !== x && y !== sel) fail("비교판 선택"); const X = this.count(x), Y = this.count(y); if (X.x !== Y.x) fail("비교판 샹텐");
    if (/^둘 다/.test(v.head) ? X.n !== Y.n || !v.head.includes(`${X.x}샹텐`) || !v.head.includes(`${X.n}장`) : !v.head.includes(`${X.n}장`) || !v.head.includes(`${Y.n}장`)) fail("비교판 유효패");
    if (devs < DEV_MAX && Math.random() < 0.08) { devs++; for (const [kept, cut, row] of [[x, y, v.rows[0]], [y, x, v.rows[1]]]) { const k = b5(kept), near = T34.filter((t) => t[0] === k[0] && (k[0] === "z" ? t === k : Math.abs(t[1] - k[1]) <= 2)), got = []; let n = 0; for (const t of near) { const l = 4 - this.seenOf(t); if (l <= 0) continue; const A = this.after2(cut, t), B = this.after2(kept, t); if (A[0] < B[0] || (A[0] === B[0] && A[1] >= B[1] + 3)) { got.push(t); n += l; } } if (got.join() !== row.tiles.join() || n !== row.n) fail(`발전패 ${kept} ${got}/${n} 화면 ${row.tiles}/${row.n}`); } }
  }
  check(ctx, adv, res) {
    this.memo = {}; // 판단 한 번 동안만 다시 쓴다
    if (ctx.kind === "dapai" || ctx.kind === "gang") { const c = this.coach.callText(this, adv, ctx.o); this.tally(c, { call: 1 }); return; }
    if (!ctx.o.dapai || !ctx.o.dapai.length || this.shoupai.lizhi) return;
    if (adv.kind === "dapai" || adv.kind === "lizhi") top1.push(res.top_k[0].prob);
    decisions++; const t0 = performance.now(), a = this.coach.onAdvice(this, ctx.o.dapai, adv, res, rule, ctx.o.lizhi); const card = this.coach.card(a, null); ms.push(performance.now() - t0);
    states[card.info || "(없음)"] = (states[card.info || "(없음)"] || 0) + 1; if (!res.danger) bad.push("예측 없음");
    const md = this._model, rl = [0, 1, 2, 3].filter((l) => l !== this._menfeng && md.shoupai[l].lizhi), R = a.rec && this.count(a.rec.p);
    const show = (sel, lz) => {
      const c = this.coach.card(a, sel, lz), p = sel || (a.rec && a.rec.p), tx = c.l2 + " / " + c.l3; this.tally(c, {}); tones[c.tone] = (tones[c.tone] || 0) + 1; if (!p) return; if (!a.rec) { if (/추천$/.test(c.title) && sel) bad.push("추천 아닌 패를 추천으로 표시: " + c.title); return; }
      checked++; const F = this.count(p), fail = (w) => bad.push(`${w}: [${c.title}] "${tx}" ${this.shoupai} 추천${adv.p} 선택${sel} ${JSON.stringify(F)} ${JSON.stringify(R)}`);
      const thr = [...rl, ...a.open], safeAll = thr.length > 0 && thr.every((l) => this.safe(l, p)), hand = this.tilesNow();
      if (c.head !== (F.x <= 0 ? "텐파이" : F.x + "샹텐")) fail("샹텐");
      const rk = a.cand[p].risk, chip = !thr.length ? "" : rk >= COACH.riskHigh ? "위험" : rk >= COACH.riskSome ? "주의" : safeAll ? "현물" : null; if (chip !== null && c.risk !== chip) fail("표지 " + chip); chips[c.risk || "-"] = (chips[c.risk || "-"] || 0) + 1;
      const me = this._menfeng, raw = res.danger[p[1] === "0" ? 34 + "mps".indexOf(p[0]) : T34.indexOf(p)], want = [1, 2, 3].reduce((t, d) => t + (this.safe((me + d) % 4, p) ? 0 : raw[d - 1]), 0); if (Math.abs(want - rk) > 1e-9) fail("위험 합산");
      const left = thr.filter((l) => !this.safe(l, p)), rd = left.map((l) => this.sj(l, p)); const closed = rd.length > 0 && rd.every((v) => v && !v.includes("open"));
      if (c.risk === "스지" && !(closed && rd.every((v) => v.includes("suji") && !v.includes("decl")))) fail("스지 표지"); if (c.risk === "벽" && !(closed && rd.every((v) => v.every((x) => x === "wall")))) fail("벽 표지"); if (chip === null && !c.risk && closed && rd.every((v) => !v.includes("decl")) && new Set(rd.map((v) => v.includes("suji"))).size === 1) fail("스지 누락");
      if (/양면은 아니어도|모두 양면은 피해요|양면으로는 .* 수 없어요|벽이어도/.test(tx) && !closed) fail("양면 차단"); if (/선언패/.test(tx) && !rd.some((v) => v && v.includes("decl"))) fail("선언패"); if (/쪽만 스지/.test(tx) && !(rd.length === 1 && rd[0].includes("open") && rd[0].length === 2)) fail("반쪽 스지");
      { const q = tx.match(/(\d)·(\d)([만통삭]) 양면에/); if (q) { const nn = +b5(p)[1], ok = "mps"["만통삭".indexOf(q[3])] === p[0] && (+q[2] === nn - 1 || +q[1] === nn + 1); if (!ok || !rd[0].includes("open")) fail("열린 양면"); } } if (/양쪽 양면에 모두/.test(tx) && rd[0].join() !== "open,open") fail("양쪽 열림");
      if (safeAll && rk >= COACH.riskSome && a.rec && !/주의가 필요해요|[은는] 주의해요/.test(tx) && adv.kind !== "lizhi") fail("주의할 상대 누락"); const cv = tx.match(/([가-힣 ]+)에겐 현물 · ([가-힣]+)[은는] 주의해요/), nm = (v) => v.trim() === "두 명" ? thr : v === "나머지" ? [1, 2, 3].map((d) => (me + d) % 4).filter((l) => !thr.includes(l)) : [(me + { 오른쪽: 1, 맞은편: 2, 왼쪽: 3 }[v.trim()]) % 4]; if (cv && (cv[1].trim() === "두 명" && thr.length !== 2 || cv[2] === "나머지" && thr.length !== 1)) fail("인원"); if (cv && !(nm(cv[1]).every((l) => thr.includes(l) && this.safe(l, p)) && nm(cv[1]).length === thr.length)) fail("누구의 현물인지");
      if (cv || /주의가 필요해요/.test(tx)) { const ls = cv ? nm(cv[2]) : this.dirs(tx.split(" / ").find((v) => /주의가/.test(v))); if (!ls.length || ls.some((l) => thr.includes(l)) || ls.reduce((s, l) => s + (this.safe(l, p) ? 0 : raw[(l - me + 4) % 4 - 1]), 0) < COACH.riskSome * 0.66) fail("다른 상대 주의"); }
      if (/스지일 뿐/.test(tx) && !(closed && this.dirs(c.l3).every((l) => left.includes(l)))) fail("일부 스지"); if (c.mark === "suji" && !(c.river || []).length) fail("스지 강조");
      if (!thr.length && c.info) fail("위협 없는 공수 상태"); if (c.info === "수비 우선" && !rl.length && !a.open.length) fail("위협 없는 수비");
      for (const s of [c.l2, c.l3]) { // 현물 문장: 이름 붙은 상대마다 따로 확인
        if (/에겐 현물 · /.test(s)) continue; // 아래에서 따로 확인
        const ls = this.dirs(s); if (/현물/.test(s) && ls.length) { const neg = /아니에요/.test(s), t = /현물은 /.test(s) ? adv.p : p; for (const l of ls) if (this.safe(l, t) === neg) fail("현물"); }
        if (/이미 버린/.test(s) && !this.log.some((d) => d.l === ls[0] && b5(d.p) === b5(p))) fail("이미 버린"); if (/통과된/.test(s)) { const l = (this._menfeng + { 오른쪽: 1, 맞은편: 2, 왼쪽: 3 }[s.split(" ")[0]]) % 4; const q = s.match(/통과된 ([\d·]+)([만통삭])의 스지/), ts = q ? q[1].split("·").map((n) => "mps"["만통삭".indexOf(q[2])] + n) : [p]; if (!md.shoupai[l].lizhi || ts.some((t) => !this.safe(l, t)) || ts.every((t) => this.log.some((d) => d.l === l && b5(d.p) === b5(t)))) fail("통과"); }
      }
      if (c.river && c.link) fail("강조 중복");
      for (const m of c.river || []) { const q = md.he[m.l]._pai[m.i]; if (!q || (c.mark === "suji" ? q[0] !== p[0] || Math.abs(b5(q)[1] - b5(p)[1]) !== 3 : (!adv.p || b5(q) !== b5(adv.p)) && b5(q) !== b5(p))) fail("버림패 위치 " + q); marks++; }
      for (const q of c.link || []) if (hand.filter((v) => v === q).length < 1) fail("연결패");
      let m; const cmp = !!c.compare;
      if (m = c.l2.match(/(\d)·(\d)(?:·(\d))?([만통삭]) (묶음|양면)이 깨져요/)) { const s = "mps"["만통삭".indexOf(m[4])], ns = [m[1], m[2], m[3]].filter(Boolean); if (!ns.every((n) => hand.includes(s + n)) || !ns.includes(b5(p)[1]) || F.x <= R.x) fail("묶음 깨짐"); shapes++; }
      if (/세 장 묶음이 깨져요/.test(tx) && hand.filter((v) => v === b5(p)).length < 3) fail("세 장"); if (/두 장 짝이 깨져요/.test(tx) && hand.filter((v) => v === b5(p)).length !== 2) fail("짝");
      if (c.pics && !c.pics[1].length) { const all = JSON.stringify(c.pics[0][0]); if (!/네 장이 모두 보여요/.test(c.l2)) fail("벽 그림 " + all); } else if (c.pics) { const [h, w] = c.pics, sp = this.shoupai.clone().dapai(p); shapes++; if (!h.every((q) => hand.includes(q))) fail("양면 손패"); for (const q of w) if (U.xiangting(sp.clone().zimo(q)) !== F.x - 1) fail("양면 대기"); }
      if (m = tx.match(/(\d+)장 적어요/)) { if (R.n - F.n !== +m[1] || R.x !== F.x) fail("적음"); } if (m = tx.match(/(?:유효패|대기패)는 (\d+)장 더 많/)) { if (F.n - R.n !== +m[1] || R.x !== F.x) fail("많음"); }
      if (/샹텐·.*같아요/.test(tx) && (R.n !== F.n || R.x !== F.x)) fail("같음"); if (/텐파이가 (깨져요|안 돼요)/.test(tx) && !(R.x === 0 && F.x > 0)) fail("텐파이 이탈");
      if ((m = tx.match(/(\d)샹텐으로 (한|두|세|네) 단계 멀어/)) && !(F.x === +m[1] && F.x - R.x === " 한두세네".indexOf(m[2]))) fail("멀어짐");
      if ((m = c.l2.match(/(\d+)장 대기/)) && !(F.x === 0 && F.n === +m[1])) fail("대기 장수"); if ((m = tx.match(/유효패 \d+종 (\d+)장으로 가장/)) && !(F.n === +m[1] && Object.keys(a.cand).every((q) => { const v = this.count(q); return v.x !== F.x || v.n <= F.n; }))) fail("최대 유효패");
      if ((m = tx.match(/텐파이까지 (한|두|세|네|다섯|여섯) 단계/)) && F.x !== ["", "한", "두", "세", "네", "다섯", "여섯"].indexOf(m[1])) fail("단계");
      if (m = c.l3.match(/^(.+?)[이가] (와도 진전이 없어요|나와도 화료할 수 없어요)$/)) { const ts = m[1].split(" ").flatMap((g) => { const q = g.match(/^([\d·]+)([만통삭])$/); return q ? q[1].split("·").map((n) => "mps"["만통삭".indexOf(q[2])] + n) : g.split("·").flatMap((h) => { const v = h.match(/^(\d)([만통삭])$/); return v ? ["mps"["만통삭".indexOf(v[2])] + v[1]] : ["z" + " 동남서북백발중".indexOf(h)]; }); }); for (const q of ts) { if (U.xiangting(this.shoupai.clone().dapai(p).zimo(q)) < F.x) fail("진전 있음 " + q); if (!(U.xiangting(this.shoupai.clone().dapai(adv.p).zimo(q)) < R.x)) fail("추천도 진전 없음 " + q); } }
      if (m = tx.match(/(\d)·(\d)([만통삭]) (변짱|간짱)을 풀어요 \/ (?:변짱|간짱)은 (\d)/)) { const s = "mps"["만통삭".indexOf(m[3])]; if (!hand.includes(s + m[1]) || !hand.includes(s + m[2]) || (m[4] === "간짱" ? +m[2] - m[1] !== 2 || +m[5] !== +m[1] + 1 : m[1] + m[2] + m[5] !== "123" && m[1] + m[2] + m[5] !== "897")) fail("변짱·간짱"); }
      if (/후리텐이 (돼서|아니라)|후리텐이라 론도/.test(tx) && F.x !== 0) fail("후리텐 비교");
      if (/(텐파이를|1샹텐을) 지/.test(tx) && F.x !== a.minX) fail("유지");
      const rest = hand.slice(); rest.splice(rest.indexOf(b5(p)), 1); const mel = this.shoupai._fulou.flatMap((f) => f.match(/\d/g).map((n) => b5(f[0] + n)));
      if (/이어지는 패가 없|한 장뿐인/.test(tx) && rest.some((q) => q[0] === p[0] && (p[0] === "z" ? q === p : Math.abs(q[1] - b5(p)[1]) <= 2))) fail("외톨이");
      if (/2~8/.test(tx) && [...rest, ...mel].some((q) => q[0] === "z" || /[19]/.test(q[1]))) fail("탕야오"); if ((m = tx.match(/(.)과 자패가 (\d+)장/)) && [...rest, ...mel].filter((q) => q[0] === "z" || "만통삭"["mps".indexOf(q[0])] === m[1]).length !== +m[2]) fail("혼일색");
      const dn = (q) => md.shan.baopai.filter((b) => { b = b5(b); const n = +b[1]; return b5(q) === b[0] + (b[0] === "z" ? [0, 2, 3, 4, 1, 6, 7, 5][n] : n % 9 + 1); }).length + (q[1] === "0" ? 1 : 0);
      if (/도라[를도] 버리게/.test(tx) && !(dn(p) > dn(adv.p))) fail("도라 버림"); if (/도라를 버리지 않고/.test(tx) && dn(p)) fail("도라 유지"); if (/대신 도라를 지켜요/.test(tx) && !(dn(p) < dn(adv.p))) fail("도라 지킴");
      if (/방총 위험[이도] 더? ?높/.test(tx) && !(a.cand[p].risk > a.rec.risk) || /방총 위험은 더 낮/.test(tx) && !(a.cand[p].risk < a.rec.risk)) fail("위험 비교");
      this.checkSide(a, c, sel, fail); { // 7단계 문장
        const nmT = (v) => { const m = v.match(/^(\d)([만통삭])$/); return m ? "mps"["만통삭".indexOf(m[2])] + m[1] : "z" + " 동남서북백발중".indexOf(v); }, T = "(\\d[만통삭]|[동남서북백발중])"; let q;
        if ((q = c.l2.match(new RegExp(`^${T}[과와] 샹텐`))) && ((q = this.count(nmT(q[1]))), q.x !== F.x || q.n !== F.n)) fail("비교 같음");
        if ((q = c.l2.match(new RegExp(`^${T} 버리기보다 유효패가 (\\d+)장`))) && F.n - this.count(nmT(q[1])).n !== +q[2]) fail("비교 많음"); if ((q = c.l2.match(new RegExp(`^유효패는 ${T} 버리기가 (\\d+)장`))) && this.count(nmT(q[1])).n - F.n !== +q[2]) fail("비교 적음");
        if (q = c.l3.match(new RegExp(`^${T} 버리면 (.+)을 놓쳐요`))) { const o = nmT(q[1]), has = (v) => (this.shoupai.get_dapai().some((w) => w.slice(0, 2) === v) ? v : v[0] + "0"); for (const g of q[2].split(" ").flatMap((v) => { const m = v.match(/^([\d·]+)([만통삭])$/); return m ? m[1].split("·").map((n) => n + m[2]) : v.split("·"); })) if (U.xiangting(this.shoupai.clone().dapai(has(o)).zimo(nmT(g))) < F.x || !(U.xiangting(this.shoupai.clone().dapai(p).zimo(nmT(g))) < F.x)) fail("놓치는 패"); }
        const notes = [c.l3, ...((c.side && c.side.notes) || [])]; for (const s of notes) {
          if ((q = s.match(new RegExp(`2판인 ${T}[을를] 쥐어 퐁을`))) && (this.seenOf(nmT(q[1])) < 2 || !hand.includes(nmT(q[1])))) fail("퐁 차단"); if ((q = s.match(new RegExp(`^${T}[은는] 이제 아무도`))) && this.seenOf(nmT(q[1])) < 3) fail("퐁 불가"); if (/지금 .*퐁하면 2판/.test(s) && this.seenOf(b5(p)) > 2) fail("퐁 가능");
          if ((q = s.match(new RegExp(`^안 보이는 패는 ${T}[이가] (\\d+)장 많`))) && c.side && 4 - this.seenOf(nmT(q[1])) - Math.min(...c.side.rows.map((v) => 4 - this.seenOf(b5(v.p)))) !== +q[2]) fail("자패 장수");
          if ((q = s.match(new RegExp(`^${T}이 (세|네) 장 보여`))) && this.seenOf(nmT(q[1])) !== (q[2] === "세" ? 3 : 4)) fail("보이는 장수"); if (/2판/.test(s) && !/친에게|친이/.test(s) && this._model.zhuangfeng === 0) fail("동장에서 친이 아닌 더블"); if (/탕야오가 보여요/.test(s) && [...hand.filter((v, i) => i !== hand.indexOf(b5(p))), ...this.shoupai._fulou.flatMap((f) => f.match(/\d/g).map((n) => b5(f[0] + n)))].some((v) => v[0] === "z" || /[19]/.test(v[1]))) fail("탕야오 비교"); }
        if (F.x === 0 && adv.kind !== "lizhi" && !sel && c.l3) { const sp = this.shoupai.clone().dapai(p), ts = T34.filter((t) => this.seenOf(t) - (b5(p) === t ? 1 : 0) < 4 && U.xiangting(sp.clone().zimo(t)) < 0), ron = ts.filter((t) => Majiang.Game.allow_hule(rule, sp, t + "=", md.zhuangfeng, this._menfeng, false, true)); if (/^역이 없어 쯔모로만|^론할 역이 없/.test(c.l3) && ron.length) fail("역 없음"); if (/로 론할 수 있어요$/.test(c.l3) && ron.length !== ts.length) fail("역 있음"); if (/^리치 없이/.test(c.l3) && !(ctx.o.lizhi || []).some((d) => d.slice(0, 2) === p)) fail("리치 가능"); }
      }
      if (!cmp && c.tone !== "rec") fail("추천 색"); if (c.tone === "bad" && !(thr.length && a.cand[p].risk >= COACH.riskHigh)) fail("빨강 근거"); if (c.tone === "warn" && /대신|더 많|더 가까/.test(tx)) fail("노랑인데 장점 있음");
      if (c.tone === "warn" && !(F.x === 0 && /후리텐/.test(tx)) && R.x === F.x && R.n <= F.n && dn(p) <= dn(adv.p) && !(a.cand[p].risk > a.rec.risk) && a.rec.safeFor.every((l) => this.safe(l, p))) fail("노랑 근거 없음");
    };
    if ((ctx.o.lizhi || []).length) { riichiCan++; if (adv.kind === "dapai" && ctx.o.lizhi.some((d) => d.slice(0, 2) === adv.p)) damaRec++; }
    show(null, adv.kind === "lizhi"); for (const p of Object.keys(a.cand)) show(p, false);
  }
  tally(c, e) { for (const [w, tx] of [["1", c.title], ["2", c.l2], ["3", c.l3]]) { if (!tx) { if (w !== "3") noText++; continue; } all.add(w + "|" + tx + (c.pics && w === "2" ? "|pics" : "")); const k = w + " " + tx.replace(/\d+장/g, "N장").replace(/[\d·]+[만통삭]( [동남서북백발중·]+)?/g, "X"); texts[k] = (texts[k] || 0) + 1; if (!ex[k]) ex[k] = w + " " + tx; } heads.add([c.title, c.info, c.info && (c.river || /리치/.test(c.title)) ? "" : c.head, c.risk].join("|")); }
}
for (let g = 0; g < N; g++) await new Promise((done) => { const game = new Majiang.Game([new Me(), new Miai(), new Miai(), new Miai()], (pp) => { console.log(`판 ${g + 1} 국 ${pp.log.length} 점수 ${pp.defen.join("/")}`); done(); }, rule); game.speed = 0; game.kaiju(); if (LIMIT) setTimeout(() => { game.stop(); done(); }, Math.max(0, LIMIT * 1000 - performance.now())); });
const avg = (v) => +(v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)).toFixed(1);
console.log(JSON.stringify({ decisions, checked, mismatches: bad.length, kinds: bad.reduce((o, v) => { const k = v.split(":")[0].replace(/ [mpsz]\d.*/, ""); o[k] = (o[k] || 0) + 1; return o; }, {}), sample: [...bad.filter((v) => /^예외/.test(v)).slice(0, 3), ...bad.slice(0, 5)], errors, noText, marks, shapes, sides, devs, waitsN, riichiCan, damaRec, top1: { n: top1.length, over99: top1.filter((v) => v >= 0.99).length, over90: top1.filter((v) => v >= 0.9).length, under70: top1.filter((v) => v < 0.7).length }, tones, chips, coachMs: avg(ms), coachMsMax: +Math.max(...ms).toFixed(1), inferOff: avg(cost.off), inferOn: avg(cost.on), states }, null, 1));
for (const [k, n] of Object.entries(texts).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(6), ex[k]);
if (Deno.args[2]) await Deno.writeTextFile(Deno.args[2], JSON.stringify({ lines: [...all], heads: [...heads] }));
if (bad.length) Deno.exit(1);
