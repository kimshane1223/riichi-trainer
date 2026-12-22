// 리치마작 연습 — 1단계: kobalab 엔진 + 2D 마작탁 + 사람 1명/AI 3명
import { WIND, SAY, yaku, pingju, limitName } from "./ko.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const REL_NAME = ["나", "하가", "대면", "상가"];

// ---------- 화면 맞춤 ----------
function fit() {
  const f = $("frame"), cs = getComputedStyle(f);
  const w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  stage.style.transform = `scale(${Math.min(w / 1000, h / 470)})`;
}
addEventListener("resize", fit); addEventListener("orientationchange", () => setTimeout(fit, 200)); fit();

// ---------- 패 그리기 ----------
const SUIT = { m: "Man", p: "Pin", s: "Sou" }, HON = ["", "Ton", "Nan", "Shaa", "Pei", "Haku", "Hatsu", "Chun"];
const file = (p) => p[0] === "z" ? HON[+p[1]] : SUIT[p[0]] + (p[1] === "0" ? "5-Dora" : p[1]);
function tile(p, cls = "") {
  const d = document.createElement("div");
  d.className = "t " + cls;
  if (p === "_" || !p) d.classList.add("back");
  else { const i = document.createElement("img"); i.src = `tiles/${file(p)}.svg`; i.alt = p; i.draggable = false; d.append(i); d.dataset.p = p; if (p === "z5") d.classList.add("haku"); }
  return d;
}
const el = (cls, kids = []) => { const d = document.createElement("div"); d.className = cls; d.append(...kids); return d; };

// 후로 (kobalab 표기: m1-23 치, m555= 퐁, m5555+ 명깡, m555=5 가깡, m5555 안깡)
function meld(m) {
  const s = m[0], nn = m.match(/\d/g), d = (m.match(/[+=-]/) || [])[0];
  const box = el("meld");
  if (m.replace(/0/g, "5").match(/^[mpsz](\d)\1\1\1$/)) { box.append(tile("_"), tile(s + nn[2]), tile(s + nn[3]), tile("_")); return box; }
  if (m.replace(/0/g, "5").match(/^[mpsz](\d)\1\1/)) {
    const jia = /[+=-]\d$/.test(m);
    const side = el("row", jia ? [] : [tile(s + nn[nn.length - 1], "side")]);
    if (jia) { const st = el("", [tile(s + nn[nn.length - 1], "side"), tile(s + nn[nn.length - 2], "side")]); st.style.display = "flex"; st.style.flexDirection = "column-reverse"; side.append(st); }
    const first = tile(s + nn[0]);
    const mids = (!jia && nn.length === 4 ? nn.slice(1, 3) : nn.slice(1, 2)).map((n) => tile(s + n));
    if (d === "+") box.append(first, ...mids, side);
    else if (d === "=") box.append(first, side, ...mids);
    else box.append(side, first, ...mids);
    return box;
  }
  const called = m.match(/\d(?=-)/)[0], rest = m.match(/\d(?!-)/g);
  box.append(tile(s + called, "side"), tile(s + rest[0]), tile(s + rest[1]));
  return box;
}
const melds = (list) => el("melds", list.slice().reverse().map(meld).reverse());

// 손패 분해 (빨간 5는 0)
function handTiles(sp) {
  const out = [];
  for (const s of ["m", "p", "s", "z"]) {
    const b = sp._bingpai[s];
    for (let n = 1; n < b.length; n++) {
      let c = b[n]; if (!c) continue;
      if (s !== "z" && n === 5) { for (let i = 0; i < b[0]; i++) out.push(s + "0"); c -= b[0]; }
      for (let i = 0; i < c; i++) out.push(s + n);
    }
  }
  let zimo = null;
  if (sp._zimo && sp._zimo.length <= 2) { const i = out.lastIndexOf(sp._zimo); if (i >= 0) { out.splice(i, 1); zimo = sp._zimo; } }
  return { tiles: out, zimo };
}

