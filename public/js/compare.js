// 후보 비교와 대기 분석: 공개된 패와 내 손만으로 다시 계산할 수 있는 사실만 돌려준다. 문장은 coach.js가 만든다.
// 추천을 바꾸지 않으며, 항목을 점수로 합산하지도 않는다.
const base = (p) => (p[1] === "0" ? p[0] + "5" : p.slice(0, 2));
export const DEV_MIN = 3; // 다음 차례 유효패가 이만큼 이상 늘 때만 "도움이 되는 패"로 센다

export class Compare {
  constructor(Majiang) { this.U = Majiang.Util; }

  // after(13장)에서 t를 뽑고 가장 좋은 패를 버렸을 때의 [샹텐, 유효패 장수]. 한 수 앞까지만 본다.
  next(after, seen, t, memo) {
    const k = after.toString() + t; if (memo && memo[k]) return memo[k];
    const U = this.U, z = after.clone().zimo(t), left = (q) => Math.max(0, 4 - (seen[q] || 0) - (q === t ? 1 : 0));
    let x = 99, u = 0;
    for (const d of new Set((z.get_dapai() || []).map((q) => q.slice(0, 2)))) {
      const b = z.clone().dapai(d), y = U.xiangting(b); if (y > x) continue;
      const v = (U.tingpai(b) || []).reduce((s, q) => s + left(q), 0); if (y < x || v > u) { x = y; u = v; }
    }
    const r = { x, u }; if (memo) memo[k] = r; return r;
  }

  // 추천패 r과 다른 후보 c. 한쪽만 손에 남겼을 때 그 패와 이어져 손이 더 좋아지는 패를 찾는다.
  // keepR: r을 남기면(=c를 버리면) 도움이 되는 패, keepC: 그 반대. over: 그 패가 없어도 똑같이 좋아지는 가까운 패(중복)
  dev(seen, r, c, memo) {
    const near = (p) => { const b = base(p), n = +b[1]; return b[0] === "z" ? [b] : [n - 2, n - 1, n, n + 1, n + 2].filter((k) => k >= 1 && k <= 9).map((k) => b[0] + k); };
    const side = (kept, withIt, without) => {
      const o = { p: kept, tiles: [], n: 0, over: [], ryanmen: [] };
      for (const t of near(kept)) {
        const l = Math.max(0, 4 - (seen[t] || 0)); if (!l) continue;
        const a = this.next(withIt.after, seen, t, memo), b = this.next(without.after, seen, t, memo);
        if (a.x < b.x || (a.x === b.x && a.u >= b.u + DEV_MIN)) { o.tiles.push(t); o.n += l; const n = +base(kept)[1], m = +t[1]; if (t[0] !== "z" && Math.abs(n - m) === 1 && Math.min(n, m) >= 2 && Math.max(n, m) <= 8) o.ryanmen.push(t); }
        else if (b.x < without.x || b.u >= without.u + DEV_MIN) o.over.push(t);
      }
      return o;
    };
    return { keepR: side(r.p, c, r), keepC: side(c.p, r, c) };
  }

  // 자패의 가치: 내게 몇 판인지, 상대별로 몇 판인지, 안 보이는 장수. 내가 쥔 동안 상대가 퐁할 수 있으려면 안 보이는 패가 세 장 있어야 한다.
  honor(p, seen, md, me) {
    if (p[0] !== "z") return null;
    const k = +p[1], han = (l) => (k >= 5 ? 1 : (k === md.zhuangfeng + 1 ? 1 : 0) + (k === l + 1 ? 1 : 0));
    const left = Math.max(0, 4 - (seen[p] || 0));
    return { p, mine: han(me), opp: [1, 2, 3].map((d) => ({ l: (me + d) % 4, han: han((me + d) % 4) })), left, blocked: left < 3, open: left >= 2 };
  }

