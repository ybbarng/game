// 3×3 「공식 하나로 맞추기」 강 일곱(docs/56). 트위스트(R U R' U')와 역트위스트(U R U' R'), 그 왼손 꼴만으로 모든 단계를
// 맞춘다. 예외는 노란 십자의 F·F' 한 쌍 감싸기 하나다(docs/56 7-5). 단계 차례는 기준 영상(굿맨의 큐브 이야기) 그대로다:
// 흰 십자(3×3 처음 맞추기 강으로 잇는다) → 첫 층 코너 → 둘째 층 엣지 → 노란 십자 → 위 엣지 위치 → 위 코너 방향 → 위 코너
// 위치. 첫 강은 트위스트·역트위스트와 쥐는 방향을 세운다. 단계마다 첫머리에서 모든 경우를 그림으로 훑고(beginner-cases.ts
// `beginner-oa-*`), 경우마다 「이 모양이면 → 이렇게 쥐고 → n번」으로 닫는다. 경우와 공식·횟수의 원본은 one-alg-path.ts이고,
// 쪽의 모범 답은 그 규칙이 같은 상황에서 내는 수와 같다(one-alg-lessons.test.ts). 쥐는 기준 고리도 그 규칙이 고른다.
import { solvedCube } from "@game/cube-engine";

import { play } from "./beginner-path";
import { setupFor } from "./notation";
import {
  BACK_TWIST,
  CORNER_CYCLE,
  EDGE_CYCLE,
  EDGE_FLIP,
  LEFT_BACK_TWIST,
  LEFT_TWIST,
  type OneAlgStageId,
  oneAlgGrip,
  oneAlgPick,
  reps,
  SECOND_LEFT,
  SECOND_RIGHT,
  TWIST,
} from "./one-alg-path";
import type { Course, Lesson, LessonStep } from "./types";

const T = TWIST;
const F4 = EDGE_FLIP;
const C = EDGE_CYCLE;
const CC = CORNER_CYCLE;
const t = (k: number) => reps(T, k);

/** 흰 면 아래(노란 면 위)로 쥐고 이 풀이로 맞는 시작 상황 */
const flip = (solution: string) => ({ alg: setupFor(solution, "z2") });
/** 흰 면 위(노란 면 아래)로 쥐고 이 풀이로 맞는 시작 상황(위 코너 방향) */
const down = (solution: string) => ({ alg: setupFor(solution) });

/** 그 상황에서 규칙이 고르는 쥐는 기준 고리(`focus`)와, 기준이 자리면 맞출 조각(`pick`, 시연에만) */
function ring(
  stage: OneAlgStageId,
  setup: { alg: string },
  demo = false,
): Pick<LessonStep, "focus" | "pick"> {
  const s = play(solvedCube(3), setup.alg);
  const focus = oneAlgGrip(stage, s);
  const pick = demo ? oneAlgPick(stage, s) : [];
  return {
    ...(focus.length ? { focus } : {}),
    ...(pick.length ? { pick } : {}),
  };
}

// 경우별 상황(풀이의 거꾸로로 만든다). 시험이 규칙으로 푼 수가 풀이와 같은지 본다
/** 첫 층 코너: 남은 흰 코너 블럭 둘이 아래 층에서 서로 자리를 바꿔 들어감 → 하나를 꺼내고 위 층 경우대로 */
export const CORNER_STUCK = `y ${T} y2 U2 ${T} y2 U2 ${T}`;
/** 첫 층 코너: 잘못 든 블럭이 이미 앞-오른쪽 아래에 있음 */
export const CORNER_STUCK_HELD = `${T} y2 U2 ${T} y2 U2 ${T}`;
/** 둘째 층: 앞-오른쪽 엣지 블럭이 제자리에서 뒤집힘 → 앞에서 넣기로 빼고 U2 → 앞에서 넣기 */
export const SECOND_STUCK = `${SECOND_RIGHT} U2 ${SECOND_RIGHT}`;
/** 노란 십자: ㄱ자(뒤와 왼쪽) → 한 번 → 가로 일자 → 한 번 */
export const EO_ELL = `${F4} ${F4}`;
/** 노란 십자: 점 → 한 번 → ㄱ자(앞과 오른쪽) → U2로 뒤와 왼쪽 → 두 번 */
export const EO_DOT = `${F4} U2 ${F4} ${F4}`;
/** 위 엣지 위치: 앞 하나만 맞고 오른쪽 블럭이 갈 곳이 왼쪽 → 두 번 */
export const EP_LEFT = `${C} ${C}`;
/** 위 엣지 위치: 둘이 이웃해 맞음 → 윗면을 돌려 하나만 맞게, 맞은 것을 앞으로 쥐고 한 번 */
export const EP_ADJACENT = `U y' ${C}`;
/** 위 엣지 위치: 하나만 맞는 자리가 없음(마주 보는 둘) → 하나도 안 맞게 한 번 → 앞에 두고 두 번 */
export const EP_PAIRS = `U ${C} y2 ${C} ${C}`;
/** 위 코너 방향: 노란색이 오른쪽 하나(두 번), 아랫면을 돌려 노란색이 앞인 다음 블럭(네 번) */
export const TW_TWO = `${t(2)} D ${t(4)}`;
/** 위 코너 방향: 노란색이 오른쪽인 블럭 셋 */
export const TW_THREE = `${t(2)} D ${t(2)} D ${t(2)}`;
/** 위 코너 위치: 앞-오른쪽 위 하나만 제자리, 앞-왼쪽 위 블럭이 갈 곳이 뒤-왼쪽 위 → 두 번 */
export const PLACE_LEFT = `${CC} ${CC}`;
/** 위 코너 위치: 제자리 코너 블럭 없음 → 한 번 → 하나 → y로 쥐고 한 번 */
export const PLACE_NONE = `${CC} y ${CC}`;

/**
 * 첫 강: 이 해법의 공식 이름 넷(트위스트·역트위스트·왼손 트위스트·왼손 역트위스트)을 손으로 익힌다. 그 뒤 강은 이 이름으로
 * 공식을 나눠 가르치니, 검색으로 바로 온 사람의 강 머리가 이 강을 먼저 볼 강으로 가리킨다(docs/47 16-83)
 */
export const INTRO_ID = "333-one-alg-intro";

