// 프리드리히(CFOP) 소개(docs/47 8-2 고급). 전체 OLL 57·PLL 21.
// 아래 두 층(십자를 아래에서 → F2L 짝)은 「3×3 십자와 F2L」 강의(lessons-cross-f2l.ts), 마지막 층의 2단계 OLL·PLL은
// 「2단계 OLL·PLL」 강의(lessons-2look.ts)에서 배운다(docs/47 16-25, docs/60 3절). 두 강(`cfop-cross`·`cfop-f2l-pair`)은
// 여기 두고 「3×3 십자와 F2L」 강의가 가져다 쓴다: 강 id는 진도·복습 기록과 Cubie 힌트(`mini/hint-pick.ts`)가 쓰니 그대로다.
// 상황 연습(훈련)은 algs-*.ts의 상황 묶음을 쓰고, 여기는 개념을 익히는 단원이다.
// 단계 글이 말하는 모양(짝이 붙었나 등)은 flow-advanced.test.ts가 엔진으로 확인한다.
import { LAST_MIDDLE_FLIPPED } from "./cross-down";
import { flip } from "./lessons-2look";
import { CFOP_1LLL_LESSONS } from "./lessons-cfop-1lll";
import { OLL_LESSONS } from "./lessons-cfop-oll";
import { PLL_LESSONS } from "./lessons-cfop-pll";
import type { Course, Lesson } from "./types";

// 시연용: @game/cube-ai의 solveCfop가 3×3 섞기 씨앗 21(루 소개와 같은 섞기)을 푼 단계별 수
const S21 = "L2 D2 U' L2 F2 D F2 U2 B2 D' L' F' R2 B U' F2 U R B L R2";
export const CFOP21 = {
  cross: "z2 L' B R L2 F' D",
  f2l: [
    "F L2 F2 L2 F'",
    "B2 R' U2 R U2 B2",
    "B' R B' R' B2",
    "U F' U2 F R U R'",
  ],
  oll: "U R U R' U R U2 R'",
  pll: "U D' R U R' U' D R2 U' R U' R' U R' U R2 U",
};

// F2L 짝 단원의 상황(모두 앞-오른쪽 칸에 넣는 풀이)
/** 붙은 짝: 엣지가 위-오른쪽, 코너 흰색이 앞 */
export const PAIR_RIGHT = "U R U' R'";
/** 붙은 짝: 엣지가 위-앞, 코너 흰색이 오른쪽 */
export const PAIR_FRONT = "U' F' U F";
/** 가짜 짝: 코너(위-앞-오른쪽)와 엣지(위-앞)가 나란하지만 색이 어긋남(F2L 13) */
export const FAKE_PAIR = "U F' U F U' F' U' F";
/** 떨어진 짝인데 칸을 올리는 동안 붙는 자리 */
export const JOIN_RIGHT = "R U R'";
export const JOIN_FRONT = "F' U' F";
/** 떨어진 짝: U' R U R'로 붙인 뒤 U2 R U' R'로 넣는다(F2L 5) */
export const SPLIT_RIGHT = "U' R U R' U2 R U' R'";
export const SPLIT_FRONT = "U F' U' F U2 F' U F";
/** 흰색이 위: R U2 R' U'로 흰색을 옆으로 돌리면 R U R' 자리가 된다(F2L 17) */
export const WHITE_UP = "R U2 R' U' R U R'";
/** 코너가 칸에 박힘: R U R' U'로 꺼내면 R U R' 자리(F2L 30) */
export const CORNER_STUCK = "R U R' U' R U R'";
/** 엣지가 칸에 뒤집혀 박힘: F' U' F로 꺼내면 붙은 짝, 그다음 U R U' R' */
export const EDGE_STUCK = "F' U' F U R U' R'";

