// 리치마작 연습 — 7단계: kobalab 엔진 + 2D 마작탁 + 사람 1명 / Miai AI 3명 + Miai 추천 + 교육형 코칭
import { WIND, SAY, yaku, pingju, limitName } from "./ko.js";
import { createEngine } from "../miai/client.js?v=8";
import { makeMiaiPlayer, Advisor, withCtxCapture } from "./players.js";
import { Coach, tileName } from "./coach.js?v=8";
import { parseMeld, m2k } from "./mjai.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const REL_NAME = ["나", "하가", "대면", "상가"];

// ---------- 화면 맞춤 ----------
function fit() {
  const f = $("frame"), cs = getComputedStyle(f);
  const w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (!(w > 0 && h > 0)) return;
  // 화면이 세로로 남으면 그만큼 무대를 늘린다. 손패와 카드는 아래에 붙어 있어 버림패와의 간격이 넓어진다.
  const H = Math.round(Math.min(520, Math.max(470, (1000 * h) / w)));
  stage.style.height = H + "px"; stage.classList.toggle("tall", H >= 484);
  stage.style.transform = `scale(${Math.min(w / 1000, h / H)})`;
}
addEventListener("resize", fit); addEventListener("orientationchange", () => setTimeout(fit, 200)); fit();
if (window.ResizeObserver) new ResizeObserver(fit).observe($("frame"));

// ---------- 패 그리기 ----------
const SUIT = { m: "Man", p: "Pin", s: "Sou" }, HON = ["", "Ton", "Nan", "Shaa", "Pei", "Haku", "Hatsu", "Chun"];
const file = (p) => p[0] === "z" ? HON[+p[1]] : SUIT[p[0]] + (p[1] === "0" ? "5-Dora" : p[1]);
// 패 그림을 미리 받아 둔다. 처음 나온 패가 잠깐 빈 패로 보이지 않게 한다.
const preload = ["m", "p", "s", "z"].flatMap((s) => (s === "z" ? "1234567" : "0123456789").split("").map((n) => { const i = new Image(); i.src = `tiles/${file(s + n)}.svg`; return i; }));
window.__tilesReady = () => preload.filter((i) => i.complete && i.naturalWidth > 0).length;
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
    if (jia) { const st = el("stack", [tile(s + nn[nn.length - 1], "side"), tile(s + nn[nn.length - 2], "side")]); st.style.display = "flex"; st.style.flexDirection = "column-reverse"; side.append(st); }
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
// 울려서 가져간 패는 그림 대신 점선 자리로 남긴다. 같은 패가 후로에도 보이므로 그림을 두면 한 장을 두 번 세기 쉽다.
// 현물·스지의 근거로 강조할 때만 그림을 잠깐 보여 준다.
const CALLED = { chi: "치", pon: "퐁", daiminkan: "깡", kakan: "퐁" };
function calledAs(md, l, p) {
  const by = (l + { "+": 3, "=": 2, "-": 1 }[p.slice(-1)]) % 4;
  for (const m of md.shoupai[by]._fulou) { if (!/[+=-]/.test(m)) continue; const v = parseMeld(m); if (v.dir === p.slice(-1) && (v.called || v.ponTiles[2]) === p.slice(0, 2)) return CALLED[v.kind]; }
  return "";
}
function slot(name, r) { const d = el("slot"), s = document.createElement("span"); s.textContent = name; s.style.transform = `rotate(${-r}deg)`; d.append(s); return d; }
function pond(he, highlightLast, marks = [], mark = "proof", md = null, l = 0, r = 0) {
  const rows = [el("row"), el("row"), el("row")];
  let rotateNext = false;
  he._pai.forEach((p, i) => {
    const gone = /[+=-]$/.test(p), riichi = p.includes("*");
    let side = false;
    if (riichi || rotateNext) { if (gone) rotateNext = true; else { side = true; rotateNext = false; } if (riichi && gone) rotateNext = true; }
    const t = gone && !marks.includes(i) ? slot(md ? calledAs(md, l, p) : "", r) : tile(p.slice(0, 2), (side ? "side " : "") + (gone ? "gone " : "") + (highlightLast && i === he._pai.length - 1 ? "last " : "") + (marks.includes(i) ? mark : ""));
    rows[Math.min(2, Math.floor(i / 6))].append(t);
  });
  return el("pond", rows);
}