const intro: Lesson = {
  id: INTRO_ID,
  size: 3,
  title: "트위스트·역트위스트와 쥐는 방향",
  summary:
    "모든 단계에 쓸 네 수짜리 공식과 그 거꾸로, 왼손 꼴을 익혀요. 큐브를 돌려 쥐면 같은 손동작이 다른 면을 돌린다는 것도 봐요.",
  steps: [
    {
      kind: "turn",
      body: "네 수짜리 공식 하나로 큐브를 처음부터 끝까지 맞춰요. 공식은 R U R' U'예요. 오른쪽 층을 올리고, 윗면을 돌리고, 오른쪽 층을 내리고, 윗면을 되돌려요. 이 네 수를 「트위스트」라고 불러요. 직접 한 번 쳐 보세요.",
      alg: T,
      passedText:
        "오른쪽 층과 위 층의 블럭 몇 개가 자리를 옮겼어요. 다음 쪽에서 되돌려요.",
    },
    {
      kind: "turn",
      body: "트위스트를 끝에서부터 거꾸로 친 U R U' R'을 「역트위스트」라고 불러요. 거꾸로 칠 때는 수의 차례를 끝에서부터 읽고, 수마다 '를 붙이거나 떼요. 윗면을 돌리고, 오른쪽 층을 올리고, 윗면을 되돌리고, 오른쪽 층을 내려요. 트위스트를 한 번 친 큐브에 역트위스트를 쳐 보세요.",
      setup: { alg: T },
      alg: BACK_TWIST,
      passedText: "처음 모습으로 돌아왔어요. 역트위스트는 트위스트를 되돌려요.",
    },
    {
      kind: "demo",
      body: "트위스트를 여러 번 이어 치면 어떻게 될까요? 세 번 치면 큐브가 흐트러진 것처럼 보이지만, 세 번 더 쳐서 여섯 번이 되면 처음 모습으로 돌아와요. 이 해법은 「트위스트를 몇 번」으로 맞추는데, 여섯 번이면 제자리라는 것이 모든 단계의 바탕이에요. 아래처럼 공식을 끊어 읽는 묶음을 「덩어리」라고 불러요.",
      alg: t(6),
      chunks: [
        {
          moves: t(3),
          says: "트위스트 세 번이에요. 코너 블럭 몇 개가 자리를 바꿨어요.",
        },
        {
          moves: t(3),
          says: "세 번 더, 모두 여섯 번이에요. 큐브가 처음 모습으로 돌아와요.",
        },
      ],
    },
    {
      kind: "demo",
      body: "트위스트 세 번을 자세히 봐요. 엣지 블럭은 모두 제자리에 그대로 있어요. 코너 블럭 두 쌍만 서로 자리를 바꿔요. 앞-오른쪽 위와 앞-오른쪽 아래가 한 쌍, 뒤-왼쪽 위와 뒤-오른쪽 위가 한 쌍이에요. 노란 고리가 그 넷이에요. 이렇게 「몇 번 치면 어느 조각이 어디로 가나」를 아는 것이 이 해법이에요.",
      focus: ["UFR", "DFR", "UBL", "UBR"],
      alg: t(3),
    },
    {
      kind: "quiz",
      body: "트위스트를 몇 번 치는지 세어 봐요.",
      quiz: {
        question:
          "맞춘 큐브에 트위스트를 몇 번 치면 다시 처음 모습으로 돌아올까요?",
        choices: ["세 번", "네 번", "여섯 번"],
        answer: 2,
        why: "여섯 번이면 처음 모습이에요. 세 번이면 코너 블럭 두 쌍이 자리를 바꾼 채예요.",
      },
    },
    {
      kind: "turn",
      body: "같은 손동작을 왼손으로도 해요. 오른쪽 층 대신 왼쪽 층을 돌리고, 도는 방향은 모두 반대예요. L' U' L U, 왼쪽 층을 올리고, 윗면을 반대쪽으로 돌리고, 왼쪽 층을 내리고, 윗면을 되돌려요. 이것을 「왼손 트위스트」라고 불러요. 쳐 보세요.",
      alg: LEFT_TWIST,
      passedText: "왼쪽 층과 위 층의 블럭 몇 개가 자리를 옮겼어요.",
    },
    {
      kind: "turn",
      body: "왼손 트위스트도 거꾸로 칠 수 있어요. U' L' U L, 「왼손 역트위스트」라고 불러요. 왼손 트위스트를 한 번 친 큐브에 쳐서 되돌려 보세요.",
      setup: { alg: LEFT_TWIST },
      alg: LEFT_BACK_TWIST,
      passedText:
        "처음 모습으로 돌아왔어요. 트위스트, 역트위스트, 왼손 트위스트, 왼손 역트위스트, 이 넷이 이 해법의 손동작이에요. 뒤 강에서는 이 넷을 큐브를 돌려 쥐고 앞면이나 뒷면에 치기도 하고, 뒤에 나올 한 단계에서만 F·F'로 감싸요.",
    },
    {
      kind: "demo",
      body: "같은 트위스트라도 큐브를 어떻게 쥐느냐에 따라 돌아가는 면이 달라져요. 큐브 전체를 y'로 돌려 쥐면 처음의 앞면이 오른쪽에 와요. 그대로 트위스트를 치면, 처음 쥔 모습으로 보면 앞면과 윗면을 돌린 셈이에요. 뒤 강에서 큐브를 돌려 쥐고 같은 트위스트를 치는 일이 많아요.",
      alg: `y' ${T}`,
      chunks: [
        {
          moves: "y'",
          says: "큐브 전체를 돌려 쥐어요. 처음의 앞면이 오른쪽으로 가요.",
        },
        {
          moves: T,
          says: "손동작은 그대로 트위스트예요. 오른쪽에 온 처음의 앞면과 윗면이 돌아가요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "쥐는 방향을 바꿔 봐요.",
      quiz: {
        question:
          "큐브를 y'로 돌려 쥐고 트위스트를 치면, 처음 쥔 모습에서 보면 어느 면을 돌린 걸까요?",
        choices: ["앞면과 윗면", "오른쪽 면과 윗면", "앞면과 아랫면"],
        answer: 0,
        why: "y'로 돌려 쥐면 처음의 앞면이 오른쪽에 와요. 트위스트는 오른쪽 층과 윗면을 돌리니, 처음의 앞면과 윗면이 돌아가요.",
      },
    },
    {
      kind: "try",
      body: "트위스트를 세 번 쳐서 코너 블럭 두 쌍을 바꿔 놓은 큐브예요. 트위스트를 몇 번 더 치면 처음 모습이 될지 세어 보고 쳐서 맞춰 보세요.",
      setup: { alg: t(3) },
      alg: t(3),
      goal: "solved",
    },
  ],
};

const corners: Lesson = {
  id: "333-one-alg-corners",
  size: 3,
  title: "첫 층 코너",
  summary:
    "흰 면을 아래로 두고 흰 코너 블럭 넷을 넣어 첫 층을 맞춰요. 넣을 자리를 앞-오른쪽 아래로 쥐고 트위스트를 한 번에서 다섯 번 쳐요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "흰 십자를 만들었어요. 이제 큐브를 위아래로 뒤집어(z2) 흰 면을 아래로 두고, 흰 코너 블럭 넷을 넣어 첫 층을 맞춰요. 흰 면 쪽 층을 「첫 층」, 그 바로 위 가운데 층을 「둘째 층」이라고 불러요. 흰 코너 블럭의 제자리는 흰 센터와 나머지 두 색의 센터가 만나는 아래 구석이에요. 넣을 코너 블럭을 하나 고르고, 그 블럭이 들어갈 자리를 찾아요. 그 자리가 앞-오른쪽 아래에 오게 큐브 전체를 옆으로 돌려 쥐어요. 앞으로 「돌려 쥐어요」는 이렇게 큐브 전체를 옆으로 돌리는 것이에요.\n자리가 뒤-오른쪽 아래면 y, 앞-왼쪽 아래면 y', 뒤-왼쪽 아래면 y2예요. 그다음 윗면을 돌려 코너 블럭을 그 바로 위(앞-오른쪽 위)로 데려와요. 들어갈 자리에 다른 흰 코너 블럭이 잘못 들어 있어도 괜찮아요. 넣으면 그 블럭이 위 층으로 빠져나와요.",
      setup: flip(T),
      mask: "first-layer",
      quiz: {
        question: "앞-오른쪽 위에 온 흰 코너 블럭의 흰색은 어느 쪽을 볼까요?",
        choices: ["오른쪽", "위", "앞"],
        answer: 0,
        why: "흰색이 오른쪽을 봐요. 트위스트 한 번이면 넣어지는 모양이에요.",
      },
    },
    {
      kind: "quiz",
      body: "흰 코너 블럭은 어디에 있든 그림의 여섯 경우 가운데 하나예요. 앞-오른쪽 위에서 흰색이 오른쪽·위·앞을 보는 셋, 제자리에 들었는데 흰색이 옆(오른쪽·앞)을 보는 둘, 아래 층 다른 자리에 잘못 들어간 하나예요. 여섯 경우 모두 트위스트 하나로 넣고, 치는 횟수만 달라요.",
      setup: flip(T),
      mask: "first-layer",
      sheet: "beginner-oa-corners-look",
      quiz: {
        question: "지금 큐브의 흰 코너 블럭은 어느 경우일까요?",
        choices: ["위 층, 흰색이 오른쪽", "제자리, 흰색이 오른쪽"],
        answer: 0,
        why: "앞-오른쪽 위에 있고 흰색이 오른쪽을 봐요.",
      },
    },
    {
      kind: "demo",
      body: "넣을 블럭은 앞-오른쪽 위의 흰 코너 블럭이에요. 들어갈 자리는 흰 센터와 두 색 센터가 만나는 아래 구석이고, 그 자리가 앞-오른쪽 아래에 오게 쥐었어요. 흰색이 오른쪽을 보면 트위스트를 한 번 쳐요. 코너 블럭이 제자리로 내려가며 흰색이 아래를 봐요.",
      ...ring("corners", flip(T), true),
      setup: flip(T),
      alg: T,
      mask: "first-layer",
    },
    {
      kind: "demo",
      body: "트위스트 한 번마다 코너 블럭은 앞-오른쪽 위와 앞-오른쪽 아래를 오가며, 다 맞은 모양까지 여섯 모양을 차례로 돌아요(경우 그림의 위 층 셋·제자리 둘과 다 맞은 모양). 여섯 번이면 처음 모양이에요. 그래서 지금 모양에서 다 맞는 모양까지 남은 횟수가 칠 횟수예요. 지금은 앞-오른쪽 위에서 흰색이 앞을 봐요. 다섯 번을 쳐서 한 번마다 어느 모양이 되는지 보세요.",
      ...ring("corners", flip(t(5)), true),
      setup: flip(t(5)),
      alg: t(5),
      mask: "first-layer",
      chunks: [
        {
          moves: T,
          says: "1번: 제자리로 내려가요. 흰색은 앞을 봐요(제자리, 흰색이 앞).",
        },
        {
          moves: T,
          says: "2번: 다시 위로 올라와요. 흰색이 위를 봐요(위 층, 흰색이 위).",
        },
        {
          moves: T,
          says: "3번: 제자리로 내려가요. 흰색은 오른쪽을 봐요(제자리, 흰색이 오른쪽).",
        },
        {
          moves: T,
          says: "4번: 위로 올라와요. 흰색이 오른쪽을 봐요(위 층, 흰색이 오른쪽).",
        },
        {
          moves: T,
          says: "5번: 제자리에 바르게 들어가요. 흰색이 아래를 봐요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "그림은 여섯 경우와 칠 횟수예요. 위 층에서 흰색이 오른쪽이면 한 번, 위면 세 번, 앞이면 다섯 번이에요. 제자리에서 흰색이 오른쪽이면 두 번, 앞이면 네 번이에요. 아래 층 다른 자리에 잘못 들어간 블럭은 그 블럭을 앞-오른쪽 아래로 쥐고 한 번 쳐서 위 층으로 꺼내요.",
      setup: flip(t(3)),
      mask: "first-layer",
      sheet: "beginner-oa-corners",
      quiz: {
        question:
          "앞-오른쪽 위의 흰 코너 블럭이 흰색이 위를 봐요. 트위스트를 몇 번 칠까요?",
        choices: ["한 번", "세 번", "다섯 번"],
        answer: 1,
        why: "흰색이 위인 모양에서 다 맞는 모양까지 세 번이 남아요.",
      },
    },
    {
      kind: "try",
      body: "흰색이 위를 보는 코너 블럭이 들어갈 자리는 이미 앞-오른쪽 아래에 있어요. 윗면을 돌려 블럭을 그 바로 위로 데려와 넣어 보세요.",
      ...ring("corners", flip(`U ${t(3)}`)),
      setup: flip(`U ${t(3)}`),
      alg: `U ${t(3)}`,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "try",
      body: "이번엔 들어갈 자리가 앞-오른쪽 아래가 아니에요. 그 자리가 앞-오른쪽 아래에 오게 큐브를 돌려 쥐고, 흰색이 어디를 보는지 보고 그 횟수만큼 쳐서 넣어 보세요.",
      ...ring("corners", flip(`y ${t(5)}`)),
      setup: flip(`y ${t(5)}`),
      alg: `y ${t(5)}`,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "try",
      body: "자리를 앞-오른쪽 아래로 쥐고, 윗면을 돌려 코너 블럭을 그 위로 데려와 넣어 보세요.",
      ...ring("corners", flip(`y U' ${T}`)),
      setup: flip(`y U' ${T}`),
      alg: `y U' ${T}`,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "demo",
      body: "코너 블럭이 제자리에 들었는데 흰색이 옆을 보면 돌아가 있는 거예요. 이것도 트위스트를 칠 때마다 도는 그 여섯 모양 가운데 하나라 같은 트위스트로 맞춰요. 그 자리를 앞-오른쪽 아래에 두고, 흰색이 오른쪽이면 두 번, 앞이면 네 번 쳐요. 지금은 흰색이 오른쪽이에요.",
      ...ring("corners", flip(t(2)), true),
      setup: flip(t(2)),
      alg: t(2),
      mask: "first-layer",
      chunks: [
        {
          moves: T,
          says: "1번: 코너 블럭이 위로 올라와요. 흰색이 오른쪽을 봐요(위 층, 흰색이 오른쪽).",
        },
        {
          moves: T,
          says: "2번: 제자리에 바르게 들어가요.",
        },
      ],
    },
    {
      kind: "try",
      body: "뒤-왼쪽 아래 자리에 코너 블럭이 돌아간 채 들어 있어요. 그 자리를 앞-오른쪽 아래로 돌려 쥐고, 쥔 뒤 흰색이 어디를 보는지 보고 맞춰 보세요.",
      ...ring("corners", flip(`y2 ${t(2)}`)),
      setup: flip(`y2 ${t(2)}`),
      alg: `y2 ${t(2)}`,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "try",
      body: "앞-왼쪽 아래 자리에 코너 블럭이 돌아간 채 들어 있어요. 그 자리를 앞-오른쪽 아래로 돌려 쥐고, 쥔 뒤 흰색이 어디를 보는지 보고 맞춰 보세요.",
      ...ring("corners", flip(`y' ${t(4)}`)),
      setup: flip(`y' ${t(4)}`),
      alg: `y' ${t(4)}`,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "demo",
      body: "남은 흰 코너 블럭이 위 층에도 없고, 제자리에서 돌아가 있지도 않으면 아래 층 다른 자리에 잘못 들어가 있어요. 그 블럭이 앞-오른쪽 아래에 오게 돌려 쥐고 트위스트를 한 번 치면 위 층으로 올라와요. 올라온 블럭은 위 층 경우대로 넣어요(다음 해 보기). 지금은 앞-오른쪽 아래에 다른 자리의 흰 코너 블럭이 들어가 있어요.",
      ...ring("corners", flip(CORNER_STUCK_HELD), true),
      setup: flip(CORNER_STUCK_HELD),
      alg: T,
      mask: "first-layer",
    },
    {
      kind: "try",
      body: "흰 코너 블럭 둘이 아래 층에서 서로 자리를 바꿔 들어가 있어요. 하나를 앞-오른쪽 아래에 두고 한 번 쳐서 꺼낸 뒤, 위 층 경우대로 넣어 보세요. 그 블럭의 자리에 들어 있던 다른 블럭은 넣는 동안 위 층으로 빠져나오니, 그것도 위 층 경우대로 넣어요.",
      ...ring("corners", flip(CORNER_STUCK)),
      setup: flip(CORNER_STUCK),
      alg: CORNER_STUCK,
      goal: "first-layer",
      mask: "first-layer",
    },
    {
      kind: "try",
      body: "이번엔 혼자 첫 층을 끝내 봐요. 흰 십자만 맞고 흰 면이 위에 있어요. 큐브를 위아래로 뒤집어 흰 면을 아래로 두고, 아래 경우 그림대로 하나씩 넣어요.",
      setup: { rule: "white-cross-up" },
      goal: "first-layer",
      mask: "first-layer",
      sheet: "beginner-oa-corners",
    },
  ],
};

const second: Lesson = {
  id: "333-one-alg-second",
  size: 3,
  title: "둘째 층 엣지",
  summary:
    "가운데 층 엣지 넷을 넣어요. 역트위스트와 앞면으로 친 왼손 역트위스트를 잇는 공식 둘을 써요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "첫 층을 다 맞췄어요. 흰 면을 아래로 둔 그대로 가운데 층 엣지 넷을 넣어요. 넣을 엣지 블럭은 위 층에 있는, 노란색이 없는 엣지 블럭이에요. 지금 위에 있는 노란 면은 흰 면의 반대쪽이라, 노란색이 붙은 엣지 블럭은 마지막 위 층에서 맞춰요. 위 층 엣지 블럭에서 위를 보는 스티커 색을 「위 색」, 옆을 보는 스티커 색을 「옆 색」이라고 부를게요.",
      setup: flip(SECOND_RIGHT),
      mask: "f2l",
      quiz: {
        question: "위-앞 엣지 블럭의 옆 색은 바로 아래 센터 색과 같을까요?",
        choices: ["같아요", "달라요"],
        answer: 0,
        why: "옆 색이 바로 아래 앞 센터 색과 같아요.",
      },
    },
    {
      kind: "quiz",
      body: "넣을 엣지 블럭은 어디에 있든 그림의 세 경우 가운데 하나예요. 먼저 위 층에서 넣을 엣지 블럭을 하나 골라요. 그 블럭이 들어갈 자리는 위 색 센터와 옆 색 센터 사이의 가운데 층이에요. 윗면을 돌려 블럭을 옆 색 센터 위로 옮기고, 그 면이 앞에 오게 큐브를 돌려 쥐어요. 그렇게 쥔 채로 위 색을 봐요. 위 색이 오른쪽 센터 색이면 그대로 「앞에서 넣기」를 쳐요. 위 색이 왼쪽 센터 색이면 큐브를 y'로 한 번 더 돌려 쥐어 그 면을 오른쪽에 두고 「오른쪽에서 넣기」를 쳐요. 어느 쪽이든 들어갈 자리가 앞-오른쪽에 와요. 가운데 층에 잘못 들어가 있으면 앞에서 넣기로 빼서 위 층으로 올려요.",
      setup: flip(SECOND_RIGHT),
      mask: "f2l",
      sheet: "beginner-oa-second",
      quiz: {
        question:
          "위-앞 엣지 블럭의 위 색은 오른쪽 센터 색이에요. 한 번 쳐서 넣으려면 무엇을 칠까요?",
        choices: ["앞에서 넣기", "오른쪽에서 넣기"],
        answer: 0,
        why: "위 색이 오른쪽 센터 색이니 옆 색 센터가 있는 면을 앞으로 쥐고 앞에서 넣기예요.",
      },
    },
    {
      kind: "demo",
      body: "앞에서 넣기 U R U' R' U' F' U F는 여덟 수지만, 앞에서 배운 덩어리 둘을 이은 거예요. 앞 덩어리는 역트위스트, 뒤 덩어리 U' F' U F는 왼손 역트위스트 U' L' U L에서 왼쪽 층 대신 앞면을 돌린 꼴이에요. 큐브를 y로 돌려 쥐었다고 생각하면 앞면이 왼쪽에 오니, 같은 손동작을 앞면에 하는 거예요. 실제로 돌려 쥐지는 말고 공식 줄대로 F를 쳐요.",
      ...ring("second", flip(SECOND_RIGHT)),
      setup: flip(SECOND_RIGHT),
      alg: SECOND_RIGHT,
      mask: "f2l",
      chunks: [
        {
          moves: BACK_TWIST,
          says: "역트위스트예요. U로 엣지 블럭을 왼쪽에 돌려 두고, R로 첫 층의 흰 코너 블럭을 위 층으로 올려요. U'로 엣지 블럭을 앞으로 되돌리고 R'를 치면, 흰 코너 블럭이 엣지 블럭 바로 옆에 붙어요.",
        },
        {
          moves: "U' F' U F",
          says: "앞면으로 친 왼손 역트위스트예요. 붙은 둘을 앞면으로 함께 넣어요. 흰 코너 블럭은 첫 층으로, 엣지 블럭은 앞-오른쪽 자리로 들어가요.",
        },
      ],
    },
    {
      kind: "demo",
      body: "오른쪽에서 넣기 U' F' U F U R U' R'는 앞에서 넣기의 두 덩어리를 차례만 바꿔 친 거예요. 엣지 블럭이 위-오른쪽에 있고, 옆 색은 오른쪽 센터와, 위 색은 앞 센터와 같을 때 써요. 이것도 앞-오른쪽 자리에 넣어요.",
      ...ring("second", flip(SECOND_LEFT)),
      setup: flip(SECOND_LEFT),
      alg: SECOND_LEFT,
      mask: "f2l",
      chunks: [
        {
          moves: "U' F' U F",
          says: "앞면으로 친 왼손 역트위스트예요. 엣지 블럭을 뒤로 비켜 두고 앞면을 올렸다 내려요. 흰 코너 블럭이 위 층으로 올라와 엣지 블럭 바로 옆에 붙어요.",
        },
        {
          moves: BACK_TWIST,
          says: "역트위스트예요. 붙은 둘을 오른쪽 층으로 함께 넣어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "앞에서 넣어 보세요. 이번 쪽부터는 노란색이 붙은 엣지 블럭을 까맣게 가려 두었어요. 위 층에서 색이 보이는 엣지 블럭이 넣을 블럭이에요.",
      ...ring("second", flip(SECOND_RIGHT)),
      setup: flip(SECOND_RIGHT),
      alg: SECOND_RIGHT,
      goal: "second-layer",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "오른쪽에서 넣어 보세요.",
      ...ring("second", flip(SECOND_LEFT)),
      setup: flip(SECOND_LEFT),
      alg: SECOND_LEFT,
      goal: "second-layer",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "엣지 블럭이 아직 옆 색 센터 위에 있지 않아요. 윗면을 돌려 옆 색 센터 위로 옮기고, 위 색을 보고 쥔 뒤 넣어 보세요.",
      ...ring("second", flip(`U y ${SECOND_RIGHT}`)),
      setup: flip(`U y ${SECOND_RIGHT}`),
      alg: `U y ${SECOND_RIGHT}`,
      goal: "second-layer",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "이번에도 윗면을 돌려 옮기고, 위 색을 보고 쥔 뒤 넣어 보세요.",
      ...ring("second", flip(`U' y' ${SECOND_LEFT}`)),
      setup: flip(`U' y' ${SECOND_LEFT}`),
      alg: `U' y' ${SECOND_LEFT}`,
      goal: "second-layer",
      mask: "f2l",
    },
    {
      kind: "demo",
      body: "위 층에 넣을 엣지 블럭이 없으면 가운데 층에 잘못 든 엣지 블럭이 있어요. 잘못 든 자리를 앞-오른쪽으로 돌려 쥐고 앞에서 넣기를 한 번 쳐서 빼요. 빼려고 노란 엣지 블럭을 잠깐 넣는 건 괜찮아요. 빠진 블럭은 위 층에 올라오니 경우대로 다시 넣어요(다음 해 보기). 지금은 앞-오른쪽 엣지 블럭이 제자리에서 뒤집혀 있어요.",
      ...ring("second", flip(SECOND_STUCK)),
      setup: flip(SECOND_STUCK),
      alg: SECOND_RIGHT,
      mask: "f2l",
      chunks: [
        {
          moves: BACK_TWIST,
          says: "역트위스트예요. 3쪽처럼 흰 코너 블럭이 위 층으로 올라와 위-앞의 까맣게 가린 엣지 블럭(노란색이 붙은 블럭) 바로 옆에 붙어요. 그러는 동안 뒤집혀 있던 엣지 블럭은 자리에서 빠져 위 층으로 올라와요.",
        },
        {
          moves: "U' F' U F",
          says: "앞면으로 친 왼손 역트위스트로 붙은 둘을 함께 넣어요. 노란 엣지 블럭이 앞-오른쪽 자리에 잠깐 들어가고, 빠진 엣지 블럭은 위 층에 남아요.",
        },
      ],
    },
    {
      kind: "try",
      body: "이번엔 앞-왼쪽 자리에 엣지 블럭이 잘못 들어가 있어요. 그 자리를 앞-오른쪽으로 돌려 쥐고 앞에서 넣기로 뺀 뒤, 빠진 블럭을 경우대로 넣어 보세요.",
      ...ring("second", flip(`y' ${SECOND_STUCK}`)),
      setup: flip(`y' ${SECOND_STUCK}`),
      alg: `y' ${SECOND_STUCK}`,
      goal: "second-layer",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "이번엔 혼자 둘째 층을 끝내 봐요. 첫 층만 맞고 가운데 층 엣지는 흩어져 있어요. 아래 경우 그림대로 하나씩 넣어요. 어느 것부터 해도 돼요.",
      setup: { rule: "first-layer-solved" },
      goal: "second-layer",
      mask: "f2l",
      sheet: "beginner-oa-second",
    },
  ],
};

const yellowCross: Lesson = {
  id: "333-one-alg-eo",
  size: 3,
  title: "노란 십자",
  summary:
    "위 층 엣지의 노란 스티커를 모두 위로 올려 십자를 만들어요. 트위스트를 F·F'로 감싼 공식 하나를 모양에 따라 한 번에서 세 번 쳐요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "아래 두 층이 다 맞았어요. 이제 남은 위 층이에요. 먼저 위 층 엣지 넷의 노란 스티커를 모두 위로 올려, 노란 센터 둘레에 노란 십자를 만들어요. 위 층 코너 블럭은 아직 안 보니 지금은 회색으로 가려 두었어요.",
      setup: flip(F4),
      mask: "ll-cross",
      quiz: {
        question: "노란 십자를 만들 때 보는 것은 무엇일까요?",
        choices: [
          "위 층 엣지 블럭의 노란 스티커",
          "위 층 코너 블럭의 노란 스티커",
        ],
        answer: 0,
        why: "코너 블럭은 나중에 맞춰요. 지금은 엣지 블럭의 노란 스티커만 봐요.",
      },
    },
    {
      kind: "quiz",
      body: "위를 보는 노란 스티커가 노란 센터와 만드는 모양은 그림의 넷 가운데 하나예요. 노란 센터를 사이에 두고 한 줄인 「일자」, 노란 센터와 꺾여 이어진 「ㄱ자」, 노란 센터 하나뿐인 「점」, 넷 다인 「십자」예요. 공식은 하나이고 모양마다 윗면을 돌려 두는 방향만 달라요. 일자는 한 번 치면 십자, ㄱ자는 한 번 치면 일자, 점은 한 번 치면 ㄱ자가 돼요.",
      setup: flip(F4),
      mask: "ll-cross",
      sheet: "beginner-oa-eo",
      quiz: {
        question: "이 큐브의 윗면은 넷 가운데 어느 모양일까요?",
        choices: ["일자", "ㄱ자", "점", "십자"],
        answer: 0,
        why: "위를 보는 노란 스티커 둘이 노란 센터를 사이에 두고 한 줄이에요.",
      },
    },
    {
      kind: "demo",
      body: "일자는 왼쪽에서 오른쪽으로 가로놓이게 쥐고 노란 십자 공식 F R U R' U' F'을 한 번 쳐요. 가운데 네 수가 앞에서 배운 트위스트예요. F로 흐트러뜨리고, 트위스트로 바꾸고, F'로 되돌리는 꼴이에요. 이 해법에서 트위스트 덩어리 밖의 수가 드는 공식은 이것 하나예요.",
      ...ring("eo", flip(F4)),
      setup: flip(F4),
      alg: F4,
      mask: "ll-cross",
      chunks: [
        {
          moves: "F",
          says: "앞면을 돌려 흐트러뜨려요. 가운데 층 엣지 블럭 하나가 위 층으로 올라와요.",
        },
        {
          moves: T,
          says: "트위스트예요. 위 층 엣지 블럭의 자리와 방향이 바뀌어요.",
        },
        {
          moves: "F'",
          says: "앞면을 되돌려요. 아래 두 층은 다 돌아오고, 앞과 뒤에서 옆을 보던 노란 스티커가 위로 올라와요.",
        },
      ],
    },
    {
      kind: "try",
      body: "일자가 앞뒤로 서 있어요. 윗면을 한 번 돌려 가로로 눕히고 공식을 쳐 보세요.",
      ...ring("eo", flip(`U ${F4}`)),
      setup: flip(`U ${F4}`),
      alg: `U ${F4}`,
      goal: "yellow-cross",
      mask: "ll-cross",
    },
    {
      kind: "demo",
      body: "ㄱ자는 노란 스티커 둘이 뒤와 왼쪽에 오게 윗면을 돌리고 같은 공식을 한 번 쳐요. 그러면 가로 일자가 돼서, 쥔 그대로 한 번 더 치면 십자예요. 지금은 노란 스티커 둘이 뒤와 왼쪽이에요.",
      ...ring("eo", flip(EO_ELL)),
      setup: flip(EO_ELL),
      alg: F4,
      mask: "ll-cross",
    },
    {
      kind: "try",
      body: "ㄱ자가 다른 곳에 있어요. 노란 스티커 둘이 뒤와 왼쪽에 오게 윗면을 돌리고, 공식 두 번으로 십자를 만들어 보세요. 왼쪽과 앞이면 U, 앞과 오른쪽이면 U2, 오른쪽과 뒤면 U'예요.",
      ...ring("eo", flip(`U ${EO_ELL}`)),
      setup: flip(`U ${EO_ELL}`),
      alg: `U ${EO_ELL}`,
      goal: "yellow-cross",
      mask: "ll-cross",
    },
    {
      kind: "turn",
      body: "점이에요. 지금 쥔 그대로 공식을 한 번 쳐 보세요. 노란 스티커 둘이 앞과 오른쪽인 ㄱ자가 생겨요.",
      setup: flip(EO_DOT),
      alg: F4,
      mask: "ll-cross",
    },
    {
      kind: "quiz",
      body: "점에서 공식을 한 번 치면 늘 앞과 오른쪽에 ㄱ자가 생겨요. U2로 뒤와 왼쪽에 두고 두 번 더 치면 십자예요.",
      setup: flip(EO_DOT),
      mask: "ll-cross",
      quiz: {
        question: "점에서 시작하면 공식을 모두 몇 번 칠까요?",
        choices: ["한 번", "두 번", "세 번"],
        answer: 2,
        why: "점에서 한 번이면 ㄱ자, ㄱ자에서 한 번이면 일자, 일자에서 한 번이면 십자예요. 모두 세 번이에요.",
      },
    },
    {
      kind: "try",
      body: "점에서 십자까지 가 보세요. 공식 한 번, U2, 공식 두 번 차례예요.",
      setup: flip(EO_DOT),
      alg: EO_DOT,
      goal: "yellow-cross",
      mask: "ll-cross",
    },
    {
      kind: "try",
      body: "이번엔 혼자 노란 십자를 만들어 봐요. 아래 모양 그림대로 쥐고 쳐요.",
      setup: { rule: "second-layer-solved" },
      goal: "yellow-cross",
      mask: "ll-cross",
      sheet: "beginner-oa-eo",
    },
  ],
};

