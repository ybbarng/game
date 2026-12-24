// 3×3 십자와 F2L(docs/60 3절 1·2번, docs/standing-rules.md 1절 「3×3 배우기의 큰 길」). 처음 맞추기 해법 다음, 2단계 OLL·PLL
// 앞에서 아래 두 층을 빠르게 맞추는 법을 따로 배운다: 흰 십자를 처음부터 아래에(「십자를 아래에서」) → 넣은 블럭을 지키며
// 마지막 흰 엣지 블럭 넣기(셋이 제자리일 때 여섯 모양) → 아랫면을 돌려 차례 맞추기(차례가 어긋난 아래 층 블럭 포함) →
// 8수 안에 → F2L 짝 → F2L 갈래 강 넷(41가지 모두, lessons-f2l.ts). 「십자를 아래에서」와 「F2L 짝」은 예전 CFOP 강의의
// 강을 id 그대로 옮겼다(lessons-cfop.ts). 십자 상황과 답은 모두 십자 최적 풀이기의 가장 짧은 수다(cross-down.ts,
// cross-down.test.ts가 본다).
import {
  EIGHT_DEMO,
  EIGHT_TRIES,
  LAST_DOWN_SIDE,
  LAST_MIDDLE,
  LAST_MIDDLE_FLIPPED,
  LAST_TOP,
  LAST_TOP_SIDE,
  REL_ALL,
  REL_DOWN,
  REL_TRY,
  REL_TWO,
} from "./cross-down";
import { flip } from "./lessons-2look";
import { cross, f2lPair } from "./lessons-cfop";
import { F2L_GROUP_LESSONS } from "./lessons-f2l";
import type { Course, Lesson } from "./types";

/** 위-앞에서 흰색이 앞: U'로 위-오른쪽에 옮기면 「위 층, 흰색이 옆」 */
export const LAST_TOP_SIDE_FRONT = "U' R' F R";
/** 가운데 층 앞-왼쪽, 초록이 앞면: F' 한 번 */
export const LAST_MIDDLE_LEFT = "F'";
/** 가운데 층 뒤-오른쪽, 초록이 뒷면: D2로 빈 제자리를 뒷면 밑에 두고 B' 뒤 D2 */
export const LAST_MIDDLE_BACK = "D2 B' D2";
/** 가운데 층 뒤-오른쪽, 초록이 오른쪽 면: D로 빈 제자리를 오른쪽 면 밑에 두고 R 뒤 D' */
export const LAST_MIDDLE_BACK_RIGHT = "D R D'";

