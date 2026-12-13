// 3×3 「코너 먼저」 강(docs/47 16-59). 해법 지도의 두 걸음 그대로 「코너 여덟」 → 「엣지 열둘」이다. 첫 강은 이 해법이
// 무엇인지(코너 블럭을 먼저, 엣지 블럭은 코너 블럭이 없는 가운데 층으로)와 M·E 표기를 세운다. 단계마다 첫머리에서 모든
// 경우를 그림으로 훑고(beginner-cases.ts `beginner-cf-*`), 경우마다 「이 모양이면 → 이렇게 쥐고 → 이 공식」으로 닫는다.
// 경우와 공식의 원본은 corners-first-path.ts이고, 쪽의 모범 답과 쥐는 기준 고리는 그 규칙이 같은 상황에서 내는 것과
// 같다(corners-first-lessons.test.ts).
//
// 코너 여덟은 3×3 처음 맞추기의 코너 돌리기·「코너 자리」 공식 그대로라 그 강의를 먼저 배우면 좋다(courses.ts REQUIRES).
// 엣지 열둘의 공식 출처는 오르테가 코너 먼저 해설(ekrohn.com)이다.
import { solvedCube } from "@game/cube-engine";

import { play } from "./beginner-path";
import {
  CORNER_CYCLE,
  CORNER_CYCLE_BACK,
  type CornersFirstStageId,
  cfGrip,
  cfPick,
  KEYHOLE_BACK,
  KEYHOLE_FRONT,
  LAST_SLOT,
  MID_CROSS,
  MID_CYCLE,
  MID_CYCLE_BACK,
  MID_FLIP,
  MID_SWAP,
  reps,
  TWIST,
  TWIST_BACK,
} from "./corners-first-path";
import { STUCK_CORNER_SETUP } from "./lessons-333";
import { setupFor } from "./notation";
import type { Course, Lesson, LessonStep } from "./types";

const T = TWIST;
const TB = TWIST_BACK;
const CC = CORNER_CYCLE;
const KF = KEYHOLE_FRONT;
const KB = KEYHOLE_BACK;
const P = LAST_SLOT;
const MF = MID_FLIP;

/** 흰 면 위·초록 앞으로 쥐고 이 풀이로 맞는 시작 상황(첫 층 코너·흰 엣지) */
const up = (solution: string) => ({ alg: setupFor(solution) });
/** 노란 면 위로 쥐고(z2) 이 풀이로 맞는 시작 상황(위 코너·노란 엣지) */
const flip = (solution: string) => ({ alg: setupFor(solution, "z2") });
/** 흰 면을 왼쪽에 두고(노란 면 위에서 z, 흰 면 위에서 z') 이 풀이로 맞는 시작 상황(가운데 층) */
const side = (solution: string) => ({ alg: setupFor(solution, "z'") });

/** 그 상황에서 규칙이 고르는 쥐는 기준 고리(`focus`)와, 기준이 자리면 맞출 조각(`pick`, 시연에만) */
function ring(
  stage: CornersFirstStageId,
  setup: { alg: string },
  demo = false,
): Pick<LessonStep, "focus" | "pick"> {
  const s = play(solvedCube(3), setup.alg);
  const focus = cfGrip(stage, s);
  const pick = demo ? cfPick(stage, s) : [];
  return {
    ...(focus.length ? { focus } : {}),
    ...(pick.length ? { pick } : {}),
  };
}

// 경우별 상황(풀이의 거꾸로로 만든다). 시험이 규칙으로 푼 수가 풀이와 같은지 본다
/** 위 코너 방향: 노란색이 오른쪽(두 번) → 윗면을 돌려 노란색이 앞인 블럭(거꾸로 두 번) */
export const CF_TWIST_TWO = `${reps(T, 2)} U ${reps(TB, 2)}`;
/** 위 코너 자리: 윗면을 어떻게 돌려도 제자리가 하나가 되지 않음 → 그대로 한 번 → 하나 */
export const CF_PLACE_NONE = `${CC} y' ${CC}`;
/** 흰 엣지: 아래 층(아래-앞) → 아랫면을 돌려 아래-왼쪽 → 꺼내기 → 뒤-오른쪽에서 넣기 */
export const CF_WHITE_DOWN = `D' ${KF} ${KB}`;
/** 흰 엣지: 제자리(위-왼쪽)에서 뒤집힘 → 아래 층으로 내리기 → 꺼내기 → 넣기 */
export const CF_WHITE_TOP = `${KF} ${KF} ${KB}`;
/** 노란 엣지: 가운데 층을 돌려도 앞-왼쪽에 바르게 둘 수 없음 → 뒤-왼쪽에 두고 두 번 */
export const CF_YELLOW_BACK = `E ${P} ${P}`;
/** 노란 엣지: 제자리(위-오른쪽)에서 뒤집힘 → 한 번 쳐 가운데 층으로 → 가운데 층을 돌려 앞-왼쪽 → 한 번 */
export const CF_YELLOW_TOP = `${P} E ${P}`;
/** 가운데 층 뒤집기: 대각선 둘(위-뒤·아래-앞) → F2로 감싼다 */
export const CF_FLIP_DIAGONAL = `F2 ${MF} F2`;

