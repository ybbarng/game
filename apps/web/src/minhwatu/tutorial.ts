import {
  type Action,
  type GameEvent,
  type MinhwatuRules,
  type MinhwatuScenarioOptions,
  type MinhwatuView,
  STANDARD_RULES,
} from "@game/minhwatu-engine";

import { type HwatuPicture, once } from "@/hwatu/learn/card-lessons";
import type { Lesson, MissionContext, MissionStatus } from "@/tutorial/types";

import { allCountLessons, COUNT_LESSON_IDS } from "./learn/count-lessons";
import { lastLessonOnce } from "./learn/last-lessons";
import { LAST_LESSON_ID } from "./learn/last-quiz";
import { orderLessonOnce } from "./learn/order-lessons";
import { ORDER_LESSON_ID } from "./learn/order-quiz";
import { PLAYERS_LESSON_ID, playersLessonOnce } from "./learn/players-lessons";
import { POINTS_LESSON_ID, pointsLessonOnce } from "./learn/points-lessons";
import { reviewLessonOnce } from "./learn/review-lessons";
import { REVIEW_LESSON_ID } from "./learn/review-quiz";
import { SETTLE_LESSON_IDS, settleLessons } from "./learn/settle-lessons";
import { eatLessonOnce, floorLessonOnce } from "./learn/strategy-lessons";
import { EAT_LESSON_ID, FLOOR_LESSON_ID } from "./learn/strategy-quiz";
import { TURN_LESSON_ID, turnCasesLessonOnce } from "./learn/turn-lessons";
import { yakBlockSteps } from "./learn/yak-lessons";
import { YAKNAME_LESSON_ID, yakNameLessonOnce } from "./learn/yakname-lessons";

/** 판 장면: 자리별 손패·바닥·더미·먹은 패(0번이 나) */
export type MinhwatuBoardScene = Omit<MinhwatuScenarioOptions, "rules">;
/** 설명·퀴즈 그림: 판 장면, 또는 카드 그림(판 점수 단원의 판 끝 먹은 패). 미션은 늘 판 장면이다 */
export type MinhwatuScene = MinhwatuBoardScene | HwatuPicture;
export const isPicture = (scene: MinhwatuScene): scene is HwatuPicture =>
  "rows" in scene;
export type MinhwatuLesson = Lesson<
  MinhwatuView,
  GameEvent,
  MinhwatuScene,
  Action
>;
type Context = MissionContext<MinhwatuView, GameEvent>;

/** 튜토리얼은 3명 한 판, 기본 약으로 한다 */
export const MINHWATU_TUTORIAL_RULES: MinhwatuRules = {
  ...STANDARD_RULES,
  rounds: 1,
};

/** 미션 장면의 판 규칙: 인원은 장면의 손패 줄 수(「인원에 따라」 미션만 둘이서·넷이서), 나머지는 배우기 판 규칙 */
export const tutorialRulesOf = (scene: MinhwatuBoardScene): MinhwatuRules => {
  const players = scene.hands.length;
  if (players !== 2 && players !== 3 && players !== 4)
    throw new Error(`미션 장면 손패 줄이 ${players}개`);
  return { ...MINHWATU_TUTORIAL_RULES, players };
};

/** 내가 처음 낸 패의 사건 */
function myFirstPlay({ view, events }: Context) {
  const played = events.find(
    (e) => e.type === "played" && e.seat === view.seat,
  );
  return played?.type === "played" ? played : null;
}

/** 내 첫 패로 이 카드를 먹었으면 성공 */
function tookWithFirst(card: string) {
  return (ctx: Context): MissionStatus => {
    const played = myFirstPlay(ctx);
    if (!played) return null;
    return played.took.includes(card) ? "success" : "fail";
  };
}

/** 내 첫 차례에 이 약을 이뤘으면 성공 */
function madeYak(yak: string) {
  return (ctx: Context): MissionStatus => {
    if (!myFirstPlay(ctx)) return null;
    const done = ctx.events.some(
      (e) => e.type === "yak" && e.seat === ctx.view.seat && e.yak === yak,
    );
    return done ? "success" : "fail";
  };
}