// 아래 십자: 엣지 하나씩(흰-초록을 앞 아래로)
/** 위 층에서 흰색이 위: U'로 초록 면 위에 옮긴 뒤 F2 */
export const CROSS_TOP_UP = "U' F2";
export const CROSS_TOP_UP_TRY = "U2 R2";
/** 가운데 줄: 앞면을 한 번 돌려 내린다 */
export const CROSS_MIDDLE = "F";
/** 위층에서 흰색이 옆(앞): U'로 비켜 R'로 내리고 F로 넣은 뒤 R로 되돌린다 */
export const CROSS_TOP_SIDE = "U' R' F R";
/** 흩어진 흰 엣지 넷: 십자 최적 풀이기의 가장 짧은 5수(cross-down.test.ts). 예전 시연 수는 5수인데 가장 짧은 답은 2수였다 */
export const CROSS_SPREAD = "U' L2 D' R' L2";
/** 해 보기: 가장 짧은 4수(예전 4수 해 보기는 가장 짧은 답이 3수였다) */
export const CROSS_TRY = "U F' R' L2";

const overview: Lesson = {
  id: "cfop-overview",
  size: 3,
  title: "CFOP 한눈에",
  summary: "Cross·F2L·OLL·PLL 네 단계. 대회 선수 대부분이 쓰는 방법이에요.",
  steps: [
    {
      kind: "quiz",
      body: "2단계 OLL·PLL 해법에서는 흰 십자를 아래에 만들고 아래 두 층을 짝 넷으로 채운 뒤, 마지막 층을 네 걸음의 공식으로 끝냈어요. 대회 선수 대부분이 쓰는 CFOP도 아래 두 층은 같고, 마지막 층을 공식 두 번으로 끝내요. CFOP는 네 단계 이름의 첫 글자예요. Cross(십자), F2L(First Two Layers, 아래 두 층을 한꺼번에), OLL(Orientation of the Last Layer, 마지막 층 조각의 방향을 맞춰 노란 스티커가 모두 위를 보게), PLL(Permutation of the Last Layer, 마지막 층 조각의 자리 맞추기). 제시카 프리드리히가 1997년 인터넷에 정리해 올리면서 널리 퍼져, 그 이름을 따 프리드리히 해법이라고도 해요.",
      setup: { alg: "z2" },
      mask: "f2l",
      quiz: {
        question:
          "그림에 보이는 아래 두 층을 한꺼번에 맞추는 단계는 무엇일까요?",
        choices: ["Cross", "F2L", "OLL", "PLL"],
        answer: 1,
        why: "F2L은 First Two Layers, 아래 두 층이에요.",
      },
    },
    {
      kind: "demo",
      body: "섞인 큐브를 CFOP로 끝까지 맞춰 볼게요. 흰 면을 아래로 들고 십자 → 코너 블럭 하나와 엣지 블럭 하나를 짝으로 묶어 아래 두 층의 네 자리에 하나씩 넣기(F2L) → 윗면 노랗게(OLL) → 위 층 자리(PLL) 차례예요. 시연의 마지막 층은 OLL·PLL을 공식 한 번씩으로 끝내는 전체 공식으로 쳤어요(「전체 OLL·PLL로 넓히기」 강에서 배우는 공식이에요).",
      setup: { alg: S21 },
      alg: [CFOP21.cross, ...CFOP21.f2l, CFOP21.oll, CFOP21.pll].join(" "),
    },
    {
      kind: "quiz",
      body: "아래 두 층은 2단계 OLL·PLL 해법과 같아요. 처음 맞추기 해법과 달리 십자를 처음부터 아래에 만들고, 첫 층 코너와 둘째 층 엣지를 짝으로 묶어 한 번에 넣어요. 달라지는 것은 마지막 층이에요.",
      setup: { alg: "z2" },
      mask: "cross",
      quiz: {
        question: "CFOP에서 흰 십자는 어디에 만들까요?",
        choices: ["위에 만든 뒤 큐브를 뒤집어요", "처음부터 아래에 만들어요"],
        answer: 1,
        why: "아래에 바로 만들면 수가 적고 다음 조각이 잘 보여요.",
      },
    },
    {
      kind: "quiz",
      body: "마지막 층 공식은 한 번에 다 외우지 않아도 돼요. 2단계 OLL·PLL 해법에서 익힌 **2단계 OLL**(10개)·**2단계 PLL**(6개)로 시작하고, 손에 익으면 PLL 21부터 묶음별로 전체 OLL 57·PLL 21로 넓혀요(「전체 OLL·PLL로 넓히기」 강부터).",
      setup: { alg: "z2" },
      mask: "f2l-oll",
      quiz: {
        question: "처음 CFOP로 맞출 때 마지막 층은 어떻게 할까요?",
        choices: [
          "OLL 57개와 PLL 21개를 한꺼번에 외워요",
          "이미 익힌 2단계 OLL·PLL로 해요",
        ],
        answer: 1,
        why: "공식 16개로 시작해 조금씩 넓히면 돼요.",
      },
    },
  ],
};

