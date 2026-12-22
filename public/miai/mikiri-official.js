// 공식 Mikiri(Emscripten 빌드) 최소 래퍼. 브라우저 Worker·Deno 공용.
export async function createMikiriOfficial(moduleUrl) {
  const factory = (await import(moduleUrl)).default;
  const M = await factory();
  const lastErr = () => { const p = M._mikiri_last_error(); return p ? M.UTF8ToString(p) : "mikiri 호출 실패"; };
  const withText = (s, f) => { const n = M.lengthBytesUTF8(s) + 1, p = M._malloc(n); try { M.stringToUTF8(s, p, n); return f(p); } finally { M._free(p); } };
  let model = 0;
  return {
    memoryMB: () => M.HEAPU8.buffer.byteLength / 1048576,
    loadModel(bytes) {
      const p = M._malloc(bytes.byteLength);
      try { M.HEAPU8.set(bytes, p); model = M._mikiri_model_load_bytes(p, bytes.byteLength); } finally { M._free(p); }
      if (!model) throw new Error(lastErr());
      return model;
    },
    createSession(seat, eastOnly = 1, topK = 8) { const s = withText("B", (b) => M._mikiri_session_create_v2(model, seat, eastOnly, b, topK)); if (!s) throw new Error(lastErr()); return s; },
    destroySession(s) { M._mikiri_session_destroy(s); },
    resetHand(s) { M._mikiri_session_reset_hand(s); },
    feed(s, ev, outcome = 0) { const out = withText(JSON.stringify(ev), (q) => M._mikiri_session_feed_json(s, q, outcome ? 1 : 0)); if (!out) throw new Error(lastErr() + " @ " + JSON.stringify(ev)); return JSON.parse(M.UTF8ToString(out)); },
  };
}