/** 판을 끝까지 마치면 성공 */
function finishedRound({ events }: Context): MissionStatus {
  return events.some((e) => e.type === "roundEnded") ? "success" : null;
}

const play = (card: string, target?: string): Action => ({
  type: "play",
  card,
  ...(target ? { target } : {}),
});

/** 남 둘은 한두 장씩만 쥐고, 더미는 바닥과 짝이 맞지 않는 카드로 둔다(미션 결과가 내 수로만 정해지게) */
const OTHERS = [
  ["12a", "04p"],
  ["07p", "09q"],
] as const;
const DECK = ["06p", "06q", "11q", "02q", "07q", "09p"];

/** 첫 미션: 3월 광으로 바닥 3월 피를 먹는다 */
const MATCH_SCENE: MinhwatuBoardScene = {
  hands: [["03g", "05p", "10r"], ...OTHERS],
  floor: ["03p", "01q", "08p"],
  deck: DECK,
};

/** 같은 달 둘: 8월 열끗(기러기)을 고른다 */
const CHOOSE_SCENE: MinhwatuBoardScene = {
  hands: [["08g", "05p", "10r"], ...OTHERS],
  floor: ["08a", "08q", "01q"],
  deck: DECK,
};

/** 뒤집기 설명용: 바닥에 6월 둘, 더미 맨 위가 6월 열끗 */
const FLIP_SCENE: MinhwatuBoardScene = {
  hands: [["01p"], ...OTHERS],
  floor: ["06r", "06p"],
  deck: ["06a"],
};

/** 점수: 1월 광을 먹을까, 11월 피를 먹을까 */
const POINTS_SCENE: MinhwatuBoardScene = {
  hands: [["01p", "11p", "05p"], ...OTHERS],
  floor: ["01g", "11d", "08q"],
  deck: DECK,
};

/** 약: 10월 둘을 먹어 두었다. 마지막 10월로 풍약을 마무리 */
const YAK_SCENE: MinhwatuBoardScene = {
  hands: [["10q", "08p", "05p"], ...OTHERS],
  floor: ["10p", "08g", "01q"],
  deck: DECK,
  captured: [["10a", "10r"], [], []],
};

/** 약 막기: 1번 자리가 홍단 둘을 모았다. 3월 띠를 먼저 먹어 막는다 */
const BLOCK_SCENE: MinhwatuBoardScene = {
  hands: [["03p", "08p", "05p"], ...OTHERS],
  floor: ["03r", "08g", "01q"],
  deck: DECK,
  captured: [[], ["01r", "02r"], []],
};

