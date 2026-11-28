# 57. CFOP 전체 OLL 57·PLL 21 강 계획

2026-11-29 사용자가 「계획만 상세하게 써서 나중에 해도 돼」로 미뤘다. 토큰에 여유가 생기면 하는 「미뤄 둔 큰 일」이다. 시작하는 세션은 이 문서, `docs/standing-rules.md` 1·2·2-1·3절, `docs/47-cube-design.md` 8-1·16-25·16-32·16-38을 먼저 읽는다.

## 1. 무엇을 왜, 왜 미루나

**규칙과 어긋난 곳.** CFOP 강의(`apps/web/src/cube/learn/lessons-cfop.ts`)의 마지막 강 「전체 OLL·PLL로 넓히기」(`fullSets`, id `cfop-full`)는 쪽이 둘뿐이다. 고르기 문제 하나(「PLL 21개부터 외워요」)와 해 보기 하나(「공식 훈련에서 익힌 PLL이 있으면 하나로, 모르면 2단계로」)다. 78가지 경우를 보여 주지 않고 「공식 훈련에서 하나씩 연습해 보세요」로 공식 연습에 넘긴다. 고정 규칙 1절과 어긋난다.

- 각 단계는 모든 경우를 가르친다. CFOP는 OLL 57·PLL 21 전부다. 공식 연습이나 다른 강의로 넘기지 않는다.
- 공식이 많은 단계는 윗면 평면도와 공식을 나란히 보이고, 누르면 그 공식을 훈련하고, 다 익혔는지 확인하는 절차를 둔다.
- 공식은 덩어리 짜임으로, 앞에서 배운 공식의 조합으로 가르친다.
- 가장 외우기 좋은 공식을 널리 쓰이는 가르침 자료를 근거로 고르고 출처를 적는다.

**왜 미루나.**
- 토큰: 강 열여섯, 공식 78개의 대조·덩어리 짜임, 새 장치 둘(묶음 열람 표, 다 익혔는지 확인)이라 서브에이전트 일고여덟 번이다(6절).
- 배우는 길은 끊기지 않는다. CFOP 강의의 십자·F2L 뒤 마지막 층은 「마지막 층을 공식으로」(2단계 OLL·PLL) 강의로 끝까지 맞출 수 있다. 전체 OLL·PLL은 더 빠르게 맞추는 다음 걸음이다.
- 2단계 강 나누기 뒤에 붙는다. 지금 다른 작업이 「마지막 층을 공식으로」 강을 걸음 넷(노란 십자·노란 면·코너 자리·엣지 자리)으로 나누고, 또 다른 작업이 해법 화면을 「단계 줄 아래 그 단계의 강」 꼴로 합치고 있다. 이 계획은 두 작업이 머지된 뒤의 모습(걸음 강, 단계 줄 아래 강)을 바탕으로 한다. 시작할 때 두 작업의 결과를 먼저 읽고, 그쪽이 정한 열람 표·덩어리 이름·쪽 꼴이 있으면 그대로 따른다.

## 2. 강 짜임

### 2-1. 단계 띠는 그대로, 강은 단계 줄 아래 여럿

CFOP 해법 카드 띠는 십자 → F2L → OLL → PLL이다(`solve-map.ts` `cfop.edges`). 바꾸지 않는다(1절 「해법의 단계 차례·구성은 사용자가 아는 것이 기준」). 단계와 강은 1:1이 아니라 한 단계 아래 강 여럿이다.

| 단계 줄 | 강 |
|---|---|
| 십자 | 「십자를 아래에서」(그대로) |
| F2L | 「F2L 짝 맞추기」(그대로) |
| OLL | 「전체 OLL·PLL로 넓히기」(다시 씀, OLL·PLL 두 줄 모두에 보임) + OLL 묶음 강 여덟 + 「OLL 57 한 번에 알아보기」 |
| PLL | 「전체 OLL·PLL로 넓히기」 + PLL 묶음 강 다섯 + 「PLL 21 한 번에 알아보기」 |

`solve-map.ts`의 길 `oll`·`pll`의 `lessons`에 새 강 id를 차례대로 넣는다(지금은 둘 다 `["cfop-full"]`).