// 버림패: 6장씩, 셋째 줄부터는 계속 이어짐. 리치 선언패는 가로.
function pond(he, highlightLast) {
  const rows = [el("row"), el("row"), el("row")];
  let rotateNext = false;
  he._pai.forEach((p, i) => {
    const gone = /[+=-]$/.test(p), riichi = p.includes("*");
    let side = false;
    if (riichi || rotateNext) { if (gone) rotateNext = true; else { side = true; rotateNext = false; } if (riichi && gone) rotateNext = true; }
    const t = tile(p.slice(0, 2), (side ? "side " : "") + (gone ? "gone " : "") + (highlightLast && i === he._pai.length - 1 ? "last" : ""));
    rows[Math.min(2, Math.floor(i / 6))].append(t);
  });
  return el("pond", rows);
}

// ---------- 좌석 배치 (자기 방향 → 회전) ----------
const POND_POS = [[428, 284, 0], [574, 282, -90], [572, 136, 180], [426, 138, 90]];
const HAND_POS = [null, [962, 333, -90], [623, 32, 180], [38, 87, 90]];
const place = (node, [x, y, r]) => { node.classList.add("seat"); node.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`; return node; };

// ---------- 사람 플레이어 ----------
class Human extends Majiang.Player {
  constructor() { super(); this.pending = null; this.sel = null; this.mode = "normal"; }
  reply(r) { const cb = this.pending?.cb; this.pending = null; this.sel = null; this.mode = "normal"; clearUI(); if (cb) cb(r); render(); }
  action(msg, callback) { this._cbNow = callback; super.action(msg, callback); }
  wait(kind, data) { this.pending = { kind, cb: this._callback, id: ++pendingSeq, ...data }; render(); }
  action_kaiju() { this._callback(); }
  action_qipai() { this._callback(); }
  action_zimo(zimo, gangzimo) {
    if (zimo.l !== this._menfeng) return this._callback();
    const sp = this.shoupai;
    const o = { hule: this.allow_hule(sp, null, gangzimo), pingju: this.allow_pingju(sp), gang: this.get_gang_mianzi(sp) };
    if (sp.lizhi) {
      if (!o.hule && !o.gang.length) return setTimeout(() => this._callback({ dapai: zimo.p + "_" }), 350);
      return this.wait("zimo", { ...o, lizhiAuto: zimo.p + "_", dapai: [] });
    }
    this.wait("zimo", { ...o, lizhi: this.allow_lizhi(sp), dapai: this.get_dapai(sp) });
  }
  action_dapai(dapai) {
    if (dapai.l === this._menfeng) return this._callback();
    const d = ["", "+", "=", "-"][(4 + this._model.lunban - this._menfeng) % 4];
    const p = dapai.p.slice(0, 2) + d, sp = this.shoupai;
    const o = { hule: this.allow_hule(sp, p), gang: this.get_gang_mianzi(sp, p), peng: this.get_peng_mianzi(sp, p), chi: this.get_chi_mianzi(sp, p) };
    const pass = () => (this._model.shan.paishu === 0 && Majiang.Util.xiangting(sp) === 0 ? { daopai: "-" } : undefined);
    if (!o.hule && !o.gang.length && !o.peng.length && !o.chi.length) return this._callback(pass());
    this.wait("call", { ...o, pass: pass() });
  }
  action_fulou(fulou) {
    if (fulou.l !== this._menfeng || /^[mpsz]\d{4}/.test(fulou.m)) return this._callback();
    this.wait("discard", { dapai: this.get_dapai(this.shoupai) });
  }
  action_gang(gang) {
    if (gang.l === this._menfeng || /^[mpsz]\d{4}$/.test(gang.m)) return this._callback();
    const d = ["", "+", "=", "-"][(4 + this._model.lunban - this._menfeng) % 4];
    const p = gang.m[0] + gang.m.slice(-1) + d;
    if (!this.allow_hule(this.shoupai, p, true)) return this._callback();
    this.wait("call", { hule: true, gang: [], peng: [], chi: [] });
  }
  action_hule(hule) { showHule(hule, () => this._callback()); }
  action_pingju(pj) { showPingju(pj, () => this._callback()); }
  action_jieju(paipu) { this._callback(); }
}

// ---------- 상태 ----------
let pendingSeq = 0;
let game = null, human = null, lastDapai = null, sayTimer = null;
const settings = JSON.parse(localStorage.getItem("mj.settings") || '{"advice":true,"speed":2}');
const saveSettings = () => localStorage.setItem("mj.settings", JSON.stringify(settings));

function clearUI() { $("buttons").innerHTML = ""; $("chooser").innerHTML = ""; }

// ---------- 그리기 ----------
let rq = 0;
function render() { if (!rq) rq = requestAnimationFrame(() => { rq = 0; draw(); }); }
function draw() {
  if (!human || !human._model.shan) return;
  const md = human._model, me = human._menfeng;
  const rel = (l) => (l - me + 4) % 4;
  // 정보
  const bao = md.shan.baopai;
  $("info").innerHTML = `${WIND[md.zhuangfeng]}${md.jushu + 1}국 · ${md.changbang}본장 · 공탁 ${md.lizhibang}`;
  const dora = el("dora"); for (let i = 0; i < 5; i++) dora.append(tile(bao[i] || "_")); $("info").append(dora);
  // 중앙
  const b = $("board"); b.innerHTML = "";
  b.append(el("c", [document.createTextNode(`${WIND[md.zhuangfeng]} ${md.jushu + 1}국`)]));
  b.lastChild.innerHTML += `<small>남은 패 ${md.shan.paishu}</small>`;
  for (let l = 0; l < 4; l++) {
    const r = rel(l), sd = el(`sd s${r}${l === 0 ? " dealer" : ""}${md.lunban === l ? " turn" : ""}`);
    sd.innerHTML = `<b>${WIND[l]}</b>${md.defen[md.player_id[l]]}`;
    b.append(sd);
    if (md.shoupai[l].lizhi) b.append(el(`stick s${r}`));
  }
  // 좌석
  const seats = $("seats"); seats.innerHTML = "";
  for (let l = 0; l < 4; l++) {
    const r = rel(l);
    seats.append(place(pond(md.he[l], lastDapai && lastDapai.l === l), POND_POS[r]));
    if (r === 0) continue;
    const sp = md.shoupai[l];
    const h = el("ohand");
    const open = handTiles(sp).tiles; open.forEach((p) => h.append(tile(p)));
    const n = sp._bingpai._ ;
    const hasZimo = sp._zimo === "_";
    for (let i = 0; i < n - (hasZimo ? 1 : 0); i++) h.append(tile("_"));
    if (hasZimo) h.append(tile("_", "gap"));
    const cnt = el("cnt"); cnt.textContent = n + open.length; h.append(cnt);
    if (sp._fulou.length) { const ms = melds(sp._fulou); ms.style.setProperty("--w", "17px"); ms.style.marginLeft = "8px"; h.append(ms); }
    seats.append(place(h, HAND_POS[r]));
  }
  // 내 손패
  const sp = md.shoupai[me], { tiles, zimo } = handTiles(sp);
  const P = human.pending, hand = $("hand"); hand.innerHTML = "";
  const allowed = P && (P.kind === "zimo" || P.kind === "discard") ? (human.mode === "lizhi" ? P.lizhi : P.dapai) || [] : null;
  const mk = (p, isZimo, idx) => {
    const t = tile(p, isZimo ? "zimo" : "");
    const key = isZimo ? "z" : "h" + idx;
    const reply = isZimo && allowed && allowed.includes(p + "_") ? p + "_" : p;
    const ok = allowed && allowed.includes(reply);
    if (allowed && !ok) t.classList.add("off");
    if (human.sel === key) t.classList.add("sel");
    const adv = human.advice;
    if (settings.advice && adv && adv.kind === "dapai" && ok && adv.p === p && (!!adv.tsumogiri === isZimo || !tiles.includes(p) || !zimo)) {
      t.classList.add("adv"); t.append(el("arrow"));
      if (human.sel === key) t.append(Object.assign(el("check"), { textContent: "✓" }));
    }
    t.onclick = (e) => {
      e.stopPropagation(); if (!ok) return;
      if (human.sel === key) human.reply({ dapai: reply + (human.mode === "lizhi" ? "*" : "") });
      else { human.sel = key; render(); }
    };
    return t;
  };
  tiles.forEach((p, i) => hand.append(mk(p, false, i)));
  if (zimo) hand.append(mk(zimo, true));
  const mm = $("mymelds"); mm.innerHTML = ""; if (sp._fulou.length) mm.append(melds(sp._fulou));
  drawButtons();
  stage.dataset.pid = human.pending ? human.pending.id : "";
}

function btn(label, cls, fn, advKey) {
  const b = document.createElement("button"); b.textContent = label; b.className = cls;
  if (settings.advice && human.advice && human.advice.kind === advKey) b.classList.add("adv");
  b.onclick = (e) => { e.stopPropagation(); fn(); }; return b;
}
function chooser(list, make) {
  const c = $("chooser"); c.innerHTML = "";
  for (const m of list) { const o = el("opt", [meld(m)]); o.onclick = (e) => { e.stopPropagation(); human.reply(make(m)); }; c.append(o); }
}
function drawButtons() {
  const P = human.pending, bx = $("buttons"); bx.innerHTML = "";
  if (!P) return;
  if (P.kind === "zimo") {
    if (P.hule) bx.append(btn("쯔모", "hule", () => human.reply({ hule: "-" }), "hule"));
    if (P.gang.length) bx.append(btn("깡", "", () => P.gang.length === 1 ? human.reply({ gang: P.gang[0] }) : chooser(P.gang, (m) => ({ gang: m })), "gang"));
    if (P.lizhi && P.lizhi.length) bx.append(btn(human.mode === "lizhi" ? "리치 취소" : "리치", "lizhi", () => { human.mode = human.mode === "lizhi" ? "normal" : "lizhi"; human.sel = null; render(); }, "lizhi"));
    if (P.pingju) bx.append(btn("유국", "skip", () => human.reply({ daopai: "-" }), "pingju"));
    if (P.lizhiAuto) bx.append(btn("스킵", "skip", () => human.reply({ dapai: P.lizhiAuto }), "none"));
  } else if (P.kind === "call") {
    if (P.hule) bx.append(btn("론", "hule", () => human.reply({ hule: "-" }), "hule"));
    if (P.gang.length) bx.append(btn("깡", "", () => human.reply({ fulou: P.gang[0] }), "daiminkan"));
    if (P.peng.length) bx.append(btn("퐁", "", () => P.peng.length === 1 ? human.reply({ fulou: P.peng[0] }) : chooser(P.peng, (m) => ({ fulou: m })), "pon"));
    if (P.chi.length) bx.append(btn("치", "", () => P.chi.length === 1 ? human.reply({ fulou: P.chi[0] }) : chooser(P.chi, (m) => ({ fulou: m })), "chi"));
    bx.append(btn("스킵", "skip", () => human.reply(P.pass), "none"));
  }
}
stage.addEventListener("click", () => { if (human && human.sel) { human.sel = null; render(); } });

// ---------- 발성 ----------
const SAY_POS = [[500, 330], [700, 210], [500, 90], [300, 210]];
function say(name, l) {
  if (!human) return;
  const r = (l - human._menfeng + 4) % 4, d = el(""); d.textContent = SAY[name] || name;
  d.style.left = SAY_POS[r][0] + "px"; d.style.top = SAY_POS[r][1] + "px";
  $("say").append(d); setTimeout(() => d.remove(), 900);
}

// ---------- 대화 상자 ----------
function dialog(html, buttons) {
  const o = $("overlay"); o.innerHTML = ""; const d = el("dlg"); d.innerHTML = html;
  const bs = el("btns"); for (const [label, fn] of buttons) { const b = document.createElement("button"); b.textContent = label; b.onclick = (e) => { e.stopPropagation(); o.classList.remove("on"); fn(); }; bs.append(b); }
  d.append(bs); o.append(d); o.classList.add("on"); return d;
}
function handRow(str) {
  const sp = Majiang.Shoupai.fromString(str), { tiles, zimo } = handTiles(sp), row = el("hl");
  tiles.forEach((p) => row.append(tile(p))); if (zimo) { const t = tile(zimo); t.style.marginLeft = "8px"; row.append(t); }
  if (sp._fulou.length) { const m = melds(sp._fulou); m.style.marginLeft = "10px"; row.append(m); }
  return row;
}
const who = (l) => REL_NAME[(l - human._menfeng + 4) % 4];
function deltas(fenpei) {
  return "<table>" + fenpei.map((v, l) => `<tr><td>${WIND[l]} ${who(l)}</td><td class="${v > 0 ? "plus" : v < 0 ? "minus" : ""}">${v > 0 ? "+" : ""}${v}</td></tr>`).join("") + "</table>";
}
function showHule(h, done) {
  const name = h.baojia == null ? "쯔모" : "론";
  const lim = limitName(h.fanshu, h.damanguan, h.fu);
  const ya = (h.hupai || []).map((x) => `<tr><td>${yaku(x.name)}</td><td>${typeof x.fanshu === "number" ? x.fanshu + "판" : "역만"}</td></tr>`).join("");
  const d = dialog(`<h2>${who(h.l)} ${name}${h.baojia != null ? ` <span class="muted">(${who(h.baojia)} 방총)</span>` : ""}</h2><div id="hl"></div>
    <table>${ya}</table><div class="pts">${h.damanguan ? "" : `${h.fu}부 ${h.fanshu}판 `}${lim} ${h.defen}점</div>
    ${h.fubaopai ? '<div class="muted">뒷도라 표시패</div><div id="ura"></div>' : ""}${deltas(h.fenpei)}`, [["다음", done]]);
  d.querySelector("#hl").append(handRow(h.shoupai));
  if (h.fubaopai) { const u = el("hl"); h.fubaopai.forEach((p) => u.append(tile(p))); d.querySelector("#ura").append(u); }
}
function showPingju(pj, done) {
  const d = dialog(`<h2>${pingju(pj.name)}</h2><div id="tp"></div>${deltas(pj.fenpei)}`, [["다음", done]]);
  const box = d.querySelector("#tp");
  pj.shoupai.forEach((s, l) => { if (s) { const lab = el("muted"); lab.textContent = `${who(l)} 텐파이`; box.append(lab, handRow(s)); } });
}
function showEnd(paipu) {
  const order = [0, 1, 2, 3].sort((a, b) => paipu.rank[a] - paipu.rank[b]);
  const rows = order.map((id) => `<tr><td>${paipu.rank[id]}위</td><td>${id === 0 ? "<b>나</b>" : "AI " + id}</td><td>${paipu.defen[id]}점</td><td class="${+paipu.point[id] >= 0 ? "plus" : "minus"}">${+paipu.point[id] > 0 ? "+" : ""}${paipu.point[id]}</td></tr>`).join("");
  dialog(`<h2>대국 종료</h2><table>${rows}</table>`, [["새 대국", newGame]]);
}

// ---------- 메뉴 ----------
$("menuBtn").onclick = (e) => {
  e.stopPropagation();
  const d = dialog(`<h2>메뉴</h2>
    <label><input type="checkbox" id="optAdv" ${settings.advice ? "checked" : ""}> Miai 어드바이스 <span class="muted">(2단계에서 연결)</span></label>
    <label><input type="checkbox" id="optFast" ${settings.speed === 1 ? "checked" : ""}> 상대 진행 빠르게</label>
    <div class="muted">4인 동풍전 · 적도라 3장 · 상대 AI 3명 (현재 kobalab AI, 2단계에서 Miai로 교체)</div>`,
    [["새 대국", newGame], ["닫기", () => {}]]);
  d.querySelector("#optAdv").onchange = (ev) => { settings.advice = ev.target.checked; saveSettings(); render(); };
  d.querySelector("#optFast").onchange = (ev) => { settings.speed = ev.target.checked ? 1 : 2; saveSettings(); if (game) game.speed = settings.speed; };
};

// ---------- 대국 시작 ----------
function newGame() {
  if (game) game.stop();
  $("overlay").classList.remove("on"); clearUI(); lastDapai = null;
  const rule = Majiang.rule({ "場数": 1 });
  human = new Human();
  human.view = {
    kaiju() { render(); }, redraw() { render(); }, summary() {},
    update(msg) { if (msg.dapai) lastDapai = { l: msg.dapai.l }; if (msg.zimo || msg.gangzimo) human.advice = null; render(); },
  };
  const players = [human, new MajiangAI(), new MajiangAI(), new MajiangAI()];
  game = new Majiang.Game(players, (paipu) => showEnd(paipu), rule);
  game._model.player = ["나", "AI 1", "AI 2", "AI 3"];
  game.view = { kaiju() {}, redraw() {}, update() {}, summary() {}, say: (name, l) => say(name, l) };
  game.speed = settings.speed;
  game.kaiju();
  window.__game = game; window.__human = human;
}
dialog(`<h2>리치마작 연습</h2><div class="muted">4인 동풍전 · 적도라 · 상대 AI 3명<br>패를 한 번 누르면 선택, 한 번 더 누르면 버립니다.</div>`, [["대국 시작", newGame]]);