/** 판 점수 문제 묶음 앞의 규칙 단원 */
const BEFORE_SETTLE: readonly MinhwatuLesson[] = [
  {
    id: "intro",
    title: "민화투는 어떤 게임?",
    summary: "같은 달 짝 맞추기",
    steps: [
      {
        kind: "explain",
        title: "화투 48장",
        body: [
          "화투는 **열두 달 × 4장**, 모두 48장이에요. 카드 왼쪽 위 숫자가 달이에요.",
          "민화투는 화투로 하는 놀이예요. 보통 **세 사람**이 하고, 판이 끝날 때까지 가져온 카드의 점수로 겨뤄요. 모두 가진 카드를 다 내면 판이 끝나요. 중간에 멈출지 더 할지 고르는 일은 없어요.",
          "카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류로 나뉘어요. 광은 光 글자가 적힌 카드, 열끗은 동물이나 물건이 그려진 카드, 띠는 긴 띠가 그려진 카드, 피는 그 밖의 흔한 카드예요. 종류마다 점수가 다르고, 다음 단원에서 배워요.",
          "세 사람이면 한 사람이 손에 드는 카드(**손패**)는 **7장**이고, 가운데에 **6장**을 펼쳐 깔아요(**바닥**). 나머지는 엎어 쌓아 둬요(**더미**).",
        ],
        scene: MATCH_SCENE,
      },
      {
        kind: "explain",
        title: "짝 맞추기",
        body: [
          "내 차례에 손패 한 장을 내요. 바닥에 **같은 달** 카드가 있으면 둘 다 가져와요. 이것을 **먹는다**고 해요.",
          "같은 달이 없으면 낸 카드는 바닥에 그냥 놓여요. 다음 사람이 먹을 수도 있어요.",
        ],
        scene: MATCH_SCENE,
      },
      {
        kind: "quiz",
        question: "손패 3월 광으로 먹을 수 있는 바닥 카드는?",
        scene: MATCH_SCENE,
        options: ["3월 피", "1월 피", "8월 피"],
        answer: 0,
        explain: "같은 **달**(3월)끼리 짝이 맞아요. 종류(광·피)는 달라도 돼요.",
      },
      {
        kind: "mission",
        title: "첫 짝 맞추기",
        objective: "**3월 광**을 내서 바닥의 **3월 피**를 먹으세요.",
        hint: "손패에서 왼쪽 위 숫자가 3인 카드를 누르세요. 휴대폰에서는 두 번 눌러요.",
        scenario: MATCH_SCENE,
        check: tookWithFirst("03p"),
        success: "짝을 맞춰 두 장을 가져왔어요!",
        fail: "3월 카드로 3월 피를 먹어야 해요. 다시 해 볼까요?",
        solution: [play("03g")],
        mistake: [play("05p")],
      },
    ],
  },
  {
    id: "points",
    title: "카드 점수",
    summary: "광 20 · 열끗 10 · 띠 5 · 피 0",
    steps: [
      {
        kind: "explain",
        title: "먹은 카드의 점수",
        body: [
          "**광 20점**, **열끗 10점**, **띠 5점**, **피 0점**이에요. 피는 몇 장이든 0점이에요.",
          "오른쪽 위에 「쌍」 도장이 찍힌 **쌍피**도 피라서 0점이에요. 9월 국화의 술잔 열끗(**국진**)도 다른 열끗처럼 10점이에요.",
          "48장을 다 더하면 240점이에요. 세 사람이면 한 사람 몫(**본**)이 80점이라, 판이 끝나면 내 점수에서 80을 빼요.",
          "그래서 판 점수를 모두 더하면 늘 0이에요. 남보다 많이 먹으면 플러스, 적게 먹으면 마이너스예요.",
        ],
        scene: POINTS_SCENE,
      },
      {
        kind: "quiz",
        question: "광 1장과 띠 2장을 먹었어요. 카드 점수는?",
        options: ["30점", "25점", "40점"],
        answer: 0,
        explain: "광 20 + 띠 5 + 띠 5 = **30점**이에요.",
      },
      {
        kind: "mission",
        title: "큰 점수 먹기",
        objective: "바닥의 **1월 광**(20점)을 먹으세요.",
        hint: "1월 피를 내면 같은 1월인 광을 먹어요. 11월 피를 먹으면 0점이에요.",
        scenario: POINTS_SCENE,
        check: tookWithFirst("01g"),
        success: "광 20점을 가져왔어요!",
        fail: "피는 0점이에요. 1월 광을 노려 보세요.",
        solution: [play("01p")],
        mistake: [play("11p")],
      },
    ],
  },
  {
    id: "flip",
    title: "뒤집기와 고르기",
    summary: "더미 뒤집기, 같은 달이 둘일 때",
    steps: [
      {
        kind: "explain",
        title: "더미 뒤집기",
        body: [
          "손패를 낸 다음에는 더미에서 **한 장을 뒤집어요**. 뒤집은 카드도 바닥에 같은 달이 있으면 먹어요.",
          "그래서 한 차례에 두 번 먹을 수도, 하나도 못 먹을 수도 있어요. 뒤집기는 저절로 돼요.",
        ],
        scene: FLIP_SCENE,
      },
      {
        kind: "explain",
        title: "같은 달이 둘이면 골라요",
        body: [
          "바닥에 같은 달이 **두 장** 있으면 그중 하나를 골라 먹어요. 점수가 큰 쪽을 고르세요.",
          "같은 달이 **세 장**이면 네 장을 한꺼번에 다 가져와요.",
          "낸 카드가 짝이 없어 바닥에 놓였는데 뒤집은 카드가 같은 달이면, 뒤집은 카드로 그 카드를 먹어요.",
        ],
        scene: CHOOSE_SCENE,
      },
      {
        kind: "mission",
        title: "골라 먹기",
        objective:
          "8월 광을 내고 바닥 8월 두 장 중 **기러기(열끗)**를 고르세요.",
        hint: "8월 광을 누른 뒤 테두리가 생긴 바닥 카드 중 새 그림인 8월 기러기를 누르세요.",
        scenario: CHOOSE_SCENE,
        check: tookWithFirst("08a"),
        success: "열끗(10점)을 골랐어요. 피는 0점이에요.",
        fail: "피는 0점이에요. 열끗인 기러기를 골라 보세요.",
        solution: [play("08g", "08a")],
        mistake: [play("08g", "08q")],
      },
    ],
  },
  {
    id: "yak",
    title: "약",
    summary: "초약·풍약·비약, 홍단·청단·초단",
    steps: [
      {
        kind: "explain",
        title: "같은 달 4장 약(20점)",
        body: [
          "정해진 카드 묶음을 다 모으는 것을 **약**이라고 해요. **초약**: 5월 난초 4장, **풍약**: 10월 단풍 4장, **비약**: 12월 비 4장.",
          "약을 이루면 **나머지 사람 모두에게서** 약 점수를 받아요. 세 사람이면 20점씩 두 사람에게서 40점이에요. 약 점수는 판 점수에 더해요.",
        ],
        scene: YAK_SCENE,
      },
      {
        kind: "explain",
        title: "띠 3장 약(30점)",
        body: [
          "**홍단**: 1·2·3월 붉은 띠, **청단**: 6·9·10월 파란 띠, **초단**: 4·5·7월 풀이 그려진 띠.",
          "초단은 동네에 따라 안 치기도 해요(옵션에서 끌 수 있어요).",
        ],
      },
      {
        kind: "quiz",
        question: "세 사람이 할 때 내가 홍단을 하면 받는 점수는?",
        // 오답: 한 사람 몫만 셈(30점), 세 사람 몫으로 셈(90점, 나까지 셈)
        options: ["30점", "60점", "90점"],
        ordered: true,
        answer: 1,
        explain: "나머지 두 사람에게서 30점씩, **60점**을 받아요.",
      },
      {
        kind: "mission",
        title: "풍약 마무리",
        objective:
          "10월 두 장을 먹어 뒀어요. 손의 10월로 바닥의 10월을 먹어 **풍약**을 이루세요.",
        hint: "8월 광(20점)도 탐나지만 풍약은 두 사람에게서 20점씩 받아요.",
        scenario: YAK_SCENE,
        check: madeYak("pungyak"),
        success: "풍약! 두 사람에게서 20점씩 받아요.",
        fail: "광보다 약이 더 커요. 10월로 풍약을 이뤄 보세요.",
        solution: [play("10q")],
        mistake: [play("08p")],
      },
    ],
  },
];