**강의 목록 차례는 PLL 강 먼저**(기본안). 띠는 OLL → PLL이지만 배우는 차례는 PLL이 먼저다. 근거: J Perm은 전체 PLL을 평균 45초 안, 전체 OLL을 25초 안일 때 권한다. PLL은 21개이고 6개는 이미 안다. 지금 강 글과 `docs/map.json` 큐브 구역 ⓪-4(「PLL 먼저, 모양 묶음별 강」)도 같다. 강은 잠그지 않으니(1절) 차례는 권하는 차례일 뿐이다. 첫 강이 이 차례와 까닭을 말한다.

### 2-2. 묶음과 강

묶음 이름과 번호는 CubeSkills 표(Feliks Zemdegs·Andy Klise, 7절)로 확인했다. 사이트 자료(`algs-oll.ts` `OLL_GROUPS`, `algs-pll.ts` `PLL_GROUPS`)의 묶음은 이 표와 번호까지 같다. 다른 점은 하나다. CubeSkills는 번개 여섯(7·8·11·12·39·40)을 한 묶음으로 두고, 사이트는 작은 번개(7·8·11·12)와 큰 번개(39·40)로 나눴다. 강은 CubeSkills처럼 한 강으로 묶는다(자료의 `group` 값은 그대로 두어도 된다).

강 하나는 경우 여덟 개 안쪽으로 묶는다. CubeSkills가 「보인 차례대로 배우기를 권한다」고 적은 차례(OLL: 십자 → T → 네모 → C → W → 코너만 맞음 → P → I → 물고기 → 기사 → 어색한 → L → 번개 → 점)를 따른다.

**PLL 강(21)**

| 강(제목 안) | 묶음(CubeSkills 이름) | 경우 | 2단계에서 이미 아는 것 |
|---|---|---|---|
| PLL: 엣지만 바꾸기 | Permutations of Edges Only | Ua·Ub·H·Z | 넷 모두 |
| PLL: 코너만 바꾸기 | Permutations of Corners Only | Aa·Ab·E | 없음(2×2 처음 맞추기의 「위 층 코너 바꾸기」 `R' F R' B2 R F' R' B2 R2`가 Aa와 같다. 2×2를 배운 사람만 안다) |
| PLL: 이웃한 코너 둘 바꾸기 | Swap One Set of Adjacent Corners | T·Jb·F·Ja·Ra·Rb | T |
| PLL: 대각선 코너 둘 바꾸기 | Swap One Set of Diagonal Corners | Y·V·Na·Nb | Y |
| PLL: G 넷 | G Permutations(Double cycles) | Ga·Gb·Gc·Gd | 없음 |
| PLL 21 한 번에 알아보기 | — | 21 모두 | — |

**OLL 강(57)**

| 강(제목 안) | 묶음(CubeSkills 이름) | 번호 | 2단계에서 이미 아는 공식 |
|---|---|---|---|
| OLL: 엣지가 다 위를 볼 때 | All Edges Oriented Correctly(OCLL) | 21–27 | 일곱 모두(2단계 노란 면 공식 그대로) |
| OLL: T·네모·C·W | T-Shapes, Squares, C-Shapes, W-Shapes | 33·45, 5·6, 34·46, 36·38 | 45(`F (R U R' U') F'`, 2단계 노란 십자 가로줄 공식) |
| OLL: 코너만 맞음·P | Corners Correct Edges Flipped, P-Shapes | 28·57, 31·32·43·44 | 44(`f (R U R' U') f'`, 2단계 노란 십자 ㄱ자 공식) |
| OLL: 가로줄·물고기 | I-Shapes, Fish Shapes | 51·52·55·56, 9·10·35·37 | 없음 |
| OLL: 기사·어색한 모양 | Knight Move Shapes, Awkward Shapes | 13–16, 29·30·41·42 | 없음 |
| OLL: L | L-Shapes | 47–50·53·54 | 없음 |
| OLL: 번개 | Lightning Bolts | 7·8·11·12·39·40 | 없음 |
| OLL: 점 | No Edges Flipped Correctly | 1–4·17–20 | 2(`F (R U R' U') F' f (R U R' U') f'`, 2단계 노란 십자 점 공식. CubeSkills 제안 공식도 이것) |
| OLL 57 한 번에 알아보기 | — | 57 모두 | — |