/** 「3×3 십자와 F2L」 강의의 첫 강(id는 예전 CFOP 강 그대로) */
export const cross: Lesson = {
  id: "cfop-cross",
  size: 3,
  title: "십자를 아래에서",
  summary:
    "흰 십자를 아래에 바로 만들어요. 흰 엣지를 하나씩 넣는 요령 넷, 그다음 살펴보기 15초 안에 계획해요.",
  steps: [
    {
      kind: "look",
      body: "흰 십자를 처음부터 아래에 만들어 봐요. 처음 맞추기 해법처럼 위에 만든 뒤 뒤집는 것보다 수가 적고, 다음에 채울 아래 두 층의 조각이 바로 보여요. 어떤 십자도 8수 안에 만들 수 있어요. 큐브 전체를 돌려 흰 면을 아래로 보내 보세요.",
      mask: "cross",
      look: { color: "U", on: "D" },
    },
    {
      kind: "quiz",
      body: "아래에서 맞출 때는 흰 엣지를 흰색이 아래를 보게 넣어요. 넣기 전에 그 엣지 블럭을 제자리 바로 위, 곧 짝 색과 같은 색 센터가 있는 면 위로 옮기는데, 이 일은 아직 비어 있는 윗면을 돌려(U) 하니 이미 넣은 엣지가 흐트러지지 않아요. 흰-초록 엣지 블럭이 위 층에서 흰색이 위를 보고 있어요.",
      setup: flip(CROSS_TOP_UP),
      mask: "cross",
      quiz: {
        question: "흰-초록 엣지 블럭을 앞 아래에 어떻게 넣을까요?",
        choices: [
          "바로 F2",
          "U'로 초록 면 위에 옮긴 뒤 F2",
          "U'로 초록 면 위에 옮긴 뒤 F",
        ],
        answer: 1,
        why: "윗면을 돌려 그 엣지 블럭을 제자리 면, 곧 초록 센터가 있는 앞면 위로 옮긴 뒤, 앞면을 두 번 돌리면 흰색이 아래를 보며 제자리에 들어가요.",
      },
    },
    {
      kind: "try",
      body: "흰색이 위를 보는 흰 엣지: 윗면을 돌려(U·U'·U2) 그 엣지 블럭을 제자리 면 위에 옮긴 뒤 그 면을 두 번 돌려 내려요.",
      setup: flip(CROSS_TOP_UP_TRY),
      alg: CROSS_TOP_UP_TRY,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "가운데 층에 있는 흰 엣지: 짝 색(초록) 쪽이 제자리 면에 붙어 있으면, 그 면을 한 번 돌려 흰색이 아래로 가게 내려요. 엣지 블럭이 그 면의 오른쪽에 있으면 F, 왼쪽에 있으면 F'처럼, 흰 스티커가 아래로 내려가는 쪽으로 돌려요.",
      setup: flip(CROSS_MIDDLE),
      alg: CROSS_MIDDLE,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "가운데 층에서 흰색이 제자리 면, 곧 초록 센터 블럭이 있는 앞면을 보는 흰 엣지: 앞면으로 내리면 흰색이 앞을 봐요. 그래서 짝 색이 붙은 오른쪽 면으로 내리는데, 그 밑 아래-오른쪽에는 넣어 둔 흰 엣지 블럭이 있어요. D로 아랫면을 돌려 흰-초록 엣지 블럭이 들어갈 빈 자리를 오른쪽 면 아래에 두고, R'로 내린 뒤, D'로 되돌려요.",
      setup: flip(LAST_MIDDLE_FLIPPED),
      alg: LAST_MIDDLE_FLIPPED,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "try",
      body: "위 층에서 흰색이 옆(앞)을 보는 흰 엣지: U'로 오른쪽 위에 비켜 놓고, R'로 가운데 층에 내린 뒤 F로 넣어요. 마지막 R은 R'로 잠깐 올라간 오른쪽 십자 엣지 블럭을 되돌려요.",
      setup: flip(CROSS_TOP_SIDE),
      alg: CROSS_TOP_SIDE,
      goal: "cross",
      mask: "cross",
    },
    {
      kind: "find",
      body: "살펴보기(대회에서는 15초) 동안 흰 엣지 넷의 자리를 찾고 순서를 계획해요. 처음엔 둘씩 계획해요. 흰 엣지 넷을 모두 찾아 눌러 보세요(뒤쪽은 거울에서).",
      setup: flip(CROSS_SPREAD),
      mask: "cross",
      find: { piece: "edge", has: ["U"] },
      count: 4,
    },
    {
      kind: "demo",
      body: "흰 엣지가 흩어져 있어요. 뒤집지 않고 아래에서 바로, 가장 짧은 5수로 맞춰요.",
      setup: flip(CROSS_SPREAD),
      alg: CROSS_SPREAD,
      mask: "cross",
    },
    {
      kind: "try",
      body: "흰 면을 아래로 둔 채 십자를 만들어요. 가장 짧은 답은 4수예요.",
      setup: flip(CROSS_TRY),
      alg: CROSS_TRY,
      goal: "cross",
      mask: "cross",
    },
  ],
};