const last: Lesson = {
  id: "333-cross-last",
  size: 3,
  title: "마지막 흰 엣지 블럭",
  summary:
    "흰 엣지 블럭 셋을 넣은 뒤 남은 하나가 있을 수 있는 여섯 모양과, 넣은 블럭을 지키며 넣는 법이에요.",
  steps: [
    {
      kind: "quiz",
      body: "흰 엣지 블럭 셋을 아래에 넣었어요. 남은 흰-초록 엣지 블럭을 넣을 때는 이미 넣은 셋을 흐트러뜨리면 안 돼요. 셋이 아래 층의 다른 자리를 모두 차지해서, 그 블럭이 있을 수 있는 모양은 표의 여섯뿐이고 모양마다 넣는 법이 정해져 있어요. 흰-초록 엣지 블럭이 들어갈 아래 층 자리는 아직 흰 엣지 블럭이 없어 「빈 제자리」라고 부를게요. 아랫면을 돌려야 하는 모양은 잠깐 돌렸다가 바로 되돌려요.",
      setup: flip(LAST_TOP_SIDE),
      mask: "cross",
      sheet: "beginner-cross-down",
      quiz: {
        question: "이 큐브의 흰-초록 엣지 블럭은 어느 모양일까요?",
        choices: ["위 층, 흰색이 위", "위 층, 흰색이 옆", "가운데 층"],
        answer: 1,
        why: "위-오른쪽에 있고 흰색이 오른쪽을 봐요. 위 층, 흰색이 옆이에요.",
      },
    },
    {
      kind: "demo",
      body: "위 층에서 흰색이 위를 보면 윗면을 돌려 앞면 위, 곧 초록 센터 블럭 위에 옮기고 F2로 내려요. 이 큐브는 흰-초록 엣지 블럭이 위-오른쪽에 있어 U 한 번이에요. 윗면을 돌려도 아래에 넣은 흰 엣지 블럭은 움직이지 않아요.",
      setup: flip(LAST_TOP),
      alg: LAST_TOP,
      mask: "cross",
    },
    {
      kind: "demo",
      body: "위 층에서 흰색이 옆을 보면, 앞면 위로 옮겨 F2로 내렸을 때 흰색이 앞을 봐요. 그래서 흰색이 오른쪽을 보게 위-오른쪽에 두고, 오른쪽 면으로 먼저 가운데 층에 내려요.",
      setup: flip(LAST_TOP_SIDE),
      alg: LAST_TOP_SIDE,
      mask: "cross",
      chunks: [
        {
          moves: "R'",
          says: "흰-초록 엣지 블럭을 가운데 층 앞-오른쪽으로 내려요. 초록이 앞면에 붙어요. 아래-오른쪽 흰 엣지 블럭은 잠깐 뒤-오른쪽으로 비켜나요.",
        },
        { moves: "F", says: "앞면을 돌려 넣어요. 흰색이 아래를 봐요." },
        {
          moves: "R",
          says: "오른쪽 면을 되돌려 비켜난 흰 엣지 블럭을 제자리에 돌려놓아요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰-초록 엣지 블럭이 위-앞에서 흰색이 앞을 봐요. U'로 위-오른쪽에 옮기면 앞 쪽과 같은 모양이에요.",
      setup: flip(LAST_TOP_SIDE_FRONT),
      alg: LAST_TOP_SIDE_FRONT,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "demo",
      body: "가운데 층에서 초록이 앞면에 붙어 있으면, 흰색이 아래로 가는 쪽으로 앞면을 한 번 돌려요. 앞-오른쪽이면 F예요.",
      setup: flip(LAST_MIDDLE),
      alg: LAST_MIDDLE,
      mask: "cross",
    },
    {
      kind: "try",
      body: "흰-초록 엣지 블럭이 앞-왼쪽에 있고 초록이 앞면에 붙어 있어요. 흰색이 아래로 가는 쪽으로 앞면을 돌려 보세요.",
      setup: flip(LAST_MIDDLE_LEFT),
      alg: LAST_MIDDLE_LEFT,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "demo",
      body: "가운데 층에서 흰색이 앞면에 붙어 있으면, 앞면으로 내렸을 때 흰색이 앞을 봐요. 그래서 초록이 붙은 오른쪽 면으로 내리는데, 그 밑 아래-오른쪽에는 넣어 둔 흰 엣지 블럭이 있어요. 아랫면을 돌려 빈 제자리를 그 밑에 데려온 뒤 내리고, 아랫면을 되돌려요.",
      setup: flip(LAST_MIDDLE_FLIPPED),
      alg: LAST_MIDDLE_FLIPPED,
      mask: "cross",
      chunks: [
        {
          moves: "D",
          says: "아랫면을 돌려 빈 제자리를 아래-오른쪽, 곧 오른쪽 면을 돌리면 흰-초록 엣지 블럭이 내려올 곳에 둬요. 넣은 흰 엣지 블럭 셋도 함께 돌아요.",
        },
        { moves: "R'", says: "오른쪽 면을 돌려 내려요. 흰색이 아래를 봐요." },
        {
          moves: "D'",
          says: "아랫면을 되돌려요. 흰 엣지 블럭 넷이 모두 제자리예요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰-초록 엣지 블럭이 뒤-오른쪽에 있고 초록이 뒷면에 붙어 있어요. 빈 제자리를 뒷면 밑에 두려면 아랫면을 두 번 돌려요.",
      setup: flip(LAST_MIDDLE_BACK),
      alg: LAST_MIDDLE_BACK,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "demo",
      body: "제자리에서 흰색이 앞을 보며 뒤집혀 있으면, 앞면을 한 번 돌려 가운데 층에 올려요. 그러면 흰색이 앞면에 붙은 가운데 층 모양이라 그대로 이어 가요.",
      setup: flip(LAST_DOWN_SIDE),
      alg: LAST_DOWN_SIDE,
      mask: "cross",
      chunks: [
        {
          moves: "F",
          says: "앞면을 돌려 가운데 층 앞-왼쪽에 올려요. 흰색은 앞면에, 초록은 왼쪽 면에 붙어요.",
        },
        {
          moves: "D' L D",
          says: "아랫면을 돌려 빈 제자리를 아래-왼쪽에 두고, 왼쪽 면으로 내린 뒤, 아랫면을 되돌려요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰-초록 엣지 블럭이 뒤-오른쪽에 있고 초록이 오른쪽 면에 붙어 있어요. 표에서 어느 모양인지 찾아 넣어 보세요.",
      setup: flip(LAST_MIDDLE_BACK_RIGHT),
      alg: LAST_MIDDLE_BACK_RIGHT,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "quiz",
      body: "아랫면을 돌리면 넣어 둔 흰 엣지 블럭도 모두 함께 돌아요. 그래도 아랫면을 되돌리기만 하면 넷이 다시 제자리예요.",
      setup: flip(LAST_MIDDLE_FLIPPED),
      mask: "cross",
      quiz: {
        question: "마지막 흰 엣지 블럭을 넣으려고 아랫면을 돌렸다면?",
        choices: ["넣은 뒤 아랫면을 되돌려요", "그대로 두고 다음 단계로 가요"],
        answer: 0,
        why: "넣어 둔 흰 엣지 블럭이 옆 센터와 어긋난 채 남으면 십자가 다 된 것이 아니에요. 되돌리면 넷이 모두 제자리예요.",
      },
    },
  ],
};

const order: Lesson = {
  id: "333-cross-order",
  size: 3,
  title: "아랫면을 돌려 차례 맞추기",
  summary:
    "처음 흰 엣지 블럭 몇은 옆 센터가 아니라 서로의 차례에 맞춰 넣고, 아랫면을 돌려 넷을 함께 맞춰요.",
  steps: [
    {
      kind: "quiz",
      body: "흰 엣지 블럭을 하나씩 옆 센터에 맞춰 넣으면 수가 늘어요. 흰 면을 아래로 쥐면 옆 센터는 앞 초록, 오른쪽 주황, 뒤 파랑, 왼쪽 빨강 차례예요. 아래 층에 넣은 흰 엣지 블럭끼리 이 차례이기만 하면, 아랫면을 돌려 넷을 한꺼번에 옆 센터와 맞출 수 있어요. 이 큐브는 흰 엣지 블럭 넷이 모두 아래 층에 이 차례대로 있는데, 옆 센터와는 한 자리씩 어긋나 있어요.",
      setup: flip(REL_ALL),
      mask: "cross",
      quiz: {
        question: "이 십자를 가장 적은 수로 끝내려면 어떻게 할까요?",
        choices: ["D'를 한 번 쳐요", "블럭마다 올렸다가 다시 넣어요"],
        answer: 0,
        why: "넷의 차례가 맞으니 아랫면을 한 번 돌리면 모두 제자리예요. 블럭마다 다시 넣어도 끝나지만 수가 훨씬 많이 들어요.",
      },
    },
    {
      kind: "demo",
      body: "흰-초록 엣지 블럭은 아래-오른쪽, 흰-주황 엣지 블럭은 아래-뒤에 있어요. 옆 센터와는 어긋나지만 서로의 차례는 맞아요. 그래서 남은 블럭을 이 둘의 차례에 맞춰 넣고, 아랫면은 한 번만 돌려요.",
      setup: flip(REL_TWO),
      alg: REL_TWO,
      mask: "cross",
      chunks: [
        {
          moves: "U L2",
          says: "흰-파랑 엣지 블럭을 왼쪽 면 위로 옮겨 아래-왼쪽에 넣어요. 초록·주황·파랑 셋의 차례가 맞아요.",
        },
        {
          moves: "D'",
          says: "아랫면을 돌려 셋을 옆 센터와 맞춰요.",
        },
        {
          moves: "L'",
          says: "남은 흰-빨강 엣지 블럭을 왼쪽 면으로 내려 넣어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "흰-초록 엣지 블럭은 아래-왼쪽, 흰-주황 엣지 블럭은 아래-앞에 있어 서로의 차례가 맞아요. 위 층의 흰-파랑·흰-빨강 엣지 블럭을 이 둘의 차례에 맞춰 넣고, 아랫면을 돌려 넷을 맞춰 보세요. 가장 짧은 답은 4수예요.",
      setup: flip(REL_TRY),
      alg: REL_TRY,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "quiz",
      body: "아랫면을 돌리면 아래 층 블럭이 모두 함께 돌아, 서로의 차례는 바뀌지 않아요. 아래 층에서 흰색이 아래인데 차례가 어긋난 흰 엣지 블럭은 그 면을 두 번 돌려 위 층에 올렸다가, 맞는 자리 위에서 다시 내려요.",
      setup: flip(REL_DOWN),
      mask: "cross",
      quiz: {
        question: "아래 층 흰 엣지 블럭 둘의 차례가 서로 어긋나 있으면?",
        choices: [
          "하나를 위 층에 올렸다가 맞는 자리에 다시 넣어요",
          "아랫면만 돌려 맞춰요",
        ],
        answer: 0,
        why: "아랫면을 돌려도 아래 층 블럭끼리의 차례는 그대로예요.",
      },
    },
    {
      kind: "demo",
      body: "흰-초록 엣지 블럭이 흰-주황 엣지 블럭의 제자리인 아래-오른쪽에 흰색이 아래로 들어가 있어요. 오른쪽 면을 두 번 돌려 위 층에 올린 뒤, 위 층에서 흰색이 위인 모양대로 앞면 위에 옮겨 F2로 내려요. 흰-주황 엣지 블럭이 위-앞에 나와 있으니, 올리기 전에 오른쪽 면 위로 옮겨 두면 올리는 그 수가 흰-주황 엣지 블럭을 제자리에 함께 넣어 줘요.",
      setup: flip(REL_DOWN),
      alg: REL_DOWN,
      mask: "cross",
      chunks: [
        {
          moves: "U'",
          says: "윗면을 돌려 흰-주황 엣지 블럭을 오른쪽 면 위로 옮겨요.",
        },
        {
          moves: "R2",
          says: "오른쪽 면을 두 번 돌려요. 흰-초록 엣지 블럭이 위 층으로 올라가고, 흰-주황 엣지 블럭이 제자리에 들어가요.",
        },
        {
          moves: "U F2",
          says: "흰-초록 엣지 블럭을 앞면 위로 옮겨 F2로 내려요.",
        },
      ],
    },
    {
      kind: "try",
      body: "섞인 큐브에서 아래 십자를 만들어요. 처음 블럭은 서로의 차례에 맞춰 넣고, 아랫면을 돌려 넷을 옆 센터와 맞춰요. 아래 층에서 차례가 어긋났거나 흰색이 옆을 보는 흰 엣지 블럭은 그 면을 두 번 돌려 위 층에 올린 뒤 넣어요.",
      setup: { rule: "random-cross" },
      goal: "cross",
      mask: "cross",
    },
  ],
};

const eight: Lesson = {
  id: "333-cross-eight",
  size: 3,
  title: "8수 안에 십자",
  summary:
    "흰 엣지 블럭 넷을 먼저 찾고 넣을 차례를 계획해, 가장 짧은 답에 가깝게 십자를 만들어요.",
  steps: [
    {
      kind: "quiz",
      body: "흰 엣지 블럭 넷이 놓일 수 있는 배치를 모두 세어 보면, 어떤 배치든 8수 안에 흰 십자를 만들 수 있어요. 8수가 꼭 필요한 배치는 1,000개에 하나도 안 돼요. 수를 줄이려면 손이 먼저 나가기 전에 넷을 찾고, 어느 것부터 어디에 넣을지 계획해요.",
      setup: flip(EIGHT_TRIES[3]),
      mask: "cross",
      quiz: {
        question: "가장 짧게 만들면 어떤 십자든 몇 수 안에 끝날까요?",
        choices: ["8수", "12수", "20수"],
        answer: 0,
        why: "모든 배치를 세어 보면 가장 먼 십자도 8수예요.",
      },
    },
    {
      kind: "find",
      body: "흰 엣지 블럭 넷을 모두 찾아 눌러 보세요(뒤쪽은 거울에서).",
      setup: flip(EIGHT_DEMO),
      mask: "cross",
      find: { piece: "edge", has: ["U"] },
      count: 4,
    },
    {
      kind: "demo",
      body: "가장 짧은 답이 7수인 십자예요. 수마다 어느 흰 엣지 블럭이 움직이는지 보세요.",
      setup: flip(EIGHT_DEMO),
      alg: EIGHT_DEMO,
      mask: "cross",
    },
    {
      kind: "quiz",
      body: "처음부터 넷을 다 계획하기는 어려워요. 살펴보기 동안 두 블럭을 어떻게 넣을지 먼저 정하고, 돌리면서 나머지 둘을 봐요. 아랫면은 처음 블럭들을 넣는 동안 마음대로 돌려도 돼요.",
      setup: flip(EIGHT_TRIES[1]),
      mask: "cross",
      quiz: {
        question: "살펴보기 동안 먼저 할 일은?",
        choices: [
          "흰 엣지 블럭을 찾고 어느 것부터 넣을지 정해요",
          "바로 돌리기 시작해요",
        ],
        answer: 0,
        why: "넣을 차례를 정해 두면 블럭을 올렸다 내리는 헛수가 줄어요.",
      },
    },
    {
      kind: "try",
      body: "가장 짧은 답이 5수인 십자예요. 넷의 자리를 찾고 계획한 뒤 만들어 보세요.",
      setup: flip(EIGHT_TRIES[0]),
      alg: EIGHT_TRIES[0],
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "가장 짧은 답이 6수인 십자예요.",
      setup: flip(EIGHT_TRIES[1]),
      alg: EIGHT_TRIES[1],
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "가장 짧은 답이 7수인 십자예요.",
      setup: flip(EIGHT_TRIES[2]),
      alg: EIGHT_TRIES[2],
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "가장 짧은 답이 8수인, 가장 먼 십자예요.",
      setup: flip(EIGHT_TRIES[3]),
      alg: EIGHT_TRIES[3],
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "섞인 큐브에서 8수 안에 아래 십자를 만들어 봐요.",
      setup: { rule: "random-cross" },
      goal: "cross",
      mask: "cross",
    },
  ],
};

/** 십자 강(첫 강부터 「8수 안에 십자」까지). 해법 지도 십자 걸음이 가리킨다(solve-map.ts) */
export const CROSS_LESSONS = [cross, last, order, eight].map((l) => l.id);

export const CROSS_F2L: Course = {
  id: "333-cross-f2l",
  size: 3,
  title: "3×3 십자와 F2L",
  summary:
    "흰 십자를 처음부터 아래에 만들고, 아래 두 층을 코너 블럭과 엣지 블럭 짝 넷으로 채워요.",
  // F2L은 「F2L 짝」(기본 넣기 넷, 다섯 갈래) 뒤 갈래 강 넷(lessons-f2l.ts, docs/47 16-87)
  lessons: [cross, last, order, eight, f2lPair, ...F2L_GROUP_LESSONS],
};