**2단계 OLL·PLL 16개를 아는 사람이 새로 배우는 것.** 이미 아는 공식이 그대로 맞는 경우는 16개다: OLL 21–27·44·45·2, PLL Ua·Ub·H·Z·T·Y. 새로 외울 공식은 OLL 47·PLL 15, 모두 62개다. 다만 2단계에서 아는 것은 공식이지 모양 알아보기가 아니다. 예를 들어 2단계 가로줄 공식은 코너가 어떻든 쓰지만, OLL 45로 쓰려면 「T 모양」을 알아봐야 한다. 그래서 아는 16개도 강에서 모양 알아보기와 쥐는 법은 다시 짚고, 공식은 「2단계에서 쓴 ○○ 공식 그대로」로 잇는다. 열람 표에서 이 16개는 다른 표시 없이 공식 아래 덩어리 설명 첫 줄로만 알린다(3절 「불필요한 표시」).

`docs/47` 16-16 「CFOP 모양 이름과 공식 이름」(OLL 「H 모양」과 PLL 「H퍼뮤」를 나눠 쓰기, `course-terms.test.ts`)을 새 강 글에도 지킨다.

## 3. 강마다 들어갈 것

묶음 강 하나의 쪽 차례(PLL·OLL 같음):

1. **첫머리 맥락.** 한 일을 받고 바로 할 일로 간다. 예: 「이웃한 코너 둘이 바뀐 모양은 여섯 가지예요. T퍼뮤는 이미 알아요. 나머지 다섯을 T퍼뮤와 견주며 익혀 볼게요.」 「이번 강에서는」·「앞 단원에서」 같은 틀 문장은 쓰지 않는다(1절, `screen-words.test.ts`).
2. **묶음의 모든 경우 열람.** 경우마다 윗면 평면도(`AlgPicture`, 윗면 + 옆면 윗줄, PLL은 화살표) + 공식(수 칩과 내 키캡) + 덩어리 짜임 + 알아보는 법·쥐는 법 한 줄 + 「훈련」 단추. 첫 쪽에서 묶음 전체를 훑고(1절 「단계 첫머리에서 모든 경우를 미리 훑어」), 이어지는 쪽에서 하나씩 익힌다. 새 표 `SHEETS`(`learn/types.ts`)를 묶음마다 하나씩 두거나, 묶음 이름을 받는 표 하나로 둔다(구현 때 정함). `TwoLookSheets.tsx`·`BeginnerCasesSheet.tsx` 꼴을 따른다.
3. **경우마다 알아보는 법과 쥐는 법(앞쪽 기준).** 1절 쥐는 법 차례(무엇을 맞추나 → 기준 → 그 기준이 정한 자리에 오게 쥐기 → 공식)를 따른다. OLL·PLL의 기준은 조각 모양이다(「헤드라이트가 왼쪽에 오게」, 「위를 보는 노란 코너 블럭이 앞-왼쪽에 오게」). 쥐는 기준 고리(`focus`)는 그 조각에 두른다(`twist-first-focus.test.ts`와 같은 시험). 경우마다 윗면을 몇 번 돌려 쥐는지는 엔진으로 정해 자료에 둔다(공식 앞 윗면 돌리기). 지금 설명(`note`)이 있는 경우는 OLL 6·PLL 5, 모두 11개뿐이다. 78개 모두에 쓴다.
4. **공식 덩어리 짜임.** `LessonStep.chunks`(`AlgChunks.tsx`)로 덩어리마다 조각을 어떻게 옮기는지 보인다. 앞에서 배운 덩어리로 나뉘면 「앞에서 배운 ○○와 △△를 이어 친 것」으로 가르친다(1절). 사이트가 이미 가르친 덩어리: 수네·안티수네(2단계 노란 면), `F (R U R' U') F'`·`f (R U R' U') f'`(2단계 노란 십자), T퍼뮤·Y퍼뮤. `R U R' U'`와 `R' F R F'`는 2단계 공식 안에 들어 있지만(가로줄 공식, 노란 면 T 모양 `r U R' U' r' F R F'`) 따로 떼어 가르치지는 않았다. 첫 강이나 처음 나오는 강에서 덩어리로 먼저 세운다. 예:
   - OLL 33 = `(R U R' U') (R' F R F')`, OLL 48 = `F (R U R' U') (R U R' U') F'`(가로줄 공식 안의 덩어리를 두 번), OLL 51 = `f (R U R' U') (R U R' U') f'`, OLL 3·4 = `f (R U R' U') f'` + `U'`/`U` + `F (R U R' U') F'`, OLL 17 = `(R U R' U)` + `(R' F R F')` + `U2` + `(R' F R F')`(`R' F R F'`의 되풀이), OLL 41·42 = 수네·안티수네 + 2단계 가로줄 공식, PLL Jb·F = T퍼뮤를 바꾼 꼴(J Perm), PLL Y = 2단계에서 배운 그대로.
   - 덩어리 이름: 지금 사이트 강 글은 `R U R' U'`·`R' F R F'`에 이름을 붙이지 않았다. 2단계 강 나누기 작업이 이름을 정했으면 그대로 쓰고, 없으면 6절 물을 것 1번.