const PAIR_CHOICES = [
  "붙었어요(진짜 짝)",
  "나란하지만 자리에 들어갈 모양이 아니에요(가짜 짝)",
  "떨어져 있어요",
];

/** 「3×3 십자와 F2L」 강의의 마지막 강(id는 예전 CFOP 강 그대로) */
export const f2lPair: Lesson = {
  id: "cfop-f2l-pair",
  size: 3,
  title: "F2L 짝",
  summary:
    "흰 코너 블럭과 그 옆 엣지 블럭을 위에서 짝으로 붙인 뒤 한 번에 자리에 넣어요. 쉬운 것부터 자리에 박힌 조각 빼내기까지.",
  drill: "f2l",
  steps: [
    {
      kind: "find",
      body: "아래 십자를 맞췄어요. 이제 아래 두 층의 남은 조각을 한꺼번에 채워요. 이 단계를 F2L(First Two Layers, 아래 두 층)이라고 불러요. 십자를 아래에 두면 네 귀퉁이에 빈 「자리」가 남아요. 자리 하나에는 흰 코너 블럭 하나와 가운데 층 엣지 블럭 하나가 들어가요. 둘을 위 층에서 붙여 「짝」을 만든 뒤 함께 넣어요. 앞-오른쪽 자리(초록-주황)에 들어갈 코너 블럭과 엣지 블럭을 둘 다 눌러 보세요.",
      setup: flip(JOIN_RIGHT),
      mask: "f2l",
      find: { has: ["F", "L"] },
      count: 2,
    },
    {
      kind: "quiz",
      body: "「붙은 짝」은 코너 블럭과 엣지 블럭이 자리에 들어갈 때와 같은 모양으로 나란히 붙은 것이에요. 알아볼 때는 둘이 맞닿은 곳의 스티커를 봐요. 자리에 들어갈 모양이면 맞닿은 스티커가 같은 색끼리 이어져 있어요. 앞-오른쪽 위 코너 블럭과 위-오른쪽 엣지 블럭을 보세요.",
      setup: flip(PAIR_RIGHT),
      mask: "f2l",
      quiz: {
        question: "이 두 블럭은 짝으로 붙었나요?",
        choices: PAIR_CHOICES,
        answer: 0,
        why: "자리에 들어갈 때와 같은 모양으로 붙어 있어요. 윗면에서도 오른쪽 면에서도 맞닿은 스티커가 같은 색으로 이어진 것이 그 표시예요. 그대로 넣을 수 있어요.",
      },
    },
    {
      kind: "quiz",
      body: "나란히 있어도 자리에 들어갈 모양이 아니면 「가짜 짝」이에요. 맞닿은 스티커의 색이 이어지지 않는 것이 그 표시예요. 그대로 넣으면 자리에 틀리게 들어가요. 앞-오른쪽 위 코너 블럭과 위-앞 엣지 블럭을 보세요.",
      setup: flip(FAKE_PAIR),
      mask: "f2l",
      quiz: {
        question: "이 두 블럭은 짝으로 붙었나요?",
        choices: PAIR_CHOICES,
        answer: 1,
        why: "엣지 블럭이 뒤집힌 채 붙어 있어 자리에 들어갈 모양이 아니에요. 윗면에서 맞닿은 스티커의 색이 이어지지 않는 것이 그 표시예요. 떼었다가 다시 붙여야 해요.",
      },
    },
    {
      kind: "turn",
      body: "붙은 짝 넣기: 엣지 블럭이 위-오른쪽에 있으면 오른쪽에서 넣어요. U로 짝을 비켜 놓고, R로 자리를 올리고, U'로 짝을 자리 위에 되돌린 뒤 R'로 함께 내려요. U R U' R'를 쳐 보세요.",
      setup: flip(PAIR_RIGHT),
      alg: PAIR_RIGHT,
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "붙은 짝의 엣지 블럭이 위-앞에 있으면 앞에서 넣어요. 오른쪽에서 넣기의 왼쪽과 오른쪽을 뒤바꾼 꼴이라, R 자리에 F를 쓰고 돌리는 방향은 모두 반대예요.",
      setup: flip(PAIR_FRONT),
      mask: "f2l",
      quiz: {
        question: "이 붙은 짝은 어느 쪽에서 넣을까요?",
        choices: ["오른쪽에서 U R U' R'", "앞에서 U' F' U F"],
        answer: 1,
        why: "엣지 블럭이 위-앞에 있으니 앞면을 올렸다 내려요.",
      },
    },
    {
      kind: "turn",
      body: "앞에서 넣기 U' F' U F를 쳐 보세요.",
      setup: flip(PAIR_FRONT),
      alg: PAIR_FRONT,
      mask: "f2l",
    },
    {
      kind: "turn",
      body: "떨어져 있지만 바로 들어가는 경우도 있어요. 코너 블럭이 앞-오른쪽 위에서 흰색이 오른쪽을 보고 엣지 블럭이 위-뒤에 있으면 R U R'. R로 자리를 올리는 동안 짝이 붙어요.",
      setup: flip(JOIN_RIGHT),
      alg: JOIN_RIGHT,
      mask: "f2l",
    },
    {
      kind: "turn",
      body: "왼쪽·오른쪽을 뒤바꾼 같은 경우: 코너 블럭이 앞-오른쪽 위에서 흰색이 앞을 보고 엣지 블럭이 위-왼쪽에 있으면 F' U' F.",
      setup: flip(JOIN_FRONT),
      alg: JOIN_FRONT,
      mask: "f2l",
    },
    {
      kind: "demo",
      body: "떨어진 짝은 먼저 붙여요. U' R U R'로 코너 블럭을 자리에 잠깐 넣었다 빼면 뒤-오른쪽에 붙은 짝이 생겨요. U2로 짝을 옮긴 뒤 R U' R'로 넣어요.",
      setup: flip(SPLIT_RIGHT),
      alg: SPLIT_RIGHT,
      mask: "f2l",
    },
    {
      kind: "try",
      body: "이번엔 앞에서: U F' U' F로 붙이고 U2 F' U F로 넣어요.",
      setup: flip(SPLIT_FRONT),
      alg: SPLIT_FRONT,
      goal: "f2l-pair:FR",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "흰 코너 블럭이 앞-오른쪽 위에서 흰색이 위를 볼 때: R U2 R' U'로 그 코너 블럭을 돌려 흰색을 오른쪽으로 보내면, 앞에서 본 R U R' 경우가 돼요.",
      setup: flip(WHITE_UP),
      alg: WHITE_UP,
      goal: "f2l-pair:FR",
      mask: "f2l",
    },
    {
      kind: "demo",
      body: "앞-오른쪽 자리에 코너 블럭이 돌아간 채 박혀 있으면 먼저 꺼내요. R U R' U'로 그 블럭을 위로 빼면 R U R' 경우가 돼요.",
      setup: flip(CORNER_STUCK),
      alg: CORNER_STUCK,
      mask: "f2l",
    },
    {
      kind: "try",
      body: "엣지 블럭이 자리에 뒤집혀 박혀 있어요. F' U' F로 그 블럭을 꺼내면 위-오른쪽에 붙은 짝이 생겨요. 그다음 U R U' R'로 넣어요.",
      setup: flip(EDGE_STUCK),
      alg: EDGE_STUCK,
      goal: "f2l-pair:FR",
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "F2L에서 쓰는 손놀림은 셋이에요. 자리를 올렸다 내려 박힌 조각 「빼내기」, 윗면을 돌려 「붙이기」, 붙은 짝 「넣기」.",
      setup: flip(CORNER_STUCK),
      mask: "f2l",
      quiz: {
        question: "짝 조각이 자리에 잘못 박혀 있으면 먼저 무엇을 할까요?",
        choices: [
          "R U R'처럼 자리를 올렸다 내려 위로 꺼내요",
          "그대로 두고 다른 자리부터 넣어요",
        ],
        answer: 0,
        why: "위로 꺼내면 앞에서 익힌 쉬운 경우가 돼요. 박힌 채로 두면 이 자리는 끝내 맞지 않아요.",
      },
    },
    {
      kind: "try",
      body: "십자와 자리 셋이 맞은 큐브에서 마지막 짝을 넣어요. 빼내기 → 붙이기 → 넣기 차례로 생각해요.",
      setup: { rule: "f2l-one-slot" },
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "41가지 상황이 있지만 외우기보다 「짝을 만든다 → 넣는다」로 이해하는 것이 먼저예요. 강 끝 「이 공식 훈련하기」에서 41가지를 하나씩 연습할 수 있어요.",
      setup: { alg: "z2" },
      mask: "f2l",
      quiz: {
        question: "F2L을 처음 익힐 때 알맞은 것은?",
        choices: [
          "41가지 공식을 먼저 다 외워요",
          "짝을 만들고 넣는 흐름을 먼저 이해해요",
        ],
        answer: 1,
        why: "흐름을 알면 처음 보는 상황도 풀 수 있어요. 공식은 훈련에서 조금씩 늘려요.",
      },
    },
  ],
};

