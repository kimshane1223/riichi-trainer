# 리치마작 연습 (Riichi Trainer)

아이폰 가로 화면에서 쓰는 2D 탑뷰 리치마작 연습 게임입니다. 개인 연습용입니다.
- 규칙: 4인 동풍전, 적도라 있음.
- 상대 AI 3명은 Miai가 맡습니다.
- 내 차례에는 Miai가 추천하는 행동과 한 줄 해설을 화면에 표시합니다.
- 도움 방식은 메뉴에서 고릅니다: 학습(바로 보기, 기본) / 훈련(패를 고른 뒤 보기) / 실전(숨김).

## 한 줄 해설
- 샹텐·유효패·현물·대기는 규칙으로 계산한 사실이고, 공수 상태와 "이번 패 위험"은 Miai의 화료·방총 예측을 씁니다.
- 공수 상태(공격 지속 / 조심하며 진행 / 수비 우선)의 기준값은 `public/js/coach.js`의 `COACH`에 있는 **실험값**입니다. 최적 전략의 증명이 아닙니다.
- 근거가 어긋나면 상태를 숨기고 확인된 사실만 보여 줍니다.

## 실행
- 배포: `public/` 폴더를 정적 호스팅하면 됩니다.
- 로컬 확인: `python3 server.py`를 실행한 뒤 `http://localhost:8770/`에 접속합니다.
- 첫 실행 때 Miai 모델(약 41MB)을 내려받아 브라우저에 저장합니다. HTTPS에서는 Cache Storage, 그 밖의 환경에서는 IndexedDB를 씁니다.
- 모델을 불러오지 못하면 상대는 kobalab AI로 바뀌고 추천은 표시하지 않습니다. 이 상태는 화면 왼쪽 위에 표시됩니다.

## 구조
- `public/js/app.js`: 화면과 사람 플레이어.
- `public/js/mjai.js`: kobalab 메시지를 mjai 이벤트로 바꾸고, Miai 응답을 kobalab의 합법 행동과 대조합니다.
- `public/js/players.js`: Miai 상대 AI와 추천 기능.
- `public/js/coach.js`: 한 줄 해설(상태 판정, 선택 비교, 텐파이 대기).
- `public/miai/worker.js`: 하나의 Worker 안에서 모델 1개와 좌석별 세션 4개를 운영합니다.
  - 세션은 대국이 바뀌어도 다시 씁니다.
  - 사용자 추천 세션을 먼저 처리하며, 좌석별 이벤트 순서는 유지합니다.
- `tools/`: 검사용 스크립트입니다(Deno). selfplay(자동 대국), unit_mjai(변환 단위 검사), unit_coach(해설 단위 검사), coach_selfplay(실제 대국 문장 대조), compare_wasm(WASM 빌드 비교), bench_wasm(속도 측정).

## 사용한 구성 요소 (전체 고지는 `public/miai/LICENSES.txt`)
- **AI 모델: Miai Mahjong by nanomena**, https://riichi.miai.moe/
  - 버전: `riichi-4p-2612`. 공식 v2612 릴리스의 SHA256SUMS와 일치합니다.
  - 라이선스: Miai Model License 1.0. 원문은 `public/miai/MODEL-LICENSE.txt`에 있습니다.
  - 모델은 앱 소스와 별도의 라이선스를 따릅니다.
- **추론 엔진: [Mikiri](https://github.com/nanomena/mikiri)** (MIT)
  - 공식 커밋 `5437f90`을 `bindings/web/build_wasm.sh`와 Emscripten 7.0.5로 빌드했습니다.
  - 로컬 수정이 하나 있습니다. WASM SIMD 행렬 곱을 저장소의 NEON 4×4 타일 방식으로 옮겼습니다(`vendor-src/mikiri-wasm-gemm.patch`).
  - 이 수정으로 속도가 약 2.3배 빨라졌습니다. 기존 12개 상황에서 결과는 12/12 일치했습니다.
- **규칙 엔진과 대체 AI: [@kobalab/majiang-core](https://github.com/kobalab/majiang-core), [@kobalab/majiang-ai](https://github.com/kobalab/majiang-ai)** (MIT, © Satoshi Kobayashi)
  - 원본은 `vendor-src/`에 있습니다.
- **패 그림: [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)** (CC0)