5. **누르면 그 공식 훈련.** 열람 표의 「훈련」은 그 경우 하나로 공식 훈련을 연다. 지금 `TrainApp`은 주소 `?set=`만 읽고(`?pick=mine` 별도), 「고른 것」(`picked`) 모드는 화면에서 고를 때만 쓴다. 주소 `?set=oll&case=oll-33`(여럿이면 쉼표)으로 「고른 것」을 채워 여는 인자를 새로 둔다. 강 끝 「이 공식 훈련하기」는 그 묶음 전체(`?set=oll&group=t,square,c,w`)로 잇는다.
6. **다 익혔는지 확인(새로 둠).** 지금은 확인 절차가 없다. 있는 것은 훈련 기록(`TrainBook`, 약한 것 다시 내기)과 내 공식 「익숙함으로 옮기기」 제안(내 공식으로 5번 잇달아, 평균이 묶음 기준 PLL 6초·OLL 5초 안, docs/47 8-1)뿐이다. 새 절차: 묶음의 모든 경우를 한 번씩 무작위 차례·무작위 윗면 돌리기로 내고, 공식을 보이지 않으며(힌트를 쓰면 그 경우는 실패), 경우마다 묶음 기준 시간 안에 맞추면 통과. 다 통과하면 그 묶음을 「다 익힘」으로 이 기기에 남기고, 틀린 경우만 다시 하기를 준다. 기준 시간은 「익숙함」과 같은 값을 쓴다. 자리는 공식 훈련의 새 모드(`?set=pll&group=adjacent&mode=check`)로 두고, 강의 마지막 쪽이 그리로 잇는다. 「한 번에 알아보기」 강은 21개·57개 전체 확인으로 잇는다. 저장은 새 키(예: `cube.algcheck.v1`, 겉모양 검사, 틀린 값은 버림)로 두고, 통과한 경우는 내 공식 버릇 상태를 바꾸지 않는다(사람이 정하는 칸이라).
7. **해 보기.** 묶음마다 해 보기 둘 이상: 열람한 경우 가운데 하나(정한 상황) + 묶음 안 무작위 경우 하나(섞기 규칙 새로, 예: `{ rule: "oll-group:t" }`, F2L이 맞고 윗면이 그 묶음 가운데 하나). 판정은 지금처럼 결과 모양(`oll`·`ll` 목표). 가리기는 OLL `oll`, PLL `pll`.

**첫 강 「전체 OLL·PLL로 넓히기」(id `cfop-full` 그대로, 다시 씀).** 2단계로 끝까지 맞출 수 있다는 것을 받고, 전체 공식이 무엇을 줄이는지(마지막 층 공식 네 번 → 두 번), 배우는 차례(PLL 먼저, 2-1), 2단계에서 이미 아는 16개, 78개를 묶음별 평면도로 훑기(이름 없이 생김새로)를 보인다. id를 그대로 두어 진도(`cube.learn.v1`)가 남는다. 옛 쪽 번호는 버린다(`progress.ts` `LESSON_RENAMES` 꼴은 필요 없음, 같은 id).