// 전체 OLL·PLL의 첫 강(docs/57 3절 「첫 강」). id는 그대로 두어 진도(`cube.learn.v1`)가 남는다. 뒤에 PLL 묶음 강 다섯과
// 「PLL 21 한 번에 알아보기」가 이어진다(lessons-cfop-pll.ts, PLL 먼저, docs/57 2-1)
const fullSets: Lesson = {
  id: "cfop-full",
  size: 3,
  title: "전체 OLL·PLL로 넓히기",
  summary:
    "마지막 층을 공식 두 번으로 끝내는 전체 OLL 57·PLL 21을 훑고, PLL부터 묶음별로 익혀요.",
  drill: "pll",
  steps: [
    {
      kind: "quiz",
      body: "아래 십자와 F2L(First Two Layers, 아래 두 층) 짝을 익혔으니, 마지막 층을 2단계 OLL·PLL로 하면 CFOP로 끝까지 맞출 수 있어요. 2단계는 마지막 층에 공식을 많으면 네 번 쳐요(노란 십자·노란 면·코너 자리·엣지 자리). 전체 OLL 57가지와 PLL 21가지를 외우면 OLL 한 번, PLL 한 번, 공식 두 번으로 끝나요. OLL은 윗면을 한 번에 노랗게, PLL은 위 층 자리를 한 번에 맞추는 공식이에요.",
      setup: { rule: "f2l-solved" },
      mask: "f2l-oll",
      quiz: {
        question: "전체 OLL·PLL을 다 외우면 마지막 층에 공식을 몇 번 칠까요?",
        choices: ["많으면 네 번", "두 번"],
        answer: 1,
        why: "윗면을 노랗게 하는 OLL 한 번, 위 층 자리를 맞추는 PLL 한 번이에요.",
      },
    },
    {
      kind: "quiz",
      body: "PLL부터 익혀요. 21가지 가운데 Ua퍼뮤·Ub퍼뮤·H퍼뮤·Z퍼뮤·T퍼뮤·Y퍼뮤 여섯은 2단계에서 배운 공식 그대로이고, OLL 57가지보다 훨씬 적어요. 표는 PLL 21가지를 다섯 묶음으로 모은 것이에요. 화살표는 조각이 갈 자리이고, 코너 블럭은 검은 줄, 엣지 블럭은 흰 줄이에요. 다만 2단계에서는 코너 블럭만 보고 T퍼뮤·Y퍼뮤를 쳤지만, 전체 PLL에서는 엣지 블럭도 T퍼뮤·Y퍼뮤가 바꾸는 자리에 있을 때만 그 공식 한 번으로 끝나요. 어느 공식이든 친 뒤 위 층 블럭이 옆 센터와 어긋나 있으면 윗면을 돌려 맞춰요. 공식 덩어리 글의 「짝」은 F2L에서 넣은 코너 블럭·엣지 블럭 짝 넷(앞-오른쪽·앞-왼쪽·뒤-오른쪽·뒤-왼쪽)이에요. 「앞-오른쪽 짝만 흐트러져요」는 네 짝 가운데 그 짝만이라는 뜻이고, 그사이 아래 층 십자 엣지 블럭이 잠깐 비켜날 때도 있어요. 이어지는 PLL 강에서 묶음 하나씩 모든 경우를 익혀요.",
      setup: { rule: "oll-solved" },
      mask: "pll",
      sheet: "ll-pll-all",
      quiz: {
        question: "PLL 21가지 가운데 2단계에서 이미 배운 공식은 몇 가지인가요?",
        choices: ["여섯", "열", "없음"],
        answer: 0,
        why: "엣지 자리 걸음의 Ua퍼뮤·Ub퍼뮤·H퍼뮤·Z퍼뮤와 코너 자리 걸음의 T퍼뮤·Y퍼뮤예요.",
      },
    },
    {
      kind: "quiz",
      body: "OLL 57가지는 PLL을 다 익힌 뒤 모양 묶음별로 익혀요. OLL 57가지에는 1부터 57까지 번호가 붙어 있어요. 엣지 블럭이 다 위를 보는 일곱은 2단계 노란 면 공식 그대로이고, OLL 45·44·2는 2단계 노란 십자의 가로줄·ㄱ자·점 공식 그대로예요. 다만 2단계 가로줄 공식은 코너 블럭이 어떻든 썼지만, OLL 45로 쓰려면 코너 블럭까지 보고 그 모양인지 알아봐야 해요. 표는 OLL 57가지를 모양 묶음별로 모은 것이에요.",
      setup: { rule: "f2l-solved" },
      mask: "f2l-oll",
      sheet: "ll-oll-all",
      quiz: {
        question:
          "OLL 57가지 가운데 2단계 공식을 그대로 쓰는 것은 몇 가지인가요?",
        choices: ["일곱", "열", "없음"],
        answer: 1,
        why: "노란 면 공식 일곱과 노란 십자 공식 셋(가로줄·ㄱ자·점)이에요.",
      },
    },
    {
      kind: "try",
      body: "윗면이 노란 큐브에서 마지막 층을 맞춰요. 2단계 코너 자리·엣지 자리 공식으로 풀어도 돼요. 이어지는 PLL 강을 마치면 어떤 모양이든 공식 한 번으로 끝낼 수 있어요.",
      setup: { rule: "oll-solved" },
      goal: "ll",
      mask: "pll",
    },
  ],
};

export const CFOP_INTRO: Course = {
  id: "cfop",
  size: 3,
  title: "CFOP",
  summary:
    "아래 두 층은 2단계 OLL·PLL과 같고, 마지막 층을 2단계 OLL·PLL에서 전체 OLL·PLL로 넓혀요.",
  // 1LLL 강(CFOP(1LLL) 카드의 1LLL 단계, docs/47 16-73)은 OLL 강 뒤
  lessons: [
    overview,
    fullSets,
    ...PLL_LESSONS,
    ...OLL_LESSONS,
    ...CFOP_1LLL_LESSONS,
  ],
};