/**
 * 약 막기와 죽은 약(learn/yak-lessons.ts): 설명 둘·퀴즈 다섯·문제 열다섯 뒤에 미션 「홍단 막기」.
 * 설명·퀴즈·문제는 처음 쓸 때 만든다(minhwatuLessons)
 */
const blockLesson = (): MinhwatuLesson => ({
  id: "block",
  title: "약 막기와 죽은 약",
  summary: "남이 혼자 모으는 약은 막고, 죽은 약은 쫓지 않는다",
  steps: [
    ...yakBlockSteps(),
    {
      kind: "mission",
      title: "홍단 막기",
      objective:
        "내 다음 차례인 사람이 홍단 카드인 1·2월 띠를 모았어요. **3월 띠**를 먹어 홍단을 막으세요.",
      hint: "3월 피를 내면 바닥 3월 띠를 가져와요.",
      scenario: BLOCK_SCENE,
      check: tookWithFirst("03r"),
      success: "홍단을 막았어요!",
      fail: "3월 띠를 남기면 다음 사람이 홍단을 할 수 있어요.",
      solution: [play("03p")],
      mistake: [play("08p")],
    },
  ],
});

/** 약 막기 단원 뒤의 규칙 단원 */
const AFTER_BLOCK: readonly MinhwatuLesson[] = [
  {
    id: "real",
    title: "실전",
    summary: "컴퓨터 둘과 처음부터 한 판",
    steps: [
      {
        kind: "explain",
        title: "한 판 해 봐요",
        body: [
          "가장 쉬운 단계인 입문 컴퓨터 둘과 처음부터 한 판 해요. 바닥에 짝이 있는 카드를 추천해 줘요.",
          "판이 끝나면 광·열끗·띠, 약, 본을 계산한 점수표가 나와요.",
        ],
      },
      {
        kind: "mission",
        title: "끝까지 한 판",
        objective: "판이 끝날 때까지 해 보세요.",
        hint: "짝이 맞는 카드가 없으면 점수가 낮은 피부터 내세요.",
        scenario: null,
        check: finishedRound,
        success: "한 판을 마쳤어요! 점수표를 확인해 보세요.",
        fail: "다시 해 볼까요?",
      },
    ],
  },
];