**「한 번에 알아보기」 강(OLL·PLL 하나씩).** 묶음을 가르는 법을 먼저 세운다. PLL은 헤드라이트 수(넷이면 엣지만, 하나면 이웃 코너 바꿈 또는 G, 없으면 대각선 또는 E·H·Z), 옆면 윗줄의 막대(같은 색 셋 줄). OLL은 위를 보는 노란 엣지 수(넷·둘·없음) → 둘이면 가로줄인지 ㄱ자인지 → 코너. 그다음 무작위 경우를 보고 묶음과 이름을 고르는 문제(그림 고르기 `quiz.pictures`), 끝에 전체 확인으로 잇는다.

**시험(강마다).** 용어 순서(`course-terms.test.ts`에 새 강 이어 읽기), 화면 글(`screen-words.test.ts`), 경우마다 쥐는 법·윗면 돌리기·공식이 그 경우를 푸는지(엔진, `practice/stages.test.ts`·`oll.test.ts`·`pll.test.ts`와 같은 방식), 덩어리를 이으면 공식과 같은지, 「앞에서 배운 ○○」로 부른 덩어리가 앞 강의에 실제로 있는지, 쥐는 기준 고리(`twist-first-focus.test.ts` 꼴), 묶음 강을 모두 합치면 OLL 57·PLL 21이 빠짐없이 한 번씩 나오는지.

## 4. 공식 고르기

**기준.** 사이트 자료(`algs-oll.ts`·`algs-pll.ts`의 대표 공식과 대안, `algs/candidates*.ts` 후보)를 바탕으로 하고, 바꿀 곳만 바꾼다.

1. 2단계에서 이미 아는 공식이 맞으면 그것(위 16개).
2. 아니면 앞에서 배운 덩어리로 나뉘는 것, 되풀이가 보이는 것(1절 「가장 외우기 좋은 것」). 지나치게 길지 않게(대표 공식보다 몇 수 길어도 덩어리로 나뉘면 이것, 크게 길면 대표 공식).
3. 같으면 CubeSkills 제안 공식(첫 줄). CubeSkills가 괄호로 나눈 덩어리를 짜임의 출발점으로 쓴다.
4. 손가락으로 치기 편한지는 기준이 아니다(1절).

고른 공식은 강 글과 자료의 대표 공식(`algs[0]`)을 같게 둔다(강에서 배운 공식이 훈련·열람·내 공식 기본값과 같아야 한다). 대표 공식을 바꾼 경우는 원래 공식을 대안으로 남긴다.

**첫 대조(2026-11-29, 사람이 눈으로).** 사이트 대표 공식과 CubeSkills 제안 공식이 같은 것이 대부분이고, 다른 곳 가운데 위 기준으로 바꿀 만한 것:
- OLL 2(사이트 대표 `r U r' U2 r U2 R' U2 R U' r'`, CubeSkills·2단계 점 공식 `F (R U R' U') F' f (R U R' U') f'`는 사이트 대안), OLL 3·4(사이트 대표는 `r'`·`M` 공식, CubeSkills 제안·사이트 대안은 `f (R U R' U') f'` + `U'`/`U` + `F (R U R' U') F'`), OLL 17(CubeSkills 제안은 사이트 대안 `R U R' U R' F R F' U2 R' F R F'`), OLL 51(사이트 `F U R U' R' U R U' R' F'`, CubeSkills `f (R U R' U') (R U R' U') f'`), OLL 44(사이트 대표 `F U R U' R' F'`, 2단계 ㄱ자 공식 `f R U R' U' f'`가 CubeSkills 제안).
- 그 밖에 사이트와 CubeSkills가 다른 곳(구현 때 위 기준으로 하나씩 본다): OLL 11·13·18·19·20·30·32·36·43·47·52·53·54, PLL Ua·Ub(사이트 대표는 M 공식, CubeSkills는 R·U 공식, 2단계에서 M 공식으로 배웠으니 그대로가 기본)·Z·H(같은 수, 덩어리 괄호만 다름)·Rb·Gb·Gd.
- 이 대조는 눈으로 한 것이라 구현 첫 걸음에서 엔진으로 다시 한다(같은 공식을 돌려 쥔 것인지, 윗면 돌리기까지 그 경우를 푸는지). 공식이 맞는지는 지금도 `oll.test.ts`·`pll.test.ts`가 본다.
- `algs-oll.ts`·`algs-pll.ts` 머리 주석은 「번호·묶음은 기억으로 옮겼고 바깥 자료와 대조하지 못했다(2026-11-04)」다. 이번 대조로 번호와 묶음이 CubeSkills 표와 같음을 확인했으니(번개 나눔만 다름), 구현 때 주석을 출처와 함께 고친다.