const intro: Lesson = {
  id: "333-cf-intro",
  size: 3,
  title: "코너 먼저 한눈에",
  summary:
    "코너 블럭 여덟을 먼저 맞추고 엣지 블럭 열둘을 나중에 넣는 해법이에요. 엣지 블럭을 넣을 때 쓰는, 가운데 층을 돌리는 수를 익혀요.",
  steps: [
    {
      kind: "quiz",
      body: "3×3 처음 맞추기에서는 아래 층부터 한 층씩 맞췄어요. 코너 먼저 해법은 조각의 종류로 나눠 맞춰요. 먼저 코너 블럭 여덟을 모두 맞추고, 그다음 엣지 블럭 열둘을 넣어요. 코너 블럭이 다 맞고 엣지 블럭만 흩어지면 이런 모습이에요.",
      setup: { rule: "cf-corners-solved" },
      quiz: {
        question:
          "코너 블럭을 먼저 다 맞추면, 엣지 블럭을 넣는 동안 무엇을 지켜야 할까요?",
        choices: ["맞춘 코너 블럭", "센터 블럭"],
        answer: 0,
        why: "엣지 블럭을 넣다가 코너 블럭이 흐트러지면 처음부터 다시 맞춰야 해요. 그래서 엣지 블럭은 코너 블럭이 없는 가운데 층을 돌리는 공식으로 넣어요. 센터 블럭은 그동안 움직여도 돼요. 왜 그런지는 곧 봐요.",
      },
    },
    {
      kind: "turn",
      body: "3×3에는 코너 블럭이 하나도 없는 층이 셋 있어요. 바깥 두 면 사이에 낀 가운데 층이에요. 이 해법은 그 가운데 둘을 써요. 왼쪽 면과 오른쪽 면 사이의 가운데 층을 돌리는 것을 M이라고 적어요. M은 L과 R 사이 가운데 층을 L과 같은 쪽으로 돌려요. 직접 M을 한 번 쳐 보세요.",
      alg: "M",
      passedText:
        "코너 블럭은 하나도 움직이지 않았어요. 가운데 층의 엣지 블럭 넷과 센터 블럭 넷만 자리를 옮겼어요.",
    },
    {
      kind: "turn",
      body: "윗면과 아랫면 사이의 가운데 층은 E라고 적어요. E는 U와 D 사이 가운데 층을 D와 같은 쪽으로 돌려요. E도 한 번 쳐 보세요.",
      alg: "E",
      passedText:
        "이번에도 코너 블럭은 그대로예요. 옆면 센터 블럭 넷이 엣지 블럭과 함께 돌았어요.",
    },
    {
      kind: "quiz",
      body: "큐브의 기초에서는 센터 블럭이 움직이지 않아 제자리를 알려 주는 표지판이라고 배웠어요. 이 해법은 가운데 층을 돌리니 센터 블럭도 움직여요. 그래서 엣지 블럭을 넣는 동안에는 센터 블럭 대신 코너 블럭이 제자리를 알려 줘요. 코너 블럭은 먼저 다 맞춰 두었고, 가운데 층을 돌려도 움직이지 않기 때문이에요. 센터 블럭은 맨 끝에 가운데 층을 돌려 제자리로 옮겨요.",
      setup: { alg: "E" },
      quiz: {
        question:
          "엣지 블럭을 넣는 동안 엣지 블럭의 제자리는 무엇으로 찾을까요?",
        choices: ["코너 블럭", "센터 블럭"],
        answer: 0,
        why: "가운데 층을 돌리면 센터 블럭이 비켜 있을 수 있어요. 코너 블럭은 그대로라 제자리를 알려 줘요.",
      },
    },
    {
      kind: "demo",
      body: "가운데 층만 돌려서는 엣지 블럭을 위 층이나 아래 층에 넣을 수 없어요. 그래서 바깥 층을 돌려 위 층 자리를 가운데 층으로 내리고, 가운데 층을 돌린 뒤, 바깥 층을 되돌려요. 바깥 층을 돌렸다가 되돌리니 코너 블럭은 모두 제자리로 돌아오고, 엣지 블럭 넷과 옆면 센터 블럭만 자리를 바꿔요. 위·아래 층에 엣지 블럭을 넣는 공식은 모두 이런 꼴이에요. 노란 고리를 두른 앞-오른쪽 엣지 블럭이 위-왼쪽으로 가는 것을 보세요.",
      alg: KF,
      focus: ["FR"],
      chunks: [
        {
          moves: "L",
          says: "왼쪽 층을 아래로 돌려요. 위-왼쪽 엣지 블럭이 앞-왼쪽, 가운데 층으로 내려와요. 왼쪽 면의 코너 블럭도 함께 돌아가요.",
        },
        {
          moves: "E'",
          says: "가운데 층을 돌려요. 앞-오른쪽 엣지 블럭이 앞-왼쪽으로 가고, 앞-왼쪽에 내려와 있던 블럭은 뒤-왼쪽으로 가요.",
        },
        {
          moves: "L'",
          says: "왼쪽 층을 되돌려요. 앞-왼쪽에 온 엣지 블럭이 위-왼쪽으로 올라가고, 뒤-왼쪽 블럭은 아래-왼쪽으로 가요. 왼쪽 면의 코너 블럭은 모두 제자리로 돌아와요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "L E' L'은 L로 흐트러뜨리고, 가운데 층 E' 한 수로 바꾸고, L'로 되돌리는 꼴이에요.",
      setup: { alg: KF },
      quiz: {
        question: "L E' L'을 끝까지 치면 코너 블럭은 어떻게 될까요?",
        choices: [
          "모두 제자리에 있어요",
          "왼쪽 면의 코너 블럭 넷이 자리를 바꿔요",
        ],
        answer: 0,
        why: "왼쪽 층을 L로 돌렸다가 L'로 되돌렸고, 가운데 층 E'는 코너 블럭을 움직이지 않아요. 그래서 코너 블럭은 모두 돌아오고, 엣지 블럭 넷과 옆면 센터 블럭만 자리를 바꿔요.",
      },
    },
  ],
};

const corners: Lesson = {
  id: "333-cf-corners",
  size: 3,
  title: "코너 여덟",
  summary:
    "흰 면을 위에 두고 흰 코너 블럭 넷을 넣은 뒤, 큐브를 뒤집어 노란 코너 블럭 넷의 자리와 방향을 맞춰요. 3×3 처음 맞추기의 코너 돌리기와 「코너 자리」 공식을 그대로 써요.",
  steps: [
    {
      kind: "quiz",
      body: "섞인 큐브에서 코너 블럭 여덟부터 맞춰요. 엣지 블럭은 아직 보지 않으니, 그림에도 코너 블럭과 센터 블럭만 색으로 보여요. 차례는 셋이에요. 흰 면을 위에 두고 흰 코너 블럭 넷을 넣고, 큐브를 뒤집어 노란 코너 블럭 넷을 제자리로 옮긴 뒤, 그 방향을 맞춰요. 흰 코너 블럭은 3×3 처음 맞추기의 첫 층 코너와 똑같이 넣어요. 흰 십자가 없어도 넣는 법은 같고, 블럭은 이미 제자리에 바르게 들지 않았다면 그림의 여섯 경우 가운데 하나예요.",
      setup: up(T),
      mask: "corners-centers",
      sheet: "beginner-cf-corners-look",
      quiz: {
        question: "앞-오른쪽 아래 흰 코너 블럭의 흰색은 어느 쪽을 볼까요?",
        choices: ["오른쪽", "앞", "아래"],
        answer: 0,
        why: "흰색이 오른쪽 면을 봐요. 블럭이 들어갈 자리 바로 밑(자리 밑)에서 흰색이 오른쪽인 경우예요.",
      },
    },
    {
      kind: "demo",
      body: "넣을 블럭은 앞-오른쪽 아래의 흰-초록-빨강 코너 블럭이에요. 들어갈 자리는 흰 센터와 초록·빨강 센터가 만나는 위 구석이고, 그 자리가 앞-오른쪽 위에 와 있어요. 흰색이 오른쪽을 보니 3×3 처음 맞추기의 「코너 돌리기」 R' D' R D를 한 번 쳐요.",
      ...ring("corners", up(T), true),
      setup: up(T),
      alg: T,
      mask: "corners-centers",
      chunks: [
        {
          moves: "R'",
          says: "오른쪽 층을 아래로 돌려요. 흰 코너 블럭은 뒤-오른쪽 아래로 비켜요.",
        },
        {
          moves: "D'",
          says: "아랫면을 돌려 흰 코너 블럭을 앞-오른쪽 아래로 다시 데려와요.",
        },
        {
          moves: "R",
          says: "오른쪽 층을 올려요. 흰 코너 블럭이 함께 제자리로 올라가요.",
        },
        { moves: "D", says: "아랫면 방향을 되돌려요." },
      ],
    },
    {
      kind: "quiz",
      body: "넣는 차례는 처음 맞추기와 같아요. 넣을 흰 코너 블럭을 하나 고르고, 그 블럭이 들어갈 자리(흰 센터와 나머지 두 색 센터가 만나는 위 구석)를 앞-오른쪽 위로 돌려 쥐어요(y). 블럭이 아래 층에 있으면 아랫면을 돌려(D) 자리 바로 밑으로 데려와요. 그다음 코너 돌리기를 쳐요. 코너 돌리기를 한 번 칠 때마다 흰 코너 블럭은 자리 밑 흰색 앞 → 제자리 흰색 앞 → 자리 밑 흰색 아래 → 제자리 흰색 오른쪽 → 자리 밑 흰색 오른쪽 → 다 맞음 차례로 바뀌어요. 그래서 다 맞음까지 남은 횟수만큼 쳐요. 자리 밑에서 흰색이 오른쪽이면 한 번, 아래면 세 번, 앞이면 거꾸로 D' R' D R을 한 번 쳐요. 제자리에서 돌아가 있으면 오른쪽은 두 번, 앞은 거꾸로 두 번이에요. 다른 위 자리에 잘못 들어가 있으면 그 자리를 앞-오른쪽 위에 두고 한 번 쳐서 아래 층으로 빼요. 이미 제자리에 바르게 든 블럭은 그대로 둬요.",
      setup: up(reps(T, 3)),
      mask: "corners-centers",
      sheet: "beginner-cf-corners",
      quiz: {
        question:
          "자리 밑 흰 코너 블럭의 흰색이 아래를 봐요. 코너 돌리기를 몇 번 칠까요?",
        choices: ["한 번", "세 번", "거꾸로 한 번"],
        answer: 1,
        why: "자리 밑 흰색 아래에서 다 맞음까지 세 번이 남아요.",
      },
    },
    {
      kind: "try",
      body: "흰색이 앞을 보는 흰 코너 블럭이 자리 밑에 있어요. 거꾸로 D' R' D R을 한 번 쳐서 넣어 보세요.",
      ...ring("corners", up(TB)),
      setup: up(TB),
      alg: TB,
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "이번엔 들어갈 자리가 앞-오른쪽 위가 아니에요. 그 자리를 앞-오른쪽 위로 돌려 쥐고(y), 아랫면을 돌려 코너 블럭을 그 밑으로 데려와요. 데려오면 흰색이 오른쪽을 보니 코너 돌리기를 한 번 쳐서 넣어 보세요.",
      ...ring("corners", up(`y D ${T}`)),
      setup: up(`y D ${T}`),
      alg: `y D ${T}`,
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "흰색이 아래를 보는 흰 코너 블럭이 자리 밑에 있어요. 코너 돌리기를 세 번 쳐서 넣어 보세요.",
      ...ring("corners", up(reps(T, 3))),
      setup: up(reps(T, 3)),
      alg: reps(T, 3),
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "흰 코너 블럭이 제자리에 들었지만 흰색이 오른쪽을 봐요. 코너 돌리기를 두 번 쳐서 바로 세워 보세요.",
      ...ring("corners", up(reps(T, 2))),
      setup: up(reps(T, 2)),
      alg: reps(T, 2),
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "흰 코너 블럭이 제자리에 들었지만 흰색이 앞을 봐요. 거꾸로 두 번 쳐서 바로 세워 보세요.",
      ...ring("corners", up(reps(TB, 2))),
      setup: up(reps(TB, 2)),
      alg: reps(TB, 2),
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "흰 코너 블럭이 다른 위 자리에 잘못 들어가 있어요. 세 걸음으로 넣어요. 먼저 그 블럭이 든 자리를 앞-오른쪽 위로 돌려 쥐고(y') 한 번 쳐서 아래 층으로 빼요. 다음으로 뺀 블럭의 제자리를 앞-오른쪽 위로 돌려 쥐고(y), 아랫면을 돌려 블럭을 자리 밑으로 데려와 넣어요. 그 제자리에는 다른 흰 코너 블럭이 잘못 들어 있어서, 넣을 때 그 블럭이 아래 층으로 밀려나요. 끝으로 밀려난 블럭의 제자리를 앞-오른쪽 위로 돌려 쥐고(y'), 아랫면을 돌려 데려와 넣어요.",
      ...ring("corners", { alg: STUCK_CORNER_SETUP }),
      setup: { alg: STUCK_CORNER_SETUP },
      alg: `y' ${T} y D ${T} y' D' ${T}`,
      goal: "cf-white-corners",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "이번엔 혼자 흰 코너 블럭 넷을 넣어 봐요. 섞인 큐브를 흰 면이 위, 초록 면이 앞이게 쥐었어요. 엣지 블럭은 신경 쓰지 말고 그림의 경우대로 하나씩 넣어요.",
      setup: { rule: "random-cross" },
      goal: "cf-white-corners",
      mask: "corners-centers",
      sheet: "beginner-cf-corners",
    },
    {
      kind: "quiz",
      body: "흰 코너 블럭 넷을 다 넣었어요. 큐브를 뒤집어(z2) 흰 면을 아래로 두고, 노란 코너 블럭 넷을 제자리로 옮겨요. 제자리는 세 색과 같은 색 센터 셋이 만나는 구석이에요. 방향은 그다음에 맞추니 노란색이 옆을 봐도 제자리에 들기만 하면 돼요. 3×3 처음 맞추기의 코너 자리와 같은 공식을 쓰지만 하나가 달라요. 처음 맞추기에서는 위 엣지 블럭이 맞아 있어서 윗면을 돌릴 수 없었어요. 지금은 엣지 블럭을 보지 않으니 윗면을 돌려도 돼요. 그래서 윗면을 한 번씩 돌려 가며 제자리 코너 블럭을 세요. 넷이 되는 방향이 있으면 윗면을 그 방향에 두고 방향 맞추기로 넘어가요. 하나가 되는 방향이 있으면 윗면을 그 방향에 두고 다음 쪽 차례대로 공식을 쳐요. 둘이거나 하나도 없는 방향뿐이면 그대로 공식을 한 번 쳐요.",
      setup: flip(CC),
      mask: "corners-centers",
      sheet: "beginner-cf-place",
      quiz: {
        question: "지금 제자리에 든 노란 코너 블럭은 몇 개일까요?",
        choices: ["하나", "둘", "넷"],
        answer: 0,
        why: "앞-오른쪽 위 블럭 하나만 제자리에 들어 있어요. 그 블럭의 세 색과 같은 색 센터 셋이 만나는 구석이 바로 앞-오른쪽 위예요.",
      },
    },
    {
      kind: "demo",
      body: "제자리 코너 블럭이 하나인 방향을 찾았으면, 윗면은 그대로 두고 큐브 전체를 돌려 쥐어(y) 그 블럭을 앞-오른쪽 위에 둬요. 윗면을 돌리면 그 블럭이 제자리에서 빠져요. 그다음 앞-왼쪽 위 코너 블럭의 제자리를 봐요. 대각선 건너편인 뒤-오른쪽 위면 「코너 자리」 공식 U R U' L' U R' U' L을 한 번, 바로 뒤인 뒤-왼쪽 위면 거꾸로 L' U R U' L U R' U'를 한 번 쳐요. 지금은 앞-왼쪽 위 블럭의 제자리가 뒤-오른쪽 위예요.",
      ...ring("place", flip(CC)),
      setup: flip(CC),
      alg: CC,
      mask: "corners-centers",
      chunks: [
        {
          moves: "U R U'",
          says: "윗면을 돌리고, 오른쪽 층을 돌리고, 윗면을 되돌려요. 이 셋을 한 덩어리로 봐요.",
        },
        { moves: "L'", says: "왼쪽 층을 앞에서 보아 위로 올려요." },
        {
          moves: "U R' U'",
          says: "첫 덩어리를 되돌려요. 가운데 R만 R'로 바뀌어요.",
        },
        {
          moves: "L",
          says: "왼쪽 층을 아래로 되돌려요. 흰 코너 블럭은 모두 돌아오고, 앞-오른쪽 위를 뺀 위 코너 블럭 셋만 자리를 돌아요.",
        },
      ],
    },
    {
      kind: "try",
      body: "앞-오른쪽 위 블럭이 제자리이고, 앞-왼쪽 위 블럭의 제자리는 바로 뒤인 뒤-왼쪽 위예요. 거꾸로 한 번 쳐서 맞춰 보세요.",
      ...ring("place", flip(CORNER_CYCLE_BACK)),
      setup: flip(CORNER_CYCLE_BACK),
      alg: CORNER_CYCLE_BACK,
      goal: "cf-corners-placed",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "지금 쥔 그대로는 제자리 코너 블럭이 하나가 아니에요. 윗면을 한 번씩 돌려 제자리가 하나만 되는 방향을 찾고, 그 블럭을 앞-오른쪽 위로 돌려 쥐고 맞춰 보세요.",
      ...ring("place", flip(`U y ${CC}`)),
      setup: flip(`U y ${CC}`),
      alg: `U y ${CC}`,
      goal: "cf-corners-placed",
      mask: "corners-centers",
    },
    {
      kind: "quiz",
      body: "윗면을 네 방향으로 다 돌려 봐도 제자리가 하나인 방향도, 넷인 방향도 없을 때가 있어요. 그러면 지금 쥔 그대로 공식을 한 번 쳐요.",
      setup: flip(CF_PLACE_NONE),
      mask: "corners-centers",
      quiz: {
        question:
          "윗면을 어떻게 돌려도 제자리가 하나만 되지 않아요. 어떻게 할까요?",
        choices: [
          "그대로 「코너 자리」 공식을 한 번 쳐요",
          "제자리가 둘인 방향에서 멈춰요",
        ],
        answer: 0,
        why: "그대로 한 번 치면 윗면을 돌려 제자리가 하나나 넷이 되는 방향이 생겨요. 그다음은 앞에서 한 대로 해요. 둘만 맞은 채로는 이 공식으로 맞출 수 없어요(공식은 셋을 돌리니 둘만 바꿀 수 없어요).",
      },
    },
    {
      kind: "try",
      body: "그대로 공식을 한 번 친 뒤, 윗면을 돌려 가며 제자리가 하나인 방향을 찾아 마저 맞춰 보세요.",
      ...ring("place", flip(CF_PLACE_NONE)),
      setup: flip(CF_PLACE_NONE),
      alg: CF_PLACE_NONE,
      goal: "cf-corners-placed",
      mask: "corners-centers",
    },
    {
      kind: "try",
      body: "흰 코너 블럭 넷만 맞은 큐브를 노란 면이 위로 오게 쥐었어요. 윗면을 돌려 가며 세어 노란 코너 블럭 넷을 혼자 제자리로 옮겨 보세요.",
      setup: { rule: "cf-white-corners-solved" },
      goal: "cf-corners-placed",
      mask: "corners-centers",
      sheet: "beginner-cf-place",
    },
    {
      kind: "quiz",
      body: "노란 코너 블럭 넷이 제자리에 들었어요. 이제 방향을 맞춰요. 3×3 처음 맞추기의 코너 방향과 똑같아요. 돌아간 코너 블럭을 윗면을 돌려 앞-오른쪽 위로 가져와, 노란색이 오른쪽을 보면 코너 돌리기를 두 번, 앞을 보면 거꾸로 두 번 쳐요. 다음 블럭으로 갈 때는 큐브를 돌려 쥐지 말고 윗면만 돌려요. 그동안 아래 층이 흐트러져 보여도 마지막 블럭까지 치면 돌아와요. 노란색이 모두 위를 보면 윗면을 돌려 코너 블럭을 제자리에 맞추고 끝이에요.",
      setup: flip(CF_TWIST_TWO),
      mask: "corners-centers",
      sheet: "beginner-cf-twist",
      quiz: {
        question: "앞-오른쪽 위 코너 블럭을 바로 세우려면 무엇을 칠까요?",
        // 오답은 이름 붙은 틀린 생각에서만(corners-first-lessons.test.ts 「위 코너 방향 문제의 오답」):
        // 「거꾸로 두 번」은 오른쪽·앞의 짝을 바꿔 기억함, 「한 번」은 제자리와 자리 밑을 가르지 않고 자리 밑 횟수를 씀
        choices: [
          "R' D' R D 두 번",
          "거꾸로 D' R' D R 두 번",
          "R' D' R D 한 번",
        ],
        answer: 0,
        why: "노란색이 오른쪽을 봐요. 제자리에서 노란색이 오른쪽이면 코너 돌리기 두 번, 앞이면 거꾸로 두 번이에요. 한 번은 흰 코너 블럭이 자리 밑에서 흰색이 오른쪽일 때 횟수예요. 이 블럭은 이미 제자리에 들어 있어서, 한 번만 치면 제자리에서 빠져 아래 층으로 내려가요.",
      },
    },
    {
      kind: "demo",
      body: "돌아간 코너 블럭 둘을 차례로 바로 세워요. 첫 블럭을 마친 뒤 아래 층이 흐트러진 것을 보세요. 둘째 블럭을 마치면 돌아와요.",
      ...ring("twist", flip(CF_TWIST_TWO)),
      setup: flip(CF_TWIST_TWO),
      alg: CF_TWIST_TWO,
      mask: "corners-centers",
      chunks: [
        {
          moves: reps(T, 2),
          says: "노란색이 오른쪽이라 코너 돌리기를 두 번 쳐요. 노란색이 위로 오고, 아래 층은 잠깐 흐트러져요.",
        },
        {
          moves: "U",
          says: "윗면만 돌려 돌아간 다음 코너 블럭을 앞-오른쪽 위로 가져와요.",
        },
        {
          moves: reps(TB, 2),
          says: "노란색이 앞이라 거꾸로 두 번 쳐요. 노란색이 위로 오고 아래 층도 돌아와요.",
        },
      ],
    },
    {
      kind: "try",
      body: "이번엔 섞인 큐브에서 코너 블럭 여덟을 끝까지 맞춰 봐요. 흰 코너 블럭 넷을 넣고, 뒤집어 노란 코너 블럭 넷의 자리를 옮기고, 방향을 맞춰요. 아래 그림은 방향 맞추기의 경우예요. 흰 코너 블럭 넣기와 노란 코너 블럭 자리의 경우 그림은 이 강에서 그 차례를 배운 쪽에 있어요.",
      setup: { rule: "random-cross" },
      goal: "cf-corners",
      mask: "corners-centers",
      sheet: "beginner-cf-twist",
    },
  ],
};

const edges: Lesson = {
  id: "333-cf-edges",
  size: 3,
  title: "엣지 열둘",
  summary:
    "코너 블럭을 지키며 엣지 블럭 열둘을 넣어요. 흰 엣지 넷, 노란 엣지 넷을 넣고, 마지막에 가운데 층 엣지 넷을 맞춰요.",
  steps: [
    {
      kind: "quiz",
      body: "코너 블럭 여덟을 다 맞췄어요. 이제 엣지 블럭 열둘을 넣어요. 큐브를 뒤집어(z2) 흰 면을 다시 위로 두고, 흰 엣지 넷 → 노란 엣지 넷 → 가운데 층 엣지 넷 차례로 넣어요. 넣는 동안 가운데 층도 돌려요. M은 L과 R 사이 가운데 층을 L을 돌리는 방향과 같은 쪽으로, E는 U와 D 사이 가운데 층을 D를 돌리는 방향과 같은 쪽으로 돌려요.\n가운데 층을 돌리면 옆면 센터 블럭이 따라 움직여요. 그래서 엣지 블럭이 들어갈 자리는 센터 블럭이 아니라 그 자리 양쪽 코너 블럭의 색으로 찾아요. 위-왼쪽 자리라면 흰색과, 양쪽 코너 블럭의 왼쪽 스티커 색을 가진 엣지 블럭이 들어가요.",
      setup: up(KF),
      quiz: {
        question:
          "위-왼쪽 자리 양쪽 코너 블럭의 왼쪽 스티커는 주황이에요. 위-왼쪽에 들어갈 엣지 블럭은 무엇일까요?",
        choices: [
          "흰-주황 엣지 블럭",
          "왼쪽 센터 블럭과 같은 색이 붙은 흰 엣지 블럭",
        ],
        answer: 0,
        why: "자리는 코너 블럭 색으로 찾아요. 지금 왼쪽 센터 블럭은 가운데 층과 함께 돌아가 있어 주황이 아니에요.",
      },
    },
    {
      kind: "demo",
      body: "위·아래 층 엣지 자리 가운데 아직 맞는 엣지 블럭이 들지 않은 자리를 「빈자리」라고 부를게요. 다른 엣지 블럭이 들어 있어도 넣으면 빠져나오니 빈자리예요. 맞출 조각은 흰-주황 엣지 블럭이고, 지금 앞-오른쪽 가운데 층에 있어요. 들어갈 빈자리는 위-왼쪽이고 이미 위-왼쪽에 와 있어요. 흰 스티커가 오른쪽을 보면 L E' L'을 쳐요.",
      ...ring("white", up(KF)),
      setup: up(KF),
      alg: KF,
      chunks: [
        {
          moves: "L",
          says: "왼쪽 층을 아래로 돌려 위-왼쪽 빈자리를 앞-왼쪽, 가운데 층으로 내려요.",
        },
        {
          moves: "E'",
          says: "가운데 층을 돌려 흰-주황 엣지 블럭을 앞-오른쪽에서 앞-왼쪽, 내려온 빈자리로 옮겨요.",
        },
        {
          moves: "L'",
          says: "왼쪽 층을 되돌려요. 엣지 블럭이 흰색을 위로 하고 위-왼쪽에 들어가고, 코너 블럭도 제자리로 돌아와요.",
        },
      ],
    },
    {
      kind: "quiz",
      body: "흰 엣지 블럭은 어디에 있든 그림의 네 경우 가운데 하나예요. 먼저 넣을 흰 엣지 블럭을 고르고, 그 블럭이 들어갈 빈자리를 코너 블럭 색으로 찾아 위-왼쪽에 오게 돌려 쥐어요(y). 블럭이 가운데 층에 있으면 가운데 층을 돌려(E·E'·E2 가운데 하나) 흰 스티커가 오른쪽을 보게 해요. 그러면 블럭은 앞-오른쪽이나 뒤-오른쪽에 와요. 앞-오른쪽이면 L E' L', 뒤-오른쪽이면 L' E L이에요. 블럭이 아래 층에 있으면 아랫면을 돌려 아래-왼쪽에 두고 L E' L'로 가운데 층에 꺼내요. 위 층 다른 자리에 들었거나 제자리에서 뒤집혀 있으면, 그 블럭이 든 자리를 위-왼쪽에 두고 L E' L'로 아래 층에 내려요. 꺼내거나 내린 뒤에는 넣을 빈자리를 다시 위-왼쪽에 오게 돌려 쥐고(y), 블럭이 놓인 곳의 경우대로 이어서 넣어요. 이미 제자리에 바르게 든 블럭은 그대로 둬요.",
      setup: up(KB),
      sheet: "beginner-cf-white",
      quiz: {
        question:
          "흰 스티커가 오른쪽을 보는 엣지 블럭이 뒤-오른쪽에 있어요. 무엇을 칠까요?",
        choices: ["L E' L'", "L' E L"],
        answer: 1,
        why: "뒤-오른쪽이면 L' E L이에요. 왼쪽 층을 반대로 돌려 빈자리를 뒤-왼쪽으로 내리고, 가운데 층을 반대로 돌려 블럭을 그리로 옮겨요.",
      },
    },
    {
      kind: "demo",
      body: "뒤-오른쪽에 있는 블럭은 L' E L로 넣어요. L E' L'과 같은 꼴을 돌리는 방향만 모두 반대로 친 거예요.",
      ...ring("white", up(KB)),
      setup: up(KB),
      alg: KB,
      chunks: [
        {
          moves: "L'",
          says: "왼쪽 층을 위로 돌려 위-왼쪽 빈자리를 뒤-왼쪽, 가운데 층으로 내려요.",
        },
        {
          moves: "E",
          says: "가운데 층을 돌려 엣지 블럭을 뒤-오른쪽에서 뒤-왼쪽, 내려온 빈자리로 옮겨요.",
        },
        {
          moves: "L",
          says: "왼쪽 층을 되돌려요. 엣지 블럭이 위-왼쪽에 들어가고 코너 블럭도 제자리로 돌아와요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰-주황 엣지 블럭이 가운데 층에 있는데 흰 스티커가 오른쪽을 보지 않아요. 가운데 층을 돌려 흰 스티커가 오른쪽을 보게 하고, 앞-오른쪽인지 뒤-오른쪽인지 보고 넣어 보세요.",
      ...ring("white", up(`E ${KF}`)),
      setup: up(`E ${KF}`),
      alg: `E ${KF}`,
      goal: "cf-white-edges",
    },
    {
      kind: "try",
      body: "이번엔 빈자리가 위-왼쪽이 아니에요. 넣을 엣지 블럭이 들어갈 빈자리를 코너 블럭 색으로 찾아 위-왼쪽에 오게 돌려 쥐고(y), 흰 스티커를 보고 넣어 보세요.",
      ...ring("white", up(`y ${KB}`)),
      setup: up(`y ${KB}`),
      alg: `y ${KB}`,
      goal: "cf-white-edges",
    },
    {
      kind: "demo",
      body: "넣을 흰 엣지 블럭이 아래 층에 있으면 가운데 층으로 꺼낸 뒤 넣어요. 아랫면을 돌려 블럭을 아래-왼쪽에 두고 L E' L'을 치면 아래-왼쪽 블럭이 가운데 층으로 나와요. 아랫면을 돌리면 아래 층 코너 블럭도 함께 돌아가지만, 흰 엣지를 다 넣은 뒤 한 번에 맞춰요.",
      ...ring("white", up(CF_WHITE_DOWN)),
      setup: up(CF_WHITE_DOWN),
      alg: CF_WHITE_DOWN,
      chunks: [
        {
          moves: "D'",
          says: "아랫면을 돌려 흰-주황 엣지 블럭을 아래-앞에서 아래-왼쪽으로 옮겨요.",
        },
        {
          moves: KF,
          says: "아래-왼쪽 엣지 블럭이 뒤-오른쪽, 가운데 층으로 나와요. 위-왼쪽에는 앞-오른쪽에 있던 다른 엣지 블럭이 잠깐 들어가요.",
        },
        {
          moves: KB,
          says: "흰 스티커가 오른쪽을 보는 뒤-오른쪽이니 L' E L로 넣어요.",
        },
      ],
    },
    {
      kind: "demo",
      body: "흰-주황 엣지 블럭이 제자리인 위-왼쪽에 들었지만 뒤집혀 있어요. 위 층에 있는 블럭은 가운데 층으로 바로 꺼낼 수 없어요. 그 블럭이 든 자리를 위-왼쪽에 두고 L E' L'을 쳐서 아래-왼쪽으로 내린 뒤, 아래 층에서 꺼내는 차례대로 넣어요.",
      ...ring("white", up(CF_WHITE_TOP)),
      setup: up(CF_WHITE_TOP),
      alg: CF_WHITE_TOP,
      chunks: [
        {
          moves: KF,
          says: "위-왼쪽 엣지 블럭이 아래-왼쪽으로 내려가요.",
        },
        {
          moves: KF,
          says: "한 번 더 치면 아래-왼쪽 엣지 블럭이 뒤-오른쪽, 가운데 층으로 나와요.",
        },
        {
          moves: KB,
          says: "흰 스티커가 오른쪽을 보는 뒤-오른쪽이니 L' E L로 넣어요. 흰색이 위를 보며 들어가요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰 엣지 넷이 다 들어갔는데 아래 층 코너 블럭이 위 층 코너 블럭과 어긋나 있어요. 아래 층에서 엣지 블럭을 꺼내느라 아랫면을 돌렸기 때문이에요. 아랫면을 돌려 아래 층 코너 블럭을 제자리로 옮겨 보세요. 제자리는 위 층 코너 블럭이 알려 줘요. 아래 층 코너 블럭이 같은 옆면 색을 가진 위 층 코너 블럭 바로 밑에 오는 자리예요.",
      setup: up("D'"),
      alg: "D'",
      goal: "cf-white-edges",
    },
    {
      kind: "try",
      body: "코너 블럭만 맞은 큐브를 흰 면이 위로 오게 쥐었어요. 흰 엣지 넷을 혼자 넣어 보세요. 다 넣으면 아랫면을 돌려 아래 층 코너 블럭을 맞추는 것까지예요.",
      setup: { rule: "cf-corners-solved" },
      goal: "cf-white-edges",
      sheet: "beginner-cf-white",
    },
    {
      kind: "quiz",
      body: "흰 엣지 넷을 다 넣었어요. 큐브를 뒤집어(z2) 노란 면을 위로 두고 노란 엣지 넷을 넣어요. 이번에는 L E' L'을 쓸 수 없어요. L E' L'을 치면 아래-왼쪽에 맞춰 둔 흰 엣지 블럭이 밀려나기 때문이에요. 그래서 위·아래 층의 다른 엣지 블럭을 건드리지 않는 공식 R' E' R2 E' R'을 써요. 채울 노란 빈자리를 위-오른쪽에 두고, 가운데 층을 돌려 넣을 엣지 블럭을 앞-왼쪽에 노란 스티커가 앞을 보게 두면 한 번이에요.",
      setup: flip(P),
      sheet: "beginner-cf-yellow",
      quiz: {
        question:
          "노란 스티커가 앞을 보는 엣지 블럭이 앞-왼쪽에 있어요. 공식을 몇 번 칠까요?",
        choices: ["한 번", "두 번"],
        answer: 0,
        why: "앞-왼쪽에서 노란 스티커가 앞을 보면 한 번에 위-오른쪽으로 들어가요.",
      },
    },
    {
      kind: "demo",
      body: "R' E' R2 E' R'은 L E' L'과 같은 꼴 둘을 이은 거예요. 왼쪽 층 대신 오른쪽 층을 돌렸다 되돌리는 사이에 가운데 층을 돌리는 R' E' R과, 오른쪽 층만 반대로 돌린 R E' R'이에요. 둘을 잇는 가운데 R R은 이어서 R2로 쳐요.",
      ...ring("yellow", flip(P)),
      setup: flip(P),
      alg: "R' E' R R E' R'",
      chunks: [
        {
          moves: "R' E' R",
          says: "오른쪽 층을 아래로 돌려 위-오른쪽 자리를 앞-오른쪽, 가운데 층으로 내리고, 가운데 층을 돌린 뒤 오른쪽 층을 되돌려요. 넣을 엣지 블럭은 앞-왼쪽에서 뒤-왼쪽으로, 위-오른쪽에 있던 블럭은 앞-왼쪽으로 가요. 아래-오른쪽 엣지 블럭이 잠깐 위-오른쪽에 올라와요.",
        },
        {
          moves: "R E' R'",
          says: "같은 꼴을 오른쪽 층만 반대로 돌려 쳐요. 넣을 엣지 블럭이 위-오른쪽에 들어가고, 아래-오른쪽 엣지 블럭은 제자리로 돌아와요.",
        },
      ],
    },
    {
      kind: "try",
      body: "채울 노란 빈자리를 위-오른쪽에 오게 돌려 쥐고(y), 공식을 한 번 쳐서 넣어 보세요.",
      ...ring("yellow", flip(`y ${P}`)),
      setup: flip(`y ${P}`),
      alg: `y ${P}`,
      goal: "cf-yellow-edges",
    },
    {
      kind: "demo",
      body: "가운데 층을 네 방향으로 돌려 봐도 노란 스티커가 앞을 보는 앞-왼쪽에 놓이지 않을 때가 있어요. 그러면 노란 스티커가 뒤를 보는 뒤-왼쪽에 두고 공식을 두 번 쳐요. 한 번 치면 뒤-왼쪽 블럭이 앞-왼쪽으로 오면서 노란 스티커가 앞을 봐요.",
      ...ring("yellow", flip(CF_YELLOW_BACK)),
      setup: flip(CF_YELLOW_BACK),
      alg: CF_YELLOW_BACK,
      chunks: [
        {
          moves: "E",
          says: "가운데 층을 돌려 넣을 엣지 블럭을 뒤-왼쪽에, 노란 스티커가 뒤를 보게 둬요.",
        },
        {
          moves: P,
          says: "한 번 치면 그 블럭이 앞-왼쪽으로 와요. 노란 스티커가 앞을 봐요.",
        },
        {
          moves: P,
          says: "한 번 더 치면 위-오른쪽에 들어가요.",
        },
      ],
    },
    {
      kind: "try",
      body: "채울 노란 빈자리를 위-오른쪽에 오게 돌려 쥐고(y), 가운데 층을 돌려 보세요. 노란 스티커가 앞을 보는 앞-왼쪽에 둘 수 없으면 뒤를 보는 뒤-왼쪽에 두고 두 번 쳐서 넣어 보세요.",
      ...ring("yellow", flip(`y E2 ${P} ${P}`)),
      setup: flip(`y E2 ${P} ${P}`),
      alg: `y E2 ${P} ${P}`,
      goal: "cf-yellow-edges",
    },
    {
      kind: "demo",
      body: "넣을 노란 엣지 블럭이 위 층 다른 자리에 들었거나 제자리에서 뒤집혀 있으면, 그 블럭이 든 자리를 위-오른쪽에 두고 공식을 한 번 쳐요. 블럭이 뒤-왼쪽, 가운데 층으로 나와요. 그 뒤 넣을 빈자리를 다시 위-오른쪽에 오게 돌려 쥐고 가운데 층 경우대로 넣어요. 지금은 위-오른쪽 블럭이 제자리에서 뒤집혀 있어요.",
      ...ring("yellow", flip(CF_YELLOW_TOP)),
      setup: flip(CF_YELLOW_TOP),
      alg: CF_YELLOW_TOP,
      chunks: [
        {
          moves: P,
          says: "위-오른쪽 블럭이 뒤-왼쪽, 가운데 층으로 나와요.",
        },
        {
          moves: "E",
          says: "가운데 층을 돌려 그 블럭을 앞-왼쪽에, 노란 스티커가 앞을 보게 둬요.",
        },
        {
          moves: P,
          says: "한 번 치면 노란색이 위를 보며 위-오른쪽에 들어가요.",
        },
      ],
    },
    {
      kind: "try",
      body: "코너 블럭과 흰 엣지 넷이 맞은 큐브를 노란 면이 위로 오게 쥐었어요. 노란 엣지 넷을 혼자 넣어 보세요.",
      setup: { rule: "cf-white-edges-solved" },
      goal: "cf-yellow-edges",
      sheet: "beginner-cf-yellow",
    },
    {
      kind: "quiz",
      body: "위·아래 층 엣지 여덟을 다 넣었어요. 남은 것은 가운데 층의 엣지 블럭 넷과, 그동안 비켜 간 옆면 센터 블럭 넷이에요. 흰 면이 왼쪽에 오게 큐브를 돌려 쥐어요(z). 그러면 남은 가운데 층이 세로로 서서 M으로 돌릴 수 있어요. 이제부터 이 층을 「세로 가운데 층」, 윗면과 아랫면 사이 층을 「가로 가운데 층」이라고 나눠 부를게요. 먼저 M을 돌려 센터 블럭을 제자리로 옮겨요. 앞 센터 블럭의 제자리는 앞면 코너 블럭의 앞 스티커 색이 알려 줘요. 앞 센터 블럭이 제자리에 오면 가운데 층의 센터 블럭 넷이 모두 제자리예요. 그다음 엣지 블럭 넷의 자리를 맞추고, 마지막에 뒤집힌 것을 바로 세워요.",
      setup: side(MID_CYCLE),
      sheet: "beginner-cf-middle",
      quiz: {
        question:
          "세로 가운데 층의 엣지 블럭 넷 가운데 제자리에 든 것은 몇 개일까요?",
        choices: ["하나", "둘", "넷"],
        answer: 0,
        why: "아래-뒤 엣지 블럭 하나만 제자리예요. 나머지 셋은 서로 자리가 바뀌어 있어요.",
      },
    },
    {
      kind: "try",
      body: "앞 센터 블럭이 제자리가 아니에요. 앞면 코너 블럭의 앞 스티커 색을 보고, M을 돌려(M·M'·M2 가운데 하나) 그 색의 센터 블럭을 앞으로 옮겨 보세요.",
      setup: side("M'"),
      alg: "M'",
      goal: "solved",
    },
    {
      kind: "demo",
      body: "제자리 엣지 블럭이 하나면, 흰 면·노란 면을 옆에 둔 채 큐브를 앞뒤로 돌려 쥐어(x·x'·x2 가운데 하나) 그 블럭을 아래-뒤에 둬요. 그다음 위-뒤 블럭의 제자리를 봐요. 위-앞이면 M' U2 M U2를 쳐요. 세로 가운데 층을 올리고, 윗면을 반 바퀴, 세로 가운데 층을 되돌리고, 윗면을 되돌리는 꼴이에요. 셋이 위-뒤 → 위-앞 → 아래-앞 → 위-뒤로 한 자리씩 돌아요.",
      ...ring("middle", side(MID_CYCLE)),
      setup: side(MID_CYCLE),
      alg: MID_CYCLE,
      chunks: [
        {
          moves: "M'",
          says: "세로 가운데 층을 올려요. 위-앞 엣지 블럭은 위-뒤로, 아래-앞 엣지 블럭은 위-앞으로 가요.",
        },
        {
          moves: "U2",
          says: "윗면을 반 바퀴 돌려 위-앞과 위-뒤 엣지 블럭을 맞바꿔요. 위 층 코너 블럭도 반 바퀴 돌아요.",
        },
        { moves: "M", says: "세로 가운데 층을 되돌려요." },
        {
          moves: "U2",
          says: "윗면을 되돌려요. 위 층 코너 블럭이 제자리로 오고, 엣지 블럭 셋만 자리를 돌았어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "위-뒤 블럭의 제자리가 위-앞이 아니라 아래-앞이면, 셋이 반대 방향(위-앞 → 위-뒤)으로 돌아야 맞아요. 그때는 거꾸로 친 U2 M' U2 M을 쳐요. 제자리 엣지 블럭을 아래-뒤에 오게 돌려 쥐고 맞춰 보세요.",
      ...ring("middle", side(`x2 ${MID_CYCLE_BACK}`)),
      setup: side(`x2 ${MID_CYCLE_BACK}`),
      alg: `x2 ${MID_CYCLE_BACK}`,
      goal: "solved",
    },
    {
      kind: "demo",
      body: "제자리 엣지 블럭이 하나도 없으면 둘씩 맞바뀐 거예요. 위 둘과 아래 둘이 각각 앞뒤로 바뀌었으면 M2 U2 M2 U2를 쳐요. 위-앞 ↔ 아래-앞처럼 위아래로 바뀌었으면 앞뒤로 돌려 쥐어(x) 위 둘·아래 둘이 앞뒤로 바뀐 모양으로 만들어요.",
      setup: side(MID_SWAP),
      alg: MID_SWAP,
      chunks: [
        {
          moves: "M2",
          says: "세로 가운데 층을 반 바퀴 돌려요. 위-앞 ↔ 아래-뒤, 위-뒤 ↔ 아래-앞이 맞바뀌어요.",
        },
        { moves: "U2", says: "윗면을 반 바퀴 돌려요." },
        { moves: "M2", says: "세로 가운데 층을 되돌려요." },
        {
          moves: "U2",
          says: "윗면을 되돌려요. 위-앞 ↔ 위-뒤, 아래-앞 ↔ 아래-뒤 둘씩만 바뀌었어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "위-앞 ↔ 아래-앞, 위-뒤 ↔ 아래-뒤로 위아래로 바뀌었어요. 앞뒤로 돌려 쥐어(x) 위 둘·아래 둘이 앞뒤로 바뀐 모양을 만들고 맞춰 보세요.",
      setup: side(`x ${MID_SWAP}`),
      alg: `x ${MID_SWAP}`,
      goal: "solved",
    },
    {
      kind: "demo",
      body: "대각선끼리(위-앞 ↔ 아래-뒤, 위-뒤 ↔ 아래-앞) 바뀌었으면 E2 M' E2 M'를 쳐요. 지금 쥔 모습에서 E는 가로 가운데 층이에요. E2는 흰·노란 엣지 블럭 몇 개와 흰·노란 센터 블럭도 잠깐 옮기지만, 다음 E2로 돌아와요.",
      setup: side(MID_CROSS),
      alg: MID_CROSS,
      chunks: [
        { moves: "E2", says: "가로 가운데 층을 반 바퀴 돌려요." },
        { moves: "M'", says: "세로 가운데 층을 올려요." },
        { moves: "E2", says: "가로 가운데 층을 되돌려요." },
        {
          moves: "M'",
          says: "세로 가운데 층을 한 번 더 올려요. 위-앞 ↔ 아래-뒤, 위-뒤 ↔ 아래-앞이 맞바뀌었어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "대각선끼리 바뀐 엣지 블럭 넷이에요. E2 M' E2 M'를 쳐서 제자리로 옮겨 보세요.",
      setup: side(MID_CROSS),
      alg: MID_CROSS,
      goal: "solved",
    },
    {
      kind: "quiz",
      body: "가운데 층 엣지 블럭 넷이 모두 제자리에 들었으면, 뒤집혀 든 것을 바로 세워요. 뒤집힌 블럭은 늘 둘이나 넷이에요. 이웃한 둘이면 그 둘이 위-앞·위-뒤에 오게 앞뒤로 돌려 쥐고(x) M' U M' U M' U2 M U M U M U2를 쳐요. 이 열두 수를 「뒤집기 공식」이라고 불러요. 둘이 대각선(위-앞·아래-뒤나 위-뒤·아래-앞)에 있으면 앞뒤로 돌려 쥐어(x) 위-뒤·아래-앞에 두고, F2를 치고, 뒤집기 공식을 치고, 다시 F2를 쳐요. 넷이면 둘씩 두 번 해요.",
      setup: side(MF),
      sheet: "beginner-cf-flip",
      quiz: {
        question: "뒤집힌 엣지 블럭은 몇 개일까요?",
        choices: ["둘", "넷"],
        answer: 0,
        why: "위-앞과 위-뒤 블럭 둘이 제자리에서 뒤집혀 있어요.",
      },
    },
    {
      kind: "demo",
      body: "뒤집기 공식은 열두 수지만 같은 꼴 둘을 이은 거예요. 앞 덩어리는 세로 가운데 층과 윗면을 번갈아 돌리고, 뒤 덩어리는 세로 가운데 층만 반대로 돌려 같은 꼴을 쳐요.",
      ...ring("flip", side(MF)),
      setup: side(MF),
      alg: MF,
      chunks: [
        {
          moves: "M' U M' U M' U2",
          says: "세로 가운데 층을 올리고 윗면을 돌리기를 세 번 해요(끝은 반 바퀴). 위-뒤 엣지 블럭이 제자리에서 뒤집히고, 나머지는 잠깐 흐트러져요.",
        },
        {
          moves: "M U M U M U2",
          says: "같은 꼴을 세로 가운데 층만 반대로 돌려 쳐요. 흐트러진 블럭이 돌아오고 위-앞 엣지 블럭이 뒤집혀요.",
        },
      ],
    },
    {
      kind: "demo",
      body: "뒤집힌 둘이 위-뒤와 아래-앞처럼 대각선에 있으면, F2로 아래-앞 블럭을 위-앞으로 옮겨 이웃한 둘로 만들고, 뒤집기 공식을 친 뒤 F2로 되돌려요.",
      ...ring("flip", side(CF_FLIP_DIAGONAL)),
      setup: side(CF_FLIP_DIAGONAL),
      alg: CF_FLIP_DIAGONAL,
      chunks: [
        {
          moves: "F2",
          says: "아래-앞 엣지 블럭을 위-앞으로 옮겨요. 앞면의 다른 블럭도 함께 돌지만 마지막 F2로 돌아와요.",
        },
        {
          moves: MF,
          says: "위-앞과 위-뒤 블럭을 뒤집어요.",
        },
        {
          moves: "F2",
          says: "앞면을 되돌려 위-앞 블럭을 아래-앞 제자리로 보내요.",
        },
      ],
    },
    {
      kind: "try",
      body: "뒤집힌 블럭이 넷이에요. 이웃한 둘씩 두 번 뒤집어 보세요. 한 번 뒤집은 뒤 남은 둘(아래-앞·아래-뒤)이 위-앞·위-뒤에 오게 앞뒤로 반 바퀴 돌려 쥐어요(x2).",
      ...ring("flip", side(`${MF} x2 ${MF}`)),
      setup: side(`${MF} x2 ${MF}`),
      alg: `${MF} x2 ${MF}`,
      goal: "solved",
    },
    {
      kind: "try",
      body: "위·아래 층 엣지 여덟이 맞은 큐브를 흰 면이 왼쪽에 오게 쥐었어요. 센터 블럭 → 엣지 블럭의 자리 → 뒤집기 차례로 가운데 층을 혼자 맞춰 보세요.",
      setup: { rule: "cf-ud-solved" },
      goal: "solved",
      sheet: "beginner-cf-middle",
    },
    {
      kind: "try",
      body: "이번엔 코너 블럭만 맞은 큐브에서 엣지 열둘을 끝까지 넣어 봐요. 흰 엣지 넷, 뒤집어 노란 엣지 넷, 돌려 쥐어 가운데 층이에요. 아래 그림은 뒤집기 경우이고, 흰 엣지·노란 엣지·가운데 층 자리의 경우 그림은 이 강에서 그 차례를 배운 쪽에 있어요. 이것까지 맞추면 코너 먼저 해법을 다 배운 거예요!",
      setup: { rule: "cf-corners-solved" },
      goal: "solved",
      sheet: "beginner-cf-flip",
    },
  ],
};

/** 3×3 「코너 먼저」(docs/47 16-59): 코너 블럭 여덟을 먼저, 엣지 블럭 열둘을 가운데 층으로 */
export const CORNERS_FIRST_333: Course = {
  id: "333-corners-first",
  size: 3,
  title: "코너 먼저",
  summary:
    "코너 블럭 여덟을 3×3 처음 맞추기의 공식으로 먼저 맞추고, 엣지 블럭 열둘을 코너 블럭이 없는 가운데 층을 돌리는 공식으로 넣어요.",
  lessons: [intro, corners, edges],
};
