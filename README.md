# 듣는 점수판

배구 경기에서 "빨강 득점", "파랑 득점"을 외치면 점수가 올라가는 태블릿용 점수판입니다.
소리는 기기 안에서만 처리하며, 외부 라이브러리 없이 동작합니다.

## 파일
- `index.html`: 점수판, 목소리 등록, 인식 시험 화면
- `src/game.js`: 경기 규칙(점수, 세트, 코트 교체, 서브 순서)
- `src/kws.js`: 단어 인식 엔진(특징 추출, 신경망 학습, 실시간 감지)
- `src/train-worker.js`: 화면이 멈추지 않도록 학습을 따로 돌리는 작업자
- `test/game.test.js`: 경기 규칙 시험(`node --test test/game.test.js`)
- `test/gym-sim.js`: 모의 체육관 소음 실험
- `test/serve.js`: PC에서 열어보기

## 다른 PC에서 이어서 작업하기
    git clone https://github.com/volleyball2026/listening-scoreboard.git
    cd listening-scoreboard
    node test/serve.js

브라우저에서 http://localhost:8765 를 엽니다. 마이크는 localhost 또는 https 주소에서만 됩니다.

작업 전에는 `git pull`, 작업 후에는 커밋하고 `git push` 합니다.
녹음과 학습 결과는 브라우저마다 따로 저장되며 저장소에는 올라가지 않습니다.

## 소음 실험
    node test/gym-sim.js <합성음성 폴더> red2,blue2 8 3

폴더에는 16kHz 모노 WAV가 필요합니다. `red2_0.wav`, `blue2_0.wav`(외침)와 `neg0_0.wav`~`neg24_*.wav`(다른 말) 형식이며, 저장소에는 들어 있지 않습니다.

## 현재 상태 (2026-12-29)
- 합성 음성 한 명으로만 검증했습니다. 외침이 소음보다 5dB 이상 크면 94~100% 인식, 8분에 헛점수 0~3번(확신 기준 80%)입니다.
- 세트 점수, 코트 교체, 서브 순서가 들어 있습니다. 세트가 끝나면 다음 세트가 자동으로 시작되고 첫 서브 팀이 바뀝니다.
- 실제 사람 목소리와 체육관 소음 검증이 남아 있습니다.

## 다음 할 일
1. 체육관 시험 녹음으로 인식률을 다시 재고 조정