## 5. Cubie 앱 영향

- 앱 「공식 연습」 자료(`native/cube-core/src/practice_data.rs`)는 사이트 `practice/stages.ts`에서 만든 파일이고, 상황 id·이름·`group`·`algs`·고를 공식(`choices`)을 담는다. CI `native-parity`가 `learn/alg-sets.ts`·`cube/practice/`·`algs/candidates*.ts`를 본다.
- **강만 더하면 앱은 바뀌지 않는다.** 새 강·열람 표·훈련 주소 인자·다 익혔는지 확인은 사이트 화면이다.
- **대표 공식·이름·`group`을 바꾸면 앱도 바뀐다.** `CUBE_CORE_FIXTURES=write pnpm vitest run apps/web/src/cube/native/`로 코어 자료를 다시 만들고, 머지 뒤 HQ가 Cubie 새 판을 낸다(고정 규칙 5절, 묻지 않고 낸다). 대표 공식 순서만 바꿔도 앱 힌트에 보이는 공식이 바뀔 수 있다(`choices`는 키 비용으로 고르니 바뀌지 않을 수도 있다, 다시 만든 자료로 확인).
- 앱 힌트의 강 잇기(웹 `mini/hint-pick.ts`, 코어 `hint.rs`·`fixtures/hint.json`)는 지금 OLL·PLL을 2단계 강(`cfop-2look-*`)으로 잇는다. 전체 OLL·PLL 경우를 새 묶음 강으로 잇는 것은 이 계획에 넣지 않는다(기본은 그대로). 잇는다면 웹·코어를 함께 고치고 새 판이 필요하다.

## 6. 순서와 크기, 물을 것

대략 서브에이전트 일고여덟 번이다. 앞 두 작업(2단계 강 나누기, 해법 화면 합치기)이 머지된 뒤 차례대로 한다. 파일을 고치는 일은 `isolation: "worktree"`로 맡긴다.

1. **공식 대조표와 고르기**(한 번): 78개마다 사이트 대표·대안·후보, CubeSkills 제안, 고른 공식, 덩어리 짜임(앞에서 배운 덩어리 이름), 알아보는 법·쥐는 법·윗면 돌리기를 표로(git 밖 `private/` 비교 페이지 + 자료 파일 초안). 엔진으로 모두 확인. 끝 기준: 78개 모두 공식·덩어리·쥐는 법이 정해지고 시험이 통과.
2. **장치**(한두 번): 묶음 열람 표, 훈련 주소 `case`·`group` 인자, 다 익혔는지 확인 모드와 저장, 묶음 무작위 섞기 규칙. 끝 기준: 단위 시험과 화면 시험 `cube-train.spec.ts`에 인자·확인 모드, 휴대폰·PC 스크린샷.
3. **첫 강과 PLL 강 여섯**(한 번): 끝 기준: 3절 시험 통과, 지도 `pll` 길 `lessons`, 강의 목록 차례.
4. **OLL 강 아홉**(두 번, 넷·다섯씩): 끝 기준 같음, 지도 `oll` 길.
5. **처음 보는 독자 검토 두 번**(「F2L과 2단계 OLL·PLL까지 마친 사람」, 설명 없이 처음 나온 말·어디서 이어지는지 모르는 곳·서두 개념과 어긋난 곳)과 고침.
6. **비교 페이지로 사용자 확인**(고정 규칙 6절): 강마다 첫 쪽·열람 표·확인 화면을 찍어 나란히 둔 로컬 HTML(git 밖 `private/`).
7. 공식·이름을 바꿨으면 코어 자료 다시 만들기, 머지, Cubie 새 판(5절).

