// 좌석별 Miai 세션 4개 (모델 1개 공유, 대국 간 재사용) + 오류 시 재동기화
export class SessionPool {
  constructor(mk) {
    this.mk = mk;
    this.sessions = [0, 1, 2, 3].map((seat) => mk.createSession(seat, 1, 8));
    this.broken = [false, false, false, false];
    this.errors = [];
  }
  // events를 순서대로 넣고 마지막 결과를 돌려준다. 고장 난 세션은 다음 start_kyoku/start_game까지 건너뛴다.
  feed(seat, events) {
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
      for (; i < events.length; i++) last = this.mk.feed(s, events[i]);
    } catch (e) {
      this.broken[seat] = true;
      this.errors.push({ seat, error: String(e.message || e).slice(0, 300) });
      try { this.mk.resetHand(s); } catch {}
      throw e;
    }
    return { acted: !!last.acted, reply: last.reply, top_k: (last.top_k || []).slice(0, 5) };
  }
}