const edgePlace: Lesson = {
  id: "333-one-alg-ep",
  size: 3,
  title: "위 엣지 위치",
  summary:
    "위 층 엣지 넷을 제자리로 옮겨요. 트위스트 넷을 이은 공식 하나로, 제자리 엣지 블럭 하나를 앞에 두고 한 번이나 두 번 쳐요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "노란 십자가 생겼어요. 그런데 노란 스티커가 위를 본다고 엣지 블럭이 제자리에 있는 건 아니에요. 위 층 엣지 블럭은 옆 색과 같은 색 센터 바로 위가 제자리예요. 이번에는 엣지 넷을 제자리로 옮겨요. 위 층 코너 블럭은 아직 안 보니 회색으로 가려 두었어요.",
      setup: flip(C),
      mask: "ll-edges",
      quiz: {
        question: "지금 제자리에 든 엣지 블럭은 몇 개일까요?",
        choices: ["하나", "둘", "넷"],
        answer: 0,
        why: "앞 엣지 블럭 하나만 옆 색이 바로 아래 센터와 같아요.",
      },
    },
    {
      kind: "quiz",
      body: "윗면을 한 번씩 돌려 가며 윗면 방향마다 제자리 엣지 블럭을 세어 봐요. 넷 다 맞는 윗면 방향이 있으면 거기서 끝이에요. 하나만 맞는 방향이 있으면 윗면을 그 방향에 두고, 윗면 말고 큐브 전체를 돌려 쥐어 맞은 블럭을 앞에 둔 뒤 공식을 쳐요. 둘이 맞는 방향을 먼저 보았더라도 네 방향을 다 세어 봐요. 하나만 맞는 방향이 하나도 없을 때만, 하나도 안 맞는 방향에 두고 한 번 쳐서 하나만 맞는 모양을 만들어요. 그림이 이 경우들이에요.",
      setup: flip(C),
      mask: "ll-edges",
      sheet: "beginner-oa-ep",
      quiz: {
        question: "지금 제자리 엣지 블럭은 어디에 있을까요?",
        choices: ["앞", "뒤", "오른쪽"],
        answer: 0,
        why: "앞 엣지 블럭이 제자리예요. 이대로 공식을 칠 수 있어요.",
      },
    },
    {
      kind: "demo",
      body: "제자리 엣지 블럭 하나를 앞에 두고 「엣지 위치」 공식을 쳐요. 공식은 열여섯 수지만 앞에서 배운 넷을 차례로 이은 거예요. 트위스트, 왼손 트위스트, 역트위스트, 왼손 역트위스트예요. 앞 엣지 블럭은 그대로 두고, 오른쪽 블럭은 뒤로, 뒤 블럭은 왼쪽으로, 왼쪽 블럭은 오른쪽으로 한 자리씩 옮겨요.",
      ...ring("ep", flip(C)),
      setup: flip(C),
      alg: C,
      mask: "ll-edges",
      chunks: [
        {
          moves: T,
          says: "트위스트예요. 아래 두 층이 잠깐 흐트러져요.",
        },
        { moves: LEFT_TWIST, says: "왼손 트위스트예요." },
        { moves: BACK_TWIST, says: "역트위스트예요." },
        {
          moves: LEFT_BACK_TWIST,
          says: "왼손 역트위스트예요. 아래 두 층과 위 층 코너 블럭은 모두 돌아오고, 앞 엣지 블럭은 그대로, 나머지 셋이 한 자리씩 옮겨 있어요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "몇 번 칠지는 오른쪽 엣지 블럭이 갈 곳으로 정해요. 공식 한 번은 오른쪽 블럭을 뒤로 보내요. 그래서 갈 곳이 뒤면 한 번, 왼쪽이면 두 번이에요.",
      setup: flip(EP_LEFT),
      mask: "ll-edges",
      quiz: {
        question:
          "앞 엣지 블럭은 제자리이고, 오른쪽 엣지 블럭의 옆 색은 왼쪽 센터 색이에요. 공식을 몇 번 칠까요?",
        choices: ["한 번", "두 번"],
        answer: 1,
        why: "오른쪽 블럭이 갈 곳이 왼쪽이에요. 한 번이면 뒤로 가니 한 번 더 쳐서 왼쪽으로 보내요.",
      },
    },
    {
      kind: "try",
      body: "앞 엣지 블럭이 제자리예요. 오른쪽 블럭이 갈 곳을 보고 쳐 보세요.",
      ...ring("ep", flip(EP_LEFT)),
      setup: flip(EP_LEFT),
      alg: EP_LEFT,
      goal: "yellow-edges",
      mask: "ll-edges",
    },
    {
      kind: "try",
      body: "윗면을 돌려 하나만 맞는 윗면 방향을 찾고, 맞은 엣지 블럭이 앞에 오게 큐브를 돌려 쥔 뒤 쳐 보세요.",
      ...ring("ep", flip(EP_ADJACENT)),
      setup: flip(EP_ADJACENT),
      alg: EP_ADJACENT,
      goal: "yellow-edges",
      mask: "ll-edges",
    },
    {
      kind: "quiz",
      body: "윗면을 어떻게 돌려도 하나만 맞는 방향이 없을 때도 있어요. 어느 방향이든 둘이 맞거나 하나도 안 맞는 모양이에요.",
      setup: flip(EP_PAIRS),
      mask: "ll-edges",
      quiz: {
        question: "하나만 맞는 방향이 없으면 먼저 어떻게 할까요?",
        choices: [
          "하나도 안 맞게 윗면을 돌리고 공식을 한 번 쳐요",
          "둘이 맞게 윗면을 돌리고 다음 단계로 가요",
        ],
        answer: 0,
        why: "하나도 안 맞는 자리에서 한 번 치면 하나만 맞는 모양이 생겨요. 그다음은 하나일 때처럼 해요. 둘만 맞은 채 다음 단계로 가면 나머지 두 엣지 블럭은 끝까지 서로 바뀌어 있어요.",
      },
    },
    {
      kind: "try",
      body: "하나만 맞는 방향이 없어요. 하나도 안 맞게 윗면을 돌려 한 번 치고, 하나만 맞은 블럭을 앞에 두고 마저 쳐 보세요.",
      setup: flip(EP_PAIRS),
      alg: EP_PAIRS,
      goal: "yellow-edges",
      mask: "ll-edges",
    },
    {
      kind: "try",
      body: "이번엔 혼자 위 층 엣지 넷을 제자리로 옮겨 봐요. 아래 그림대로 쳐요.",
      setup: { rule: "ll-cross-solved" },
      goal: "yellow-edges",
      mask: "ll-edges",
      sheet: "beginner-oa-ep",
    },
  ],
};