끝 기준(전체):
- CFOP 해법 화면 OLL 줄 아래 강 열, PLL 줄 아래 강 일곱(첫 강은 두 줄 모두). 묶음 강을 합치면 OLL 57·PLL 21이 빠짐없이 나오고 시험이 이를 확인한다.
- 모든 경우에 평면도·공식·덩어리·쥐는 법이 있고, 누르면 그 경우 훈련, 묶음마다와 전체에 다 익혔는지 확인이 있다.
- 고른 공식마다 출처(7절)나 고른 까닭(「2단계에서 배운 공식」, 「앞에서 배운 ○○와 △△」)이 자료 주석에 있다.
- 단계 띠는 십자 → F2L → OLL → PLL 그대로다.

**구현 시작 때 사용자에게 물을 것(그림 비교 페이지 하나로).**
1. 덩어리 이름: `R U R' U'`·`R' F R F'`에 이름을 붙여 부를지(2단계 강 작업이 이미 정했으면 묻지 않는다). 붙인다면 `R U R' U'`는 docs/56과 같은 「트위스트」, `R' F R F'`는 영어권 「sledgehammer」를 옮긴 이름이 후보다. 붙이지 않으면 「`R U R' U'` 덩어리」처럼 수로 부른다.
2. 강 짜임: PLL 강 먼저, OLL 묶음 여덟 강(2-2 표)으로 나누는 안이 괜찮은지. 해법의 구성은 사용자가 아는 것이 기준이라(1절) 새 구성을 머지 전에 확인한다.

## 7. 자료

- CubeSkills 「OLL Algorithms (Orientation of Last Layer)」, Feliks Zemdegs·Andy Klise, PDF https://www.cubeskills.com/uploads/pdf/tutorials/oll-algorithms.pdf (2026-11-29 받아 읽음): 묶음 열넷(All Edges Oriented Correctly, T-Shapes, Squares, C-Shapes, W-Shapes, Corners Correct Edges Flipped, P-Shapes, I-Shapes, Fish Shapes, Knight Move Shapes, Awkward Shapes, L-Shapes, Lightning Bolts, No Edges Flipped Correctly)과 묶음마다 번호, 경우마다 제안 공식(첫 줄)·대안·확률, 「괄호는 외우기 쉽게 덩어리를 나눈 것」, 「보인 차례대로 배우기를 권한다」.
- CubeSkills 「PLL Algorithms (Permutation of Last Layer)」, 같은 사람들, PDF https://www.cubeskills.com/uploads/pdf/tutorials/pll-algorithms.pdf (같은 날): 묶음 다섯(Permutations of Edges Only, Permutations of Corners Only, Swap One Set of Adjacent Corners, Swap One Set of Diagonal Corners, G Permutations), 제안 공식, 끝의 윗면 돌리기, 「보인 차례대로 배우기를 권한다」.
- J Perm 「Full OLL & PLL」 https://jperm.net/3x3/cfop/ll (같은 날): 전체 OLL은 평균 25초 안, 전체 PLL은 45초 안일 때 권함, OLL은 모양 하나씩(나머지 여럿은 아는 것의 거울), PLL은 「Jb와 F는 T를 바꾼 것」, PLL은 하루 많아야 둘·매일은 아니게, 덩어리(trigger) 보기.
- 확인 못 한 것: SpeedSolving 위키 OLL·PLL 쪽(403으로 막힘), J Perm 공식 표 `jperm.net/algs/oll`(화면을 스크립트로 그려 글로 읽히지 않음). ruwix 「Orient the Last Layer」는 번호 매김이 표준과 달라(18이 빠짐) 근거로 쓰지 않았다.
- 사이트 안: `learn/algs-oll.ts`·`algs-pll.ts`(78개 자료, 묶음), `algs-2look.ts`(2단계 16), `alg-sets.ts`(공식 훈련 묶음), `practice/stages.ts`(공식 연습 단계, 앱 자료의 원본), `components/TrainApp.tsx`(훈련, `pick` 모드), `algs/habit.ts`(익숙함 기준), `components/AlgPicture.tsx`·`AlgChunks.tsx`·`TwoLookSheets.tsx`·`BeginnerCasesSheet.tsx`(열람 표 꼴), docs/47 8-1(공통 틀·내 공식 일람표·버릇 훈련), 16-25(2단계 강의).
