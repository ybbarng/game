# 지도 갈림길 추천의 근거 (2026-12-08)

프로젝트 지도(`docs/map.json`)의 갈림길 추천(`recommend`)은 선택지(`options`) 가운데 하나와 글자가 똑같아야 한다. starship 지도 화면이 똑같은 선택지에만 ★을 달기 때문이다. 지도 형식(starship-map/1)의 갈림길에는 메모 칸이 없어, 추천 글에 붙어 있던 근거를 여기에 옮긴다. 시험 `scripts/map-fork-recommend.test.mjs`가 추천과 선택지가 똑같은지 본다.

아래는 2026-12-08에 추천을 선택지 글로 맞추며 옮긴 원래 추천 글이다. 「구역/갈림길」 차례는 지도 차례를 따른다.

| 구역/갈림길 | 지금 추천(선택지 글) | 원래 추천 글(근거) |
|---|---|---|
| platform-center/site-name | 새 이름 정하기 | 새 이름 정하기(brand.ts의 SITE 한 곳만 바꾸면 된다) |
| platform-presence/popularity | 날마다 바뀌는 번호로 하루 평균 사람 수 | 날마다 바뀌는 번호 |
| platform-ranking/ranking-forks | 추천대로 | ② + 끝 서명 빠진 판·표본만 서버 재계산, 친구 리그부터 |
| fairness-realtime/realtime-house-rules | 외칠 수 있는 시간 창(속도 겨루기 없음) | 외칠 수 있는 시간 창부터(원카드는 docs/42 B안: 본인 시간과 잡기 창을 겹치지 않게) |
| fairness-realtime/simul-forks | 추천대로(서버 없이, 측정 먼저, 원카드 → SET → 할리갈리) | 추천대로 |
| hwatu-gostop/gostop-rules | 고른 규칙 그대로 | 고른 규칙으로 해 보고 고치기 |
| hwatu-minhwatu/minhwatu-rules | 고른 규칙 그대로 | 고른 규칙으로 해 보고 고치기 |
| hwatu-nyrongppong/nyrongppong-rules | 고른 규칙 그대로(조커 없음, 스톱 10) | 조사해 고른 규칙으로 먼저 해 보고 고치기 |
| card-onecard/onecard-forks | 추천대로(겹치지 않는 창, …) | 추천대로 |
| card-onecard/onecard-shout-both | 둘 다(한 누름으로 미리 외침과 잡기, 지금 기본값) | 둘 다(사람이 두 번 누를 까닭이 없고, 컴퓨터 계획 하나로 둘 다 된다. docs/42 12-5 1번) |
| ops-deploy/old-dns | 지운다 | 지운다(이미 404, 쓰는 사람 없음) |
| next-games/next-game-order | 숫자야구·배틀십(약속 후 공개) | 숫자야구·배틀십(작고 약속 후 공개를 판 게임 틀에 붙여 보는 첫 사례) |
| next-commit-reveal/baseball-defaults | 고른 기본값 그대로 | 고른 기본값으로 해 보고 고치기 |
| next-yut/yut-rule-defaults | 지금 기본값(빽도 있음, …) | 지금 기본값 |
| next-cube/cubie-user-check | 직접 해 보고 고칠 점 알려 주기 | 직접 해 보고(docs/47 15-10 명령) PR |
| next-cube/cubie-013-check·cubie-016-check·cubie-019-check·cubie-screen-change-check | 직접 해 보고 고칠 점 알려 주기 | 직접 해 보고 판 만들기 |
| next-cube/cube-forks | 추천대로(같은 섞기 대결, …) | 추천대로 |
| next-cube/cube-controls | 양손 키보드 기본(x·y·z도 키), 마우스는 보기 돌리기만 | 양손 키보드 기본, 마우스 큐브 돌리기는 사용자 배치에서 켤 수 있게(docs/47 4-2) |
| next-cube/cube-ia-1-review | 직접 보고 고칠 점 알려 주기 | 직접 보고 PR |
| next-cube/cubie-windows-native | 윈도우 Tauri로 먼저 + 네이티브는 코어부터 차근차근 | 윈도우 Tauri로 먼저 + 네이티브는 코어부터(docs/52 5·6절) |
| next-cube/cube-keymap-review | 안 2: T·B = M'·M, … | 안 2, 숫자 뒤 면 키는 α(넓게) |
| next-galaxy/galaxy-forks | 추천대로(거래 한 번 제안·받기/거절, …) | 추천대로(사용자 지시로 추천안으로 구현 시작, 2026-11-03) |
| next-party/party-server-place | 별도 컨테이너 apps/party-server | 별도 컨테이너(별 따기 배포 시간 창·운영과 섞이지 않고, 행사가 없으면 자원이 거의 0) |
| next-party/party-identity | 이름만(기본) + 주최자 명단 고르기(선택) | 이름만 + 명단 선택(행사는 얼굴이 신원, 등록증은 1인 1몫을 보장하지 못하면서 처음 온 사람 비용만 큼) |
| next-party/party-first | 공통 틀 + 사다리·경품 추첨 + 가위바위보 전원 대 진행자 | 같은 글 + (입력 없는 봉인 → drand부터 확인, 약속 뒤 공개는 다음 걸음) |
| next-party/party-name | 다 같이(/party) | 다 같이 |
| next-lotto/lotto-forks | 작게 시작(친구 범위, 6/45, 매시) | 작게 시작 |
| next-lotto/stardraw-deploy | 추천대로(다음 정시, …) | 추천대로 |
| next-lotto/stardraw-publish | 릴리스만 | 릴리스만(되돌리기 쉽고 배포 기록이 사이트 밖에 남는다). npm은 검사기를 쓰는 사람이 생기면 |
| next-lotto/stardraw-director-key | 지금 지정 | 지금 지정(정식 시작 예약도 화면으로 하려면 3회차 전에 국장이 돼 있어야 한다) |
| next-lotto/stardraw-qual-login | 추천 없음 | 보류(사용자). 정하기 전에는 초대 코드 방식으로 같은 흐름을 시험할 수 있다 |
| next-lotto/stardraw-qual-period | 분기(3개월) | 분기(증서·백업을 모두 잃은 사람이 기다리는 시간과 떠난 사람의 자격이 남는 시간이 짧다) |
| next-lotto/stardraw-qual-backup | 기기 안 저장본만 PRF로 잠그고, … | 기기 안 저장본만 잠그기(문서 기본값) |
| next-lotto-notify/notify-push | 클로즈 베타 반응 뒤 다시(하면 익명·이번 관측만·접수증에서 묻기, …) | 클로즈 베타 반응 뒤 다시(하면 익명·이번 관측만) |
| next-hidden/hidden-order | 공통 틀 + 라이어 먼저 | 공통 숨은 편 틀을 라이어로 시험한 뒤 C |
| next-hidden/hidden-first | 3판 결과로 관문(G1~G7)을 넘는 게임 | 3판 결과로 관문을 넘는 게임(전의 「어느 안부터」·「세계관」 갈림길은 열 게임 3판으로 바뀌어 닫음) |