/**
 * 규칙 단원 사이에 넣는 문제 단원: 「카드 점수」 뒤에 카드 점수 세기, 「뒤집기와 고르기」 뒤에 나누기와 뒤집기의 여러 경우,
 * 「약」 뒤에 약 알아보기
 */
const AFTER: Readonly<
  Record<string, { id: string; make: () => MinhwatuLesson }>
> = {
  points: { id: POINTS_LESSON_ID, make: pointsLessonOnce },
  flip: { id: TURN_LESSON_ID, make: turnCasesLessonOnce },
  yak: { id: YAKNAME_LESSON_ID, make: yakNameLessonOnce },
};

/**
 * 민화투 배우기 단원: 규칙 단원 사이에 「카드 점수 세기」(「카드 점수」 뒤)·「나누기와 뒤집기의 여러 경우」(「뒤집기와 고르기」 뒤)·
 * 「약 알아보기」(「약」 뒤), 판 점수 문제 묶음 세 단원(카드와 본 · 약 주고받기 · 약이 여럿)과 기본 전략 셋(무엇을 먹을까 · 약 막기와 죽은 약 ·
 * 바닥에 둘 때, learn/strategy-lessons.ts·yak-lessons.ts), 중급 셈 두 단원
 * (남은 패 세기 · 뒤집을 카드와 남의 손패 확률), 고급 판단 「광 먼저냐 약 먼저냐」(learn/order-lessons.ts)·
 * 「마지막 두 장」(learn/last-lessons.ts)·「인원에 따라」(learn/players-lessons.ts)와 「복기」(learn/review-lessons.ts)를 두고, 마지막은
 * 처음부터 한 판 하는 실전이다.
 * 처음 쓸 때 한 번 만든다: 화면을 불러오는 순간 문제 정답(엔진 셈)을 돌리지 않는다
 */
export const minhwatuLessons = once((): readonly MinhwatuLesson[] => [
  ...BEFORE_SETTLE.flatMap((l) => {
    const after = AFTER[l.id];
    return after ? [l, after.make()] : [l];
  }),
  ...settleLessons(),
  eatLessonOnce(),
  blockLesson(),
  floorLessonOnce(),
  ...allCountLessons(),
  orderLessonOnce(),
  lastLessonOnce(),
  playersLessonOnce(),
  reviewLessonOnce(),
  ...AFTER_BLOCK,
]);

/** 단원 id(단원 글을 만들지 않고 첫 화면 「배우기」 칸의 단원 수를 셀 때) */
export const MINHWATU_LESSON_IDS: readonly string[] = [
  ...BEFORE_SETTLE.flatMap((l) => {
    const after = AFTER[l.id];
    return after ? [l.id, after.id] : [l.id];
  }),
  ...SETTLE_LESSON_IDS,
  EAT_LESSON_ID,
  "block",
  FLOOR_LESSON_ID,
  ...COUNT_LESSON_IDS,
  ORDER_LESSON_ID,
  LAST_LESSON_ID,
  PLAYERS_LESSON_ID,
  REVIEW_LESSON_ID,
  ...AFTER_BLOCK.map((l) => l.id),
];