// ---------- 좌석 배치 (자기 방향 → 회전) ----------
const POND_POS = [[428, 282, 0], [574, 280, -90], [572, 134, 180], [426, 136, 90]];
const HAND_POS = [null, [962, 333, -90], [623, 32, 180], [28, 87, 90]];
const place = (node, [x, y, r]) => { node.classList.add("seat"); node.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`; return node; };

// ---------- 사람 플레이어 ----------
class Human extends Majiang.Player {
  constructor() { super(); this.pending = null; this.sel = null; this.mode = "normal"; }
  reply(r) { noteAfter(this, r); const cb = this.pending?.cb; this.pending = null; this.sel = null; this.mode = "normal"; clearUI(); if (cb) cb(r); render(); }
  action(msg, callback) {
    this._cbNow = callback; this.advice = null; this.adviceRes = null; this.coached = null;
    try { coach.observe(msg); if (msg.qipai) this.note = ""; } catch (e) { logError({ seat: 0, advisor: true, error: "해설 " + e.message }); }
    super.action(msg, callback);
    if (advisor) {
      const pid = this.pending ? this.pending.id : 0;
      advisor.observe(this, msg, pid, this._ctx);
      advTrace.push({ obs: advisor.seq, msg: Object.keys(msg)[0], pid }); if (advTrace.length > 60) advTrace.shift();
    }
  }
  wait(kind, data) { this.pending = { kind, cb: this._callback, id: ++pendingSeq, ...data }; this.note = ""; render(); }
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

const HumanC = withCtxCapture(Human);

// ---------- 상태 ----------
let pendingSeq = 0, gameRule = null;
let game = null, human = null, lastDapai = null, sayTimer = null;
const settings = JSON.parse(localStorage.getItem("mj.settings") || '{"advice":true,"speed":2}');
// 도움 방식: learn(바로 보기) / train(고른 뒤 보기) / real(숨김). 예전에 추천을 꺼 둔 설정은 실전 모드로 이어받는다.
if (!["learn", "train", "real"].includes(settings.mode)) settings.mode = settings.advice === false ? "real" : "learn";
const MODES = { learn: ["학습", "추천과 해설을 바로 보여 줘요"], train: ["훈련", "패를 고르면 추천을 보여 줘요"], real: ["실전", "추천과 해설을 숨겨요"] };
// 지금 추천을 보여도 되는지
const showAdv = () => settings.mode === "learn" || (settings.mode === "train" && !!human && !!human.pending && human.revealed === human.pending.id);
if (settings.games !== 2) settings.games = 1; // 1 동풍전(기본), 2 반장전. 다음 대국부터 적용
const gamesName = () => (settings.games === 2 ? "반장전" : "동풍전");
const saveSettings = () => localStorage.setItem("mj.settings", JSON.stringify(settings));

function clearUI() { $("buttons").innerHTML = ""; $("chooser").innerHTML = ""; }

// ---------- 그리기 ----------
let rq = 0;
function render() { if (!rq) rq = requestAnimationFrame(() => { rq = 0; draw(); }); }
function draw() {
  if (!human || !human._model.shan) return;
  const md = human._model, me = human._menfeng;
  const rel = (l) => (l - me + 4) % 4;
  const card = currentCard(), marks = (card && card.river) || [];
  // 정보
  const bao = md.shan.baopai;
  $("info").innerHTML = `${WIND[md.zhuangfeng]}${md.jushu + 1}국 · ${md.changbang}본장 · 공탁 ${md.lizhibang}`;
  const dora = el("dora"); for (let i = 0; i < 5; i++) dora.append(tile(bao[i] || "_")); $("info").append(dora);
  const stx = statusText(); if (stx) { const sl = el("stat" + (stx.warn ? " warn" : "")); sl.textContent = stx.text; $("info").append(sl); }
  // 중앙
  const b = $("board"); b.innerHTML = "";
  b.append(el("c", [document.createTextNode(`${WIND[md.zhuangfeng]} ${md.jushu + 1}국`)]));
  b.lastChild.innerHTML += `<small>남은 패 ${md.shan.paishu}</small>`;
  for (let l = 0; l < 4; l++) {
    const r = rel(l), sd = el(`sd s${r}${l === 0 ? " dealer" : ""}${md.lunban === l ? " turn" : ""}${md.shoupai[l].lizhi ? " riichi" : ""}`);
    sd.innerHTML = `<b>${WIND[l]}</b>${md.defen[md.player_id[l]].toLocaleString("en-US")}`;
    b.append(sd);
    if (md.shoupai[l].lizhi) b.append(el(`stick s${r}`));
  }
  // 좌석
  const seats = $("seats"); seats.innerHTML = "";
  for (let l = 0; l < 4; l++) {
    const r = rel(l);
    seats.append(place(pond(md.he[l], lastDapai && lastDapai.l === l, marks.filter((m) => m.l === l).map((m) => m.i), card && card.mark, md, l, POND_POS[r][2]), POND_POS[r]));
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
  hand.className = md.he[me]._pai.length > 12 ? "low" : ""; // 내 버림패가 셋째 줄이면 선택한 패를 덜 들어 올린다
  const link = ((card && card.link) || []).slice(); // 선택하면 깨지는 연결패
  const allowed = P && (P.kind === "zimo" || P.kind === "discard") ? (human.mode === "lizhi" ? P.lizhi : P.dapai) || [] : null;
  const mk = (p, isZimo, idx) => {
    const t = tile(p, isZimo ? "zimo" : "");
    const key = isZimo ? "z" : "h" + idx;
    const reply = isZimo && allowed && allowed.includes(p + "_") ? p + "_" : p;
    const ok = allowed && allowed.includes(reply);
    if (allowed && !ok) t.classList.add("off");
    if (human.sel === key) t.classList.add("sel");
    else { const li = link.indexOf(p[1] === "0" ? p[0] + "5" : p); if (li >= 0) { link.splice(li, 1); t.classList.add("link"); } }
    const adv = human.advice;
    const advTile = adv && ((adv.kind === "dapai" && human.mode !== "lizhi") || (adv.kind === "lizhi" && human.mode === "lizhi"));
    if (showAdv() && advTile && ok && adv.p === p && (!!adv.tsumogiri === isZimo || !tiles.includes(p) || !zimo)) {
      t.classList.add("adv"); t.append(el("arrow"));
      if (human.sel === key) t.append(Object.assign(el("check"), { textContent: "✓" }));
    }
    t.onclick = (e) => {
      e.stopPropagation(); if (!ok) return;
      if (human.sel === key) human.reply({ dapai: reply + (human.mode === "lizhi" ? "*" : "") });
      else { human.sel = key; human.selTile = p; human.revealed = human.pending.id; render(); }
    };
    return t;
  };
  tiles.forEach((p, i) => hand.append(mk(p, false, i)));
  if (zimo) hand.append(mk(zimo, true));
  const mm = $("mymelds"); mm.innerHTML = ""; if (sp._fulou.length) mm.append(melds(sp._fulou));
  drawButtons();
  drawCoach(card); drawSide(card); drawMode();
  stage.dataset.pid = human.pending ? human.pending.id : "";
}

function btn(label, cls, fn, advKey) {
  const b = document.createElement("button"); b.textContent = label; b.className = cls;
  if (showAdv() && human.advice && human.advice.kind === advKey) b.classList.add("adv");
  b.onclick = (e) => { e.stopPropagation(); fn(); }; return b;
}
function chooser(list, make) {
  const c = $("chooser"); c.innerHTML = "";
  for (const m of list) { const o = el("opt", [meld(m)]); if (showAdv() && human.advice && human.advice.m === m) o.classList.add("adv"); o.onclick = (e) => { e.stopPropagation(); human.reply(make(m)); }; c.append(o); }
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
// ---------- 코칭 ----------
let coach = new Coach(Majiang), flashed = 0, flashAt = 0;
const ADV_NAME = { hule: "화료", lizhi: "리치", gang: "깡", daiminkan: "깡", pon: "퐁", chi: "치", none: "스킵", pingju: "유국" };
// 훈련 모드에서 버튼으로 바로 결정한 경우, 추천이 달랐으면 다음 차례 전까지 알려 준다.
function noteAfter(h, r) {
  const a = h.advice, P = h.pending; h.note = "";
  if (settings.mode !== "train" || !a || !P || h.revealed === P.id || P.lizhiAuto) return;
  const did = !r || r.daopai ? "none" : r.hule ? "hule" : r.fulou ? (/^[mpsz](\d)\1/.test(r.fulou.replace(/0/g, "5")) ? (r.fulou.match(/\d/g).length === 4 ? "daiminkan" : "pon") : "chi") : r.gang ? "gang" : "";
  if (P.kind === "call" && did !== a.kind) h.note = `추천은 ${ADV_NAME[a.kind]}${/[화료치]$/.test(ADV_NAME[a.kind]) ? "였어요" : "이었어요"}`;
}
function coachCard() {
  if (settings.mode === "real" || !advisor) return null;
  const P = human.pending;
  if (!P) { const w = human._model.shoupai[human._menfeng] ? coach.waiting(human, gameRule) : null; return human.note ? { title: "지난 선택", tone: "even", l2: human.note, l3: "" } : w; }
  if (P.lizhiAuto) return coach.waiting(human, gameRule);
  if (!human.advice) return null;
  if (P.kind === "call") return showAdv() ? coach.callText(human, human.advice, P) : null;
  const a = human.coached; if (!a) return null;
  if (!showAdv()) return { title: "먼저 골라 보세요", tone: "", head: coach.card(a, null).head, l2: "패를 누르면 추천과 비교해 줘요", l3: "" };
  return { ...coach.card(a, human.sel ? human.selTile : null, human.mode === "lizhi"), flash: a.changed ? P.id : 0 };
}
// Miai가 합법 행동 가운데 그 행동을 고를 확률(정책 출력). 승률·정답률이 아니다. 설정에서 켠 경우에만, 추천을 보여도 될 때만 넣는다.
const ACT = { hora: "화료", pon: "퐁", chi: "치", daiminkan: "깡", ankan: "깡", kakan: "깡", none: "넘기기", ryukyoku: "유국" };
function probs() {
  const P = human.pending, r = human.adviceRes; if (!settings.prob || !P || P.lizhiAuto || !showAdv() || !r || !r.top_k) return null;
  const nm = (m) => { if (/dahai$/.test(m.type)) { const p = m2k(m.pai); return (m.type === "reach_dahai" ? "리치 " : "") + (p[1] === "0" ? "적" : "") + tileName(p); } return ACT[m.type] || m.type; };
  const list = r.top_k.filter((c) => c.mjai).map((c, i) => ({ i, sel: !!human.sel && c.mjai.type === "dahai" && m2k(c.mjai.pai) === human.selTile, name: nm(c.mjai), v: c.prob }));
  const out = list.filter((c) => c.i < 3 && c.v >= 0.005 || c.sel).slice(0, 4).map((c) => `${c.name} ${c.v < 0.01 ? "1% 미만" : Math.round(c.v * 100) + "%"}`);
  if (human.sel && !list.some((c) => c.sel)) out.push(`${tileName(human.selTile)} 5위 밖`);
  return out;
}
// 해설 오류가 대국을 막지 않게 한다
function currentCard() { try { const c = coachCard(), pr = probs(); return pr ? { ...(c || {}), side: { ...((c && c.side) || {}), prob: pr } } : c; } catch (e) { logError({ seat: 0, advisor: true, error: "해설 " + e.message }); return null; } }
function drawCoach(c) {
  const box = $("coach"), [l1, l2, l3] = box.children;
  if (!c || !c.l2) { box.className = ""; for (const l of box.children) l.textContent = ""; return; } // 숨길 때는 글도 지운다
  if (c.flash && c.flash !== flashed) { flashed = c.flash; flashAt = performance.now(); }
  box.className = "on" + (c.tone ? " " + c.tone : "") + (c.flash && performance.now() - flashAt < 900 ? " flash" : "");
  l1.innerHTML = ""; const span = (cls, v) => { if (v) { const s = document.createElement("span"); s.className = cls; s.textContent = v; l1.append(s); } };
  span("ti", c.title); span("st " + (c.state || ""), c.info); if (!(c.info && (c.river || /리치/.test(c.title)))) span("hd", c.head); span("rk" + (c.risk === "위험" ? " hi" : c.risk === "현물" ? " ok" : c.risk === "스지" || c.risk === "벽" ? " sj" : ""), c.risk);
  l2.textContent = c.l2;
  if (c.pics) { const [have, want] = c.pics; const s = el("pics"); have.forEach((p) => s.append(tile(p))); if (want.length) s.append(el("ar")); want.forEach((p) => s.append(tile(p))); l2.append(s); }
  l3.textContent = c.l3 || "";
}
// 오른쪽 비교판: 남겨 둔 패마다 도움이 되는 패, 텐파이면 대기패. 조작을 가로채지 않는다.
function drawSide(c) {
  const box = $("side"), v = c && c.side; box.innerHTML = ""; box.className = v ? "on" : ""; if (!v) return;
  const line = (cls, t) => { const d = el(cls); d.textContent = t; return d; };
  if (v.head) { const h = line("sh", v.head); if (v.furiten) h.append(line("fr", "후리텐")); box.append(h); }
  if (v.type === "cmp") {
    box.append(line("sk", "남겨 두면 도움이 되는 패"));
    for (const r of v.rows) { const w = el("want", r.tiles.map((p) => tile(p))); const d = el("cr", [tile(r.p, "keep"), el("ar"), r.tiles.length ? w : line("no", "없음")]); if (r.n) d.append(line("n", r.n + "장")); box.append(d); if (r.tag) { if (r.tiles.length < 3) { d.append(line("tag", r.tag)); } else box.append(line("tag under", r.tag)); } }
  } else if (v.type === "wait") {
    const w = el("waits" + (v.waits.length > 5 ? " many" : ""), v.waits.map((q) => { const d = el("w" + (q.n ? "" : " zero"), [tile(q.p), line("n", q.n + "장")]); if (q.no) d.append(line("ny", v.waits.length > 5 ? "×" : "역 없음")); return d; })); box.append(w);
  }
  for (const t of v.notes || []) box.append(line("note", t));
  if (v.prob && v.prob.length) { box.append(line("sk", "AI 선택 확률 (승률 아님)"), line("note", v.prob.join(" · "))); }
}
// 도움 방식을 대국 중에 바로 바꾼다: 학습 → 훈련 → 실전
const MODE_KEYS = Object.keys(MODES), MODE_TAG = { learn: "추천 켬", train: "고른 뒤 보기", real: "추천 끔" };
function setMode(m) { settings.mode = m; settings.advice = m !== "real"; saveSettings(); render(); }
function drawMode() { const b = $("modeBtn"); b.hidden = !advisor; b.className = settings.mode; b.innerHTML = `<b>${MODES[settings.mode][0]}</b><small>${MODE_TAG[settings.mode]}</small>`; }
$("modeBtn").onclick = (e) => { e.stopPropagation(); setMode(MODE_KEYS[(MODE_KEYS.indexOf(settings.mode) + 1) % 3]); };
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
const LEN_HTML = () => `<div class="opts len">${[[1, "동풍전"], [2, "반장전"]].map(([v, n]) => `<label><input type="radio" name="games" value="${v}" ${settings.games === v ? "checked" : ""}> ${n}</label>`).join("")}<span class="muted">새 대국부터 적용</span></div>`;
const bindLen = (d) => d.querySelectorAll("[name=games]").forEach((r) => { r.onchange = () => { settings.games = +r.value; saveSettings(); }; });
$("menuBtn").onclick = (e) => {
  e.stopPropagation();
  const d = dialog(`<h2>메뉴</h2>
    <div class="modes">${Object.entries(MODES).map(([k, [n, d]]) => `<label><input type="radio" name="mode" value="${k}" ${settings.mode === k ? "checked" : ""}><span><b>${n}</b><small>${d}</small></span></label>`).join("")}</div>
    <div class="opts"><label><input type="checkbox" id="optFast" ${settings.speed === 1 ? "checked" : ""}> 상대 진행 빠르게</label><label><input type="checkbox" id="optProb" ${settings.prob ? "checked" : ""}> AI 선택 확률 보기</label></div>
    ${LEN_HTML()}
    <div class="muted">4인 ${gameRule && gameRule["場数"] === 2 ? "반장전" : "동풍전"} 진행 중 · 적도라 3장 · 상대 ${opponentKind === "miai" ? "Miai AI" : "kobalab AI"} 3명</div>
    <div class="muted">${CREDIT}</div>`,
    [["새 대국", newGame], ["디버그", showDebug], ["닫기", () => {}]]);
  d.querySelectorAll("[name=mode]").forEach((r) => { r.onchange = () => setMode(r.value); });
  bindLen(d); d.querySelector("#optProb").onchange = (ev) => { settings.prob = ev.target.checked; saveSettings(); render(); };
  d.querySelector("#optFast").onchange = (ev) => { settings.speed = ev.target.checked ? 1 : 2; saveSettings(); if (game) game.speed = settings.speed; };
};

// ---------- 대국 시작 ----------
function newGame() {
  if (game) game.stop();
  $("overlay").classList.remove("on"); clearUI(); lastDapai = null;
  const rule = gameRule = Majiang.rule({ "場数": settings.games });
  coach = new Coach(Majiang);
  human = new HumanC();
  human.view = {
    kaiju() { render(); }, redraw() { render(); }, summary() {},
    update(msg) { if (msg.dapai) lastDapai = { l: msg.dapai.l }; if (msg.zimo || msg.gangzimo) human.advice = null; render(); },
  };
  opponentKind = engine && engine.status.state === "ready" ? "miai" : "kobalab";
  if (opponentKind === "miai") engine.config({ eastOnly: settings.games === 1 }); // 모델에도 대국 길이를 알린다
  advisor = opponentKind === "miai" ? new Advisor(Majiang, engine, onAdvice, logError) : null;
  adviceBroken = false; fallbackLog.length = 0;
  const Opp = opponentKind === "miai" ? MiaiPlayer : MajiangAI;
  opponents = [new Opp(), new Opp(), new Opp()];
  const players = [human, ...opponents];
  game = new Majiang.Game(players, (paipu) => showEnd(paipu), rule);
  game._model.player = ["나", "AI 1", "AI 2", "AI 3"];
  game.view = { kaiju() {}, redraw() {}, update() {}, summary() {}, say: (name, l) => say(name, l) };
  game.speed = settings.speed;
  game.kaiju();
  window.__game = game; window.__human = human;
}
// ---------- Miai ----------
const CREDIT = `AI·추천: <a href="https://riichi.miai.moe/" target="_blank" rel="noopener">Miai Mahjong by nanomena</a> (Miai Model License 1.0) · 엔진 Mikiri(MIT) · <a href="miai/LICENSES.txt" target="_blank">라이선스</a>`;
let engine = null, advisor = null, opponentKind = "kobalab", opponents = [], adviceBroken = false, lastAdvice = null;
const coachMs = [];
const fallbackLog = []; window.__fb = fallbackLog;
const MiaiPlayer = makeMiaiPlayer(Majiang, MajiangAI, { feed: (seat, ev) => engine.feed(seat, ev) }, (e) => { fallbackLog.push(e); render(); });
function logError(e) { fallbackLog.push(e); }
const advTrace = []; window.__advTrace = advTrace;
function onAdvice(seq, adv, res) {
  advTrace.push({ seq, cur: advisor && advisor.seq, pid: human && human.pending && human.pending.id, apid: advisor && advisor.pendingId, kind: adv && adv.kind, reply: res && res.reply && res.reply.type }); if (advTrace.length > 60) advTrace.shift();
  if (!human || !advisor || seq !== advisor.seq) return; // 지난 차례의 추천은 버린다
  if (adv === null) { adviceBroken = true; human.advice = null; render(); return; }
  adviceBroken = false;
  if (!human.pending || human.pending.id !== advisor.pendingId) return;
  human.advice = adv; human.adviceRes = res; human.coached = null;
  const P = human.pending;
  if ((P.kind === "zimo" || P.kind === "discard") && P.dapai && P.dapai.length) {
    const t = performance.now();
    try { human.coached = coach.onAdvice(human, P.dapai, adv, res, gameRule, P.lizhi); } catch (e) { logError({ seat: 0, advisor: true, error: "해설 " + e.message }); }
    coachMs.push(performance.now() - t); if (coachMs.length > 200) coachMs.shift();
  }
  lastAdvice = { adv, res, at: Date.now() }; render();
}
function statusText() {
  if (!engine) return null;
  const s = engine.status;
  if (s.state === "loading") return { text: s.stage === "download" ? `Miai 모델 받는 중 ${s.pct}%` : "Miai 준비 중" };
  if (opponentKind !== "miai") return { text: s.state === "failed" ? "Miai 사용 불가 · 상대 kobalab AI · 추천 없음" : "상대 kobalab AI · 추천 없음 (새 대국부터 Miai)", warn: s.state === "failed" };
  const fb = opponents.reduce((a, o) => a + (o.stats ? o.stats.fallback : 0), 0);
  const parts = [];
  if (fb) parts.push(`상대 판단 ${fb}회 kobalab 대체`);
  if (adviceBroken) parts.push("추천 오류로 표시 중단");
  if (settings.mode !== "learn") parts.push(MODES[settings.mode][0] + " 모드");
  return parts.length ? { text: "Miai · " + parts.join(" · "), warn: fb > 0 || adviceBroken } : { text: "Miai" };
}
async function showDebug() {
  const st = engine ? await engine.stats() : null;
  const r = lastAdvice && lastAdvice.res;
  const top = r && r.top_k ? r.top_k.map((c) => `<tr><td>${c.label}</td><td>${(c.prob * 100).toFixed(1)}%</td></tr>`).join("") : "<tr><td colspan=2>아직 없음</td></tr>";
  const lg = engine ? engine.log : [];
  const pr = lg.filter((x) => x.priority && !x.error), ot = lg.filter((x) => !x.priority && !x.error);
  const p95 = (a) => { if (!a.length) return "-"; const v = a.map((x) => x.ms + (x.waitMs || 0)).sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(v.length * 0.95))].toFixed(0) + "ms"; };
  const avg = (a) => a.length ? (a.reduce((s, x) => s + x.ms, 0) / a.length).toFixed(0) + "ms" : "-";
  const info = engine && engine.status.info;
  const errs = fallbackLog.slice(-6).map((e) => `<div class="muted">${e.advisor ? "추천" : "AI"} 좌석${e.seat}: ${e.error}</div>`).join("") || '<div class="muted">없음</div>';
  dialog(`<h2>디버그</h2>
    <div class="muted">마지막 추천 후보 (모델 선택 확률, 승률 아님)</div><table>${top}</table>
    <div class="muted">추천 처리 평균 ${avg(pr)} · 대기 포함 P95 ${p95(pr)} (n=${pr.length}) · 해설 계산 ${coachMs.length ? (coachMs.reduce((a, b) => a + b, 0) / coachMs.length).toFixed(1) : "-"}ms<br>상대 세션 처리 평균 ${avg(ot)} · 대기 포함 P95 ${p95(ot)} (n=${ot.length})</div>
    <div class="muted">모델: ${info ? `${info.from} · 준비 ${info.ms}ms · 체크섬 ${info.sha}` : engine ? engine.status.state + " " + (engine.status.error || "") : "-"} · WASM ${st ? st.memMB : "-"}MB · 대기열 ${st ? st.queued.join("/") : "-"}</div>
    <div class="muted">대체·오류 기록 (${fallbackLog.length}건)</div>${errs}`, [["닫기", () => {}]]);
}
// 기본 시작 버튼은 Miai가 준비된 뒤에만 눌린다. 실패하거나 오래 걸릴 때만 추천 없이 시작하는 선택지를 보여 준다.
const SLOW_MS = 60000, STALL_MS = 20000;
const loadT0 = performance.now(); let loadMoved = loadT0, loadSeen = "";
function loadView() {
  const s = engine.status;
  if (s.state === "ready") return { msg: "Miai 준비 완료", pct: 100, ready: true };
  if (s.state === "failed") return { msg: `Miai를 불러오지 못했어요 (${s.error})`, pct: 0, alt: true, failed: true };
  const now = performance.now(), slow = now - loadT0 > SLOW_MS || now - loadMoved > STALL_MS;
  const down = s.stage === "download";
  return { msg: (down ? `Miai 모델 받는 중 ${s.pct}% · 처음 한 번 약 41MB` : "거의 다 됐어요 · Miai 준비 중") + (slow ? " · 평소보다 오래 걸려요" : ""), pct: down ? s.pct * 0.9 : 95, alt: slow };
}
function startScreen() {
  const d = dialog(`<h2>리치마작 연습</h2><div class="muted">4인 · 적도라 · 상대 Miai AI 3명<br>패를 한 번 누르면 선택, 한 번 더 누르면 버립니다.</div>${LEN_HTML()}
    <div id="loadBar"><i></i></div><div id="loadMsg"></div><div class="muted">${CREDIT}</div>`,
    [["다시 시도", () => location.reload()], ["추천 없이 시작", newGame], ["대국 시작", newGame]]);
  bindLen(d);
  const [retry, alt, go] = d.querySelectorAll(".btns button"); retry.id = "retryBtn"; alt.id = "altBtn"; go.id = "startBtn"; retry.className = alt.className = "sub";
  updateStart();
}
function updateStart() {
  const go = $("startBtn"); if (!go || game) return;
  const v = loadView(); $("loadMsg").textContent = v.msg; $("loadBar").firstElementChild.style.width = v.pct + "%"; $("loadBar").classList.toggle("bad", !!v.failed);
  go.disabled = !v.ready; $("altBtn").hidden = !v.alt; $("retryBtn").hidden = !v.failed;
}
engine = createEngine((s) => {
  const k = s.state + s.stage + s.pct; if (k !== loadSeen) { loadSeen = k; loadMoved = performance.now(); }
  updateStart(); render();
});
startScreen();
const loadTimer = setInterval(() => { if (game || engine.status.state !== "loading") clearInterval(loadTimer); updateStart(); }, 1000);