맞출 선택지가 분명하지 않았던 것:
- `platform-ranking/ranking-forks`: 원래 추천 「② + …」가 선택지 「추천대로」·「하나씩 정하기」 어디에도 없는 안을 말한다. 추천안을 적은 것으로 보고 「추천대로」에 맞췄다.
- `next-lotto/stardraw-qual-login`: 원래 추천 「보류」는 세 선택지 어디에도 없어 추천을 비웠다(갈림길은 이미 정해짐).
- `next-hidden/hidden-order`: 원래 추천의 「C」는 같은 구역 요약(summary)의 셋째 안 「도깨비 장터」다. 원래 추천은 「공통 숨은 편 틀을 라이어로 먼저 시험하고 그다음 도깨비 장터」라는 뜻이라, 「공통 틀 + 라이어 먼저」에 맞췄다(뒤에 도깨비 장터를 만든다는 차례는 이 표에만 남는다).

뜻이 일부 빠지거나 달라진 것(둘 다 이미 정해진 갈림길이라 지도 화면의 결정에는 영향이 없다):
- `next-cube/cube-keymap-review`: 원래 추천은 「안 2, 숫자 뒤 면 키는 α(넓게)」다. 선택지 「안 2」의 글 「숫자 = 몇 번째 층」은 docs/53 11·225행의 β(표기와 같게, `3` I = 3R) 쪽으로 읽힌다. α(넓게, `3` I = 3Rw)를 뜻하는 선택지는 없어, 추천 글이 원래 뜻과 다르다. 실제로 정해진 배치는 고정 규칙 2-1절 「키 배치 두 손」이다.
- `next-cube/cube-controls`: 원래 추천의 「마우스 큐브 돌리기는 사용자 배치에서 켤 수 있게(docs/47 4-2)」가 선택지 글 「마우스는 보기 돌리기만」에는 없다.