const twist: Lesson = {
  id: "333-one-alg-twist",
  size: 3,
  title: "위 코너 방향",
  summary:
    "노란 면을 아래로 뒤집고, 첫 층 코너와 같은 자리에서 트위스트를 두 번이나 네 번 쳐 코너 블럭의 노란색을 모두 노란 면 쪽으로 돌려요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "위 층 엣지 블럭 넷이 제자리에 들었어요. 이제 위 층 코너 블럭의 방향을 맞춰요. 방향은 노란색이 어느 쪽을 보는지예요. 이 단계는 큐브를 다시 위아래로 뒤집어(z2) 노란 면을 아래로 두고 해요. 그러면 맞출 코너 블럭이 아래 층에 오고, 첫 층 코너에서 쓴 자리, 앞-오른쪽 아래에서 같은 트위스트로 돌릴 수 있어요. 아래 층으로 뒤집어도 노란 면 쪽 코너 블럭을 맞추는 단계라 이름은 그대로 「위 코너 방향」이에요.",
      setup: down(TW_TWO),
      mask: "ll-twist",
      quiz: {
        question: "앞-오른쪽 아래 코너 블럭의 노란색은 어느 쪽을 볼까요?",
        choices: ["오른쪽", "앞", "아래"],
        answer: 0,
        why: "노란색이 오른쪽을 봐요. 아직 노란 면 쪽(아래)을 보지 않아요.",
      },
    },
    {
      kind: "quiz",
      body: "노란색이 아래를 보지 않는 코너 블럭을 아랫면만 돌려 앞-오른쪽 아래로 데려와요. 그 블럭의 노란색이 오른쪽이면 트위스트 두 번, 앞이면 네 번이에요. 첫 층 코너의 「제자리, 흰색이 오른쪽·앞」과 같은 횟수예요. 노란색이 모두 아래를 보면 끝이에요. 그때 아랫면이 한 번이나 두 번 돌아간 채여도 괜찮아요. 다음 단계 첫머리에서 맞춰요. 그림이 이 경우들이에요.",
      setup: down(TW_TWO),
      mask: "ll-twist",
      sheet: "beginner-oa-twist",
      quiz: {
        question: "지금 앞-오른쪽 아래 블럭에는 트위스트를 몇 번 칠까요?",
        choices: ["두 번", "네 번"],
        answer: 0,
        why: "노란색이 오른쪽이라 두 번이에요.",
      },
    },
    {
      kind: "demo",
      body: "앞-오른쪽 아래 블럭의 노란색이 오른쪽이에요. 트위스트를 두 번 쳐요. 치고 나면 위 두 층이 흐트러져 보이는데, 괜찮아요. 남은 코너 블럭을 모두 돌리면 위 두 층도 돌아와요.",
      ...ring("twist", down(TW_TWO)),
      setup: down(TW_TWO),
      alg: t(2),
      mask: "ll-twist",
      chunks: [
        {
          moves: T,
          says: "1번: 코너 블럭이 위로 올라가고, 위 두 층도 흐트러져요.",
        },
        {
          moves: T,
          says: "2번: 코너 블럭이 앞-오른쪽 아래로 돌아오며 노란색이 아래를 봐요. 위 두 층은 아직 흐트러져 있어요.",
        },
      ],
    },
    {
      kind: "demo",
      body: "다음 코너 블럭은 큐브를 돌려 쥐지 말고 아랫면만 돌려 앞-오른쪽 아래로 데려와요. 큐브를 돌려 쥐면 흐트러진 위 두 층이 돌아오지 않아요. 지금은 위 두 층이 흐트러진 채이고, 노란색이 왼쪽을 보는 블럭이 앞-왼쪽 아래에 있어요. 아랫면을 D로 한 번 돌려 앞-오른쪽 아래로 데려오면 노란색이 앞을 봐요. 그래서 네 번 쳐요.",
      ...ring("twist", down(`D ${t(4)}`)),
      setup: down(`D ${t(4)}`),
      alg: `D ${t(4)}`,
      chunks: [
        {
          moves: "D",
          says: "아랫면만 돌려 앞-왼쪽 아래 블럭을 앞-오른쪽 아래로 데려와요. 왼쪽을 보던 노란색이 앞을 봐요.",
        },
        { moves: t(2), says: "트위스트 두 번이에요." },
        {
          moves: t(2),
          says: "두 번 더, 모두 네 번이에요. 노란색이 아래를 보고, 위 두 층도 돌아와요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "다음 코너 블럭으로 넘어가는 법을 떠올려 봐요.",
      setup: down(`D ${t(4)}`),
      quiz: {
        question: "다음 코너 블럭으로 넘어갈 때 무엇을 돌릴까요?",
        choices: ["아랫면만 돌려요", "큐브를 돌려 쥐어요"],
        answer: 0,
        why: "큐브를 돌려 쥐면 흐트러진 위 두 층이 돌아오지 않아요. 아랫면만 돌려야 해요.",
      },
    },
    {
      kind: "try",
      body: "노란색이 아래를 보지 않는 코너 블럭이 둘이에요. 하나씩 앞-오른쪽 아래로 데려와 노란색을 보고 쳐 보세요. 둘째 블럭은 아랫면만 돌려 데려와요.",
      ...ring("twist", down(TW_TWO)),
      setup: down(TW_TWO),
      alg: TW_TWO,
      goal: "oll",
      mask: "ll-twist",
    },
    {
      kind: "try",
      body: "이번엔 노란색이 아래를 보지 않는 코너 블럭이 셋이에요. 하나씩 아랫면만 돌려 데려와 쳐 보세요.",
      ...ring("twist", down(TW_THREE)),
      setup: down(TW_THREE),
      alg: TW_THREE,
      goal: "oll",
      mask: "ll-twist",
    },
    {
      kind: "try",
      body: "이번엔 혼자 코너 블럭의 노란색을 모두 맞춰 봐요. 노란 면이 위에 있어요. 큐브를 위아래로 뒤집어 노란 면을 아래로 두고, 아래 경우 그림대로 쳐요.",
      setup: { rule: "ll-edges-solved" },
      goal: "oll",
      mask: "ll-twist",
      sheet: "beginner-oa-twist",
    },
  ],
};