  // 이 패로 걸릴 수 있는 양면이 몇 가지 남았는지(안 보이는 패로 만들 수 있는 조합 수). 간짱·샹폰·단기는 세지 않는다.
  ryanmenRoom(seen, p) {
    if (p[0] === "z") return null;
    const s = p[0], n = +base(p)[1], left = (k) => Math.max(0, 4 - (seen[s + k] || 0)), sides = [];
    if (n >= 4) sides.push([n - 2, n - 1]); if (n <= 6) sides.push([n + 1, n + 2]);
    return { sides: sides.length, room: sides.reduce((t, [a, b]) => t + left(a) * left(b), 0), scarce: sides.flat().filter((k) => (seen[s + k] || 0) >= 3).map((k) => s + k) };
  }

  // ----- 대기 -----
  // 머리 하나와 묶음으로 완전히 나뉘는지. need: 머리가 필요한지
  static done(b, need) {
    for (const s of "mpsz") for (let n = 1; n < b[s].length; n++) {
      if (!b[s][n]) continue; const c = b[s];
      if (c[n] >= 3) { c[n] -= 3; const r = Compare.done(b, need); c[n] += 3; if (r) return true; }
      if (need && c[n] >= 2) { c[n] -= 2; const r = Compare.done(b, false); c[n] += 2; if (r) return true; }
      if (s !== "z" && n <= 7 && c[n + 1] && c[n + 2]) { c[n]--; c[n + 1]--; c[n + 2]--; const r = Compare.done(b, need); c[n]++; c[n + 1]++; c[n + 2]++; if (r) return true; }
      return false;
    }
    return !need;
  }
  // 13장(후로 제외)이 t를 기다리는 모양들
  shapes(sp, t) {
    const b = {}; for (const s of "mpsz") b[s] = [0, ...sp._bingpai[s].slice(1)];
    const s = t[0], n = +t[1], out = [], c = b[s];
    const take = (ns, need) => { for (const k of ns) if (!(k >= 1 && k <= 9 && c[k] > 0)) return false; for (const k of ns) c[k]--; const r = ns.every((k) => c[k] >= 0) && Compare.done(b, need); for (const k of ns) c[k]++; return r; };
    if (s !== "z") {
      if (n <= 6 && take([n + 1, n + 2], true) || n >= 4 && take([n - 2, n - 1], true)) out.push("양면");
      if (n >= 2 && n <= 8 && take([n - 1, n + 1], true)) out.push("간짱");
      if (n === 3 && take([1, 2], true) || n === 7 && take([8, 9], true)) out.push("변짱");
    }
    if (c[n] >= 2) { c[n] -= 2; if (Compare.done(b, true)) out.push("샹폰"); c[n] += 2; }
    if (take([n], false)) out.push("단기");
    return out;
  }
  shapeName(sp, tiles) {
    if (tiles.length >= 3) return `${tiles.length}면`;
    const all = tiles.map((t) => this.shapes(sp, t)), has = (k) => all.every((v) => v.includes(k));
    if (all.some((v) => !v.length)) return tiles.length === 1 ? "단기" : ""; // 치또이츠·국사무쌍
    if (tiles.length === 1) return ["간짱", "변짱", "단기", "양면", "샹폰"].find((k) => has(k)) || "";
    return has("양면") ? "양면" : has("샹폰") ? "샹폰" : has("단기") ? "노베탄" : "복합";
  }

  // 대기패마다 남은 장수, 역, 론 점수. after: 버린 뒤의 13장. 뒷도라·일발은 넣지 않는다.
  waits(after, seen, md, me, rule) {
    const U = this.U, tiles = U.tingpai(after) || [];
    const calc = (t, lizhi) => { const h = U.hule(after, t + "=", U.hule_param({ rule, zhuangfeng: md.zhuangfeng, menfeng: me, lizhi, baopai: md.shan.baopai })), ys = h && h.hupai ? h.hupai.map((y) => y.name).filter((n) => !/ドラ/.test(n)) : []; return { yaku: ys, defen: ys.length ? h.defen : 0 }; };
    const list = tiles.map((t) => { const d = calc(t, 0), r = after.menqian ? calc(t, 1) : null; return { p: t, left: Math.max(0, 4 - (seen[t] || 0)), yaku: d.yaku, dama: d.defen, riichi: r ? r.defen : 0 }; });
    return { list, left: list.reduce((s, w) => s + w.left, 0), shape: this.shapeName(after, tiles), furiten: tiles.some((t) => !!md.he[me].find(t)) };
  }
}
