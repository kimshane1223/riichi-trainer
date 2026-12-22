# 리치마작 연습 (Riichi Trainer)

아이폰 가로 화면용 2D 탑뷰 리치마작 연습 게임. 4인 동풍전, 적도라, 상대 AI 3명. 개인 연습용.

- 실행: `public/` 폴더를 정적 호스팅하면 됩니다. 로컬 확인은 `python3 server.py` 후 `http://localhost:8770/`.
- 진행 단계: 1단계(실제 대국 + 마작탁 UI) 완료. 2단계에서 Miai AI 상대·추천 연동 예정.

## 사용한 오픈소스
- 규칙 엔진·AI: [@kobalab/majiang-core](https://github.com/kobalab/majiang-core), [@kobalab/majiang-ai](https://github.com/kobalab/majiang-ai) — MIT, © Satoshi Kobayashi. 원본은 `vendor-src/`, 라이선스는 각 폴더의 `LICENSE`. `tools/bundle.py`로 `public/vendor/majiang.js`에 묶음.
- 패 그림: [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) — CC0 (퍼블릭 도메인).