const place: Lesson = {
  id: "333-one-alg-place",
  size: 3,
  title: "위 코너 위치",
  summary:
    "노란 면을 다시 위로 두고 위 층 코너 블럭 넷을 제자리로 옮겨 다 맞춰요. 트위스트 덩어리 넷을 이은 공식 하나를 제자리 코너 블럭을 보고 한 번에서 세 번 쳐요.",
  before: [INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "코너 블럭의 노란색이 모두 노란 면 쪽을 봐요. 큐브를 다시 위아래로 뒤집어 노란 면을 위로 두세요. 이제 위 층 코너 블럭 넷을 제자리로 옮기면 다 맞아요. 코너 블럭의 제자리는 세 색과 같은 색 센터 셋이 만나는 구석이에요. 지금 큐브는 위 엣지 블럭 넷이 제자리에 맞아 있어요.",
      setup: flip(CC),
      quiz: {
        question: "지금 제자리에 든 위 층 코너 블럭은 몇 개일까요?",
        choices: ["하나도 없어요", "하나예요", "넷이에요"],
        answer: 1,
        why: "앞-오른쪽 위 코너 블럭 하나만 제자리예요.",
      },
    },
    {
      kind: "quiz",
      body: "앞 단계에서 아랫면(노란 면)을 돌렸으니, 뒤집고 나면 윗면이 돌아가 위 엣지 블럭이 제자리에서 비켜 있을 때가 있어요. 먼저 윗면을 돌려 위 엣지 블럭 넷을 제자리로 맞춰요. 그다음 제자리 코너 블럭을 세면 그림의 경우 가운데 하나예요. 하나면 그 블럭이 앞-오른쪽 위에 오게 큐브를 돌려 쥐고, 앞-왼쪽 위 블럭이 갈 곳을 봐요. 뒤-오른쪽 위면 공식 한 번, 뒤-왼쪽 위면 두 번이에요. 하나도 없으면 그대로 한 번 쳐서 하나를 만들어요.",
      setup: flip(CC),
      sheet: "beginner-oa-place",
      quiz: {
        question:
          "앞-왼쪽 위 코너 블럭이 갈 곳은 뒤-오른쪽 위예요. 공식을 몇 번 칠까요?",
        choices: ["한 번", "두 번"],
        answer: 0,
        why: "공식 한 번이 앞-왼쪽 위 블럭을 뒤-오른쪽 위로 보내요. 한 번이에요.",
      },
    },
    {
      kind: "turn",
      body: "이 단계 공식에는 뒷면을 돌리는 덩어리 B' L' B L이 들어 있어요. 왼손 역트위스트 U' L' U L에서 윗면 대신 뒷면을 돌린 꼴이에요. 큐브를 x'로 돌려 쥐었다고 생각하면 뒷면이 위에 오니, 왼손 역트위스트와 같은 손동작이에요. 실제로 돌려 쥐지는 말고, 공식 줄대로 이 덩어리만 쳐 보세요.",
      alg: "B' L' B L",
      passedText:
        "뒷면과 왼쪽 층이 돌아갔어요. 끝에서부터 거꾸로 L' B' L B를 치면 되돌아와요.",
    },
    {
      kind: "demo",
      body: "제자리 코너 블럭을 앞-오른쪽 위에 두고 「코너 위치」 공식을 쳐요. 열여섯 수지만 덩어리 넷이에요. 트위스트, 뒷면을 위로 쥔 왼손 역트위스트, 첫 덩어리를 되돌리는 역트위스트, 둘째 덩어리를 되돌리는 덩어리예요. 「첫 덩어리, 둘째 덩어리, 첫 덩어리 되돌리기, 둘째 덩어리 되돌리기」 꼴이라, 앞의 둘만 외우면 뒤의 둘은 되돌리기만 하면 돼요. 앞-오른쪽 위는 그대로 두고, 앞-왼쪽 위 블럭은 뒤-오른쪽 위로, 뒤-오른쪽 위 블럭은 뒤-왼쪽 위로, 뒤-왼쪽 위 블럭은 앞-왼쪽 위로 옮겨요.",
      ...ring("place", flip(CC)),
      setup: flip(CC),
      alg: CC,
      chunks: [
        { moves: T, says: "트위스트예요. 위 층과 오른쪽 층이 흐트러져요." },
        {
          moves: "B' L' B L",
          says: "3쪽에서 쳐 본 뒷면 덩어리예요.",
        },
        {
          moves: BACK_TWIST,
          says: "역트위스트, 첫 덩어리를 되돌려요.",
        },
        {
          moves: "L' B' L B",
          says: "둘째 덩어리를 되돌려요. 아래 두 층과 위 엣지는 모두 돌아오고, 위 층 코너 셋만 자리가 옮겨 있어요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "몇 번 칠지는 앞-왼쪽 위 블럭이 갈 곳으로 정해요.",
      setup: flip(PLACE_LEFT),
      quiz: {
        question:
          "앞-오른쪽 위 코너 블럭은 제자리이고, 앞-왼쪽 위 블럭이 갈 곳은 뒤-왼쪽 위예요. 공식을 몇 번 칠까요?",
        choices: ["한 번", "두 번"],
        answer: 1,
        why: "공식 한 번은 앞-왼쪽 위 블럭을 뒤-오른쪽 위로 보내요. 뒤-왼쪽 위까지 보내려면 한 번 더 쳐요.",
      },
    },
    {
      kind: "try",
      body: "제자리 코너 블럭이 앞-오른쪽 위에 있지 않아요. 그 블럭이 앞-오른쪽 위에 오게 큐브를 돌려 쥐고, 앞-왼쪽 위 블럭이 갈 곳을 보고 쳐 보세요.",
      ...ring("place", flip(`y ${CC}`)),
      setup: flip(`y ${CC}`),
      alg: `y ${CC}`,
      goal: "solved",
    },
    {
      kind: "try",
      body: "앞-오른쪽 위 코너 블럭이 제자리예요. 앞-왼쪽 위 블럭이 갈 곳을 보고 쳐 보세요.",
      ...ring("place", flip(PLACE_LEFT)),
      setup: flip(PLACE_LEFT),
      alg: PLACE_LEFT,
      goal: "solved",
    },
    {
      kind: "quiz",
      body: "제자리 코너 블럭이 하나도 없을 때가 있어요.",
      setup: flip(PLACE_NONE),
      quiz: {
        question: "제자리 코너 블럭이 없어요. 어떻게 할까요?",
        choices: [
          "지금 쥔 그대로 공식을 한 번 쳐요",
          "윗면을 돌려 코너 블럭을 맞춰요",
        ],
        answer: 0,
        why: "그대로 공식을 한 번 치면 제자리 코너 블럭이 꼭 하나 생겨요. 그다음은 하나일 때처럼 해요. 윗면을 돌리면 맞춘 엣지 블럭이 비켜나요.",
      },
    },
    {
      kind: "try",
      body: "그대로 공식을 한 번 쳐서 제자리 코너 블럭을 하나 만들고, 그 블럭을 앞-오른쪽 위에 두고 마저 맞춰 보세요.",
      setup: flip(PLACE_NONE),
      alg: PLACE_NONE,
      goal: "solved",
    },
    {
      kind: "try",
      body: "윗면이 돌아가 위 엣지 블럭이 제자리에서 비켜 있어요. 윗면을 돌려 위 엣지 블럭 넷을 맞춘 뒤 코너 블럭을 옮겨 보세요.",
      setup: { alg: `${setupFor(CC, "z2")} U` },
      alg: `U' ${CC}`,
      goal: "solved",
    },
    {
      kind: "try",
      body: "이번엔 혼자 끝까지 맞춰 봐요. 제자리 코너 블럭을 세어, 하나면 앞-오른쪽 위에 두고, 없으면 그대로 한 번 먼저 쳐요. 이것까지 맞추면 공식 하나로 맞추기 해법을 다 배운 거예요!",
      setup: { rule: "ll-corners-unplaced" },
      goal: "solved",
      sheet: "beginner-oa-place",
    },
  ],
};

/** 3×3 「공식 하나로 맞추기」(docs/56): 트위스트 하나로 맞추는 해법, 흰 십자는 3×3 처음 맞추기 강으로 잇는다 */
export const ONE_ALG_333: Course = {
  id: "333-one-alg",
  size: 3,
  title: "공식 하나로 맞추기",
  summary:
    "네 수짜리 공식 하나(R U R' U')와 그 거꾸로, 왼손 꼴만 외워 처음부터 끝까지 맞춰요. 흰 십자는 3×3 처음 맞추기 강 그대로이고, 나머지는 쥐는 방향과 치는 횟수만 바꿔 맞춰요.",
  lessons: [intro, corners, second, yellowCross, edgePlace, twist, place],
};
