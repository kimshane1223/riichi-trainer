// wins: 상위 후보별 화료 예측(리치·다마·후로 × 점수 6구간의 합). danger[패 37][상대 3]: 그 패로 방총할 예측.
export function readOutcome(r) {
  const td = r.tile_danger, first = (r.top_k || [])[0];
  if (!td || td.classes !== 7 || td.opponents !== 3 || td.physical_tiles !== 37 || !first || !first.outcome || first.outcome.length !== 32) return {};
  const wins = r.top_k.slice(0, 5).map((c) => c.outcome.slice(0, 18).reduce((a, b) => a + b, 0));
  const danger = Array.from({ length: 37 }, (_, i) => [0, 1, 2].map((o) => Math.max(0, 1 - td.probs[(i * 3 + o) * 7])));
  return { wins, danger };
}
// 좌석별 Miai 세션 4개 (모델 1개 공유, 대국 간 재사용) + 오류 시 재동기화
export class SessionPool {
  constructor(mk, eastOnly = true) {
    this.mk = mk; this.eastOnly = eastOnly;
    this.sessions = [0, 1, 2, 3].map((seat) => mk.createSession(seat, eastOnly ? 1 : 0, 8));
    this.broken = [false, false, false, false];
    this.errors = [];
  }
  // 동풍전·반장전을 바꾼다. 바뀌었으면 true
  setLength(eastOnly) {
    if (eastOnly === this.eastOnly) return false;
    this.eastOnly = eastOnly; this.sessions.forEach((s) => this.mk.destroySession(s));
    this.sessions = [0, 1, 2, 3].map((seat) => this.mk.createSession(seat, eastOnly ? 1 : 0, 8)); this.broken = [false, false, false, false]; return true;
  }
  // events를 순서대로 넣고 마지막 결과를 돌려준다. 고장 난 세션은 다음 start_kyoku/start_game까지 건너뛴다.
  // outcome: 마지막 이벤트에서만 화료·방총 예측을 함께 계산한다(사용자 차례 해설용).
  feed(seat, events, outcome = false) {
    const s = this.sessions[seat];
    let last = { acted: false };
    let i = 0;
    if (this.broken[seat]) {
      i = events.findIndex((e) => e.type === "start_kyoku" || e.type === "start_game");
      if (i < 0) return { skipped: true, acted: false };
      if (events[i].type === "start_game") this.mk.resetHand(s);
      this.broken[seat] = false;
    }
    try {
      for (; i < events.length; i++) last = this.mk.feed(s, events[i], outcome && i === events.length - 1);
    } catch (e) {
      this.broken[seat] = true;
      this.errors.push({ seat, error: String(e.message || e).slice(0, 300) });
      try { this.mk.resetHand(s); } catch {}
      throw e;
    }
    const out = { acted: !!last.acted, reply: last.reply, top_k: (last.top_k || []).slice(0, 5) };
    if (outcome) Object.assign(out, readOutcome(last));
    return out;
  }
}
