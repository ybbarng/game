/*
 * 윷놀이 배우기의 「개와 걸이 가장 많이 나와요」·「남은 던지기로 말 재기」 퀴즈(docs/60-curriculum-yut.md 초급, 3절 2번).
 * 글에 적은 확률·가짓수·남은 평균 던지기와 정답은 손으로 썼고, 시험(tutorial-odds.test.ts)이 앱의 실제 던지기 모형
 * (가락마다 `flatPercent` 확률로 배, `valueOfSticks`)과 엔진 `travel`로 모든 경우를 다시 세어 맞춘다.
 */
import type { ThrowValue } from "@game/yut-engine";

import type { YutLesson, YutScene } from "./tutorial";
import { arrive } from "./tutorial-paths";

type Step = YutLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/**
 * 글에 적은 숫자 하나와 그 근거. `shown`이 글에 그대로 나온다.
 * - flat: 가락 하나가 배로 떨어질 확률(규칙 값)
 * - odds: 그 판에서 결과(여럿이면 더한 것)가 나올 확률
 * - ways: 가락 넷의 앞뒤 모양 가운데 배가 `flats`개인 가짓수
 * - pattern: 가락 넷의 앞뒤 모양 가운데 결과가 `value`인 가짓수(도와 빽도를 가른다)
 * - throws: 판에 없는 말에서 `via`를 차례로 써서 닿은 말(지나온 길까지)의 남은 평균 던지기
 */
export type Fact =
  | { kind: "flat"; flat: 50 | 60; shown: string }
  | { kind: "odds"; flat: 50 | 60; values: ThrowValue[]; shown: string }
  | { kind: "ways"; flats: number; shown: string }
  | { kind: "pattern"; value: ThrowValue; shown: string }
  | { kind: "throws"; via: ThrowValue[]; shown: string };

/** 정답을 정하는 셈. 시험이 이것으로 정답 번호를 다시 구해 퀴즈의 `answer`와 맞춘다 */
export type Judge =
  /** 보기마다 결과 묶음. 가장 자주(드물게) 나오는 결과가 든 보기 하나. 묶음 안 결과끼리는 확률이 같다 */
  | { kind: "most" | "least"; flat: 50 | 60; options: ThrowValue[][] }
  /** 보기마다 가짓수. 배가 `flats`개인 모양의 가짓수 */
  | { kind: "ways"; flats: number; options: number[] }
  /** 보기마다 「n번에 한 번쯤」의 n. `values` 가운데 하나가 나올 확률의 역수와 가장 가까운 보기 */
  | { kind: "once-in"; flat: 50 | 60; values: ThrowValue[]; options: number[] }
  /** 보기마다 말 하나(판에 없는 말에서 닿는 길). 남은 평균 던지기가 가장 적은 말 */
  | { kind: "closer"; options: ThrowValue[][] }
  /** `via` 말에 `value`를 쓰면 남은 평균 던지기가 늘어나나·줄어드나 */
  | {
      kind: "change";
      via: ThrowValue[];
      value: ThrowValue;
      options: ("up" | "down" | "same")[];
    };

export interface OddsQuiz {
  quiz: Quiz;
  facts: Fact[];
  judge: Judge;
}

export interface OddsExplain {
  step: Explain;
  facts: Fact[];
}

const odds = (
  values: ThrowValue[],
  shown: string,
  flat: 50 | 60 = 60,
): Fact => ({ kind: "odds", flat, values, shown });
const throws = (via: ThrowValue[], shown: string): Fact => ({
  kind: "throws",
  via,
  shown,
});

/* ---------- 개와 걸이 가장 많이 나와요(공정한 던지기 단원) ---------- */

const FLAT_60: Fact = { kind: "flat", flat: 60, shown: "60%" };

export const ODDS_EXPLAIN: OddsExplain = {
  step: {
    kind: "explain",
    title: "개와 걸이 가장 많이 나와요",
    body: [
      "결과는 아무도 고를 수 없지만, 더 자주 나오는 결과는 있어요. 이 사이트는 윷가락 하나가 배가 위로 오게 떨어질 확률을 **60%**로 정해 두었어요. 실제 나무 윷가락과는 다를 수 있고, 옵션에서 50%로 바꿀 수 있어요.",
      "가락 넷은 따로따로 떨어져요. 배가 하나도 없는 모는 1가지 모양뿐이고, 배가 하나인 모양은 어느 가락이 배인지에 따라 4가지예요. 그 가운데 표시한 가락만 배인 1가지가 빽도, 나머지 3가지가 도예요. 배 둘인 개는 6가지, 배 셋인 걸은 4가지, 넷 모두 배인 윷은 1가지예요.",
      "배가 위로 오는 쪽이 더 잘 나오니, 배가 많은 모양일수록 하나하나가 더 자주 나와요. 그래서 모양이 4가지인 걸도 6가지인 개만큼 나와요. 60%인 판에서 개와 걸은 똑같이 34.6%, 윷 13.0%, 도 11.5%, 빽도 3.8%, 모 2.6%예요. 낙이 난 던지기는 없던 일이라 이 확률에 넣지 않아요.",
    ],
    scene: { pieces: [], sticks: [true, false, true, false] },
  },
  facts: [
    { kind: "flat", flat: 60, shown: "60%" },
    { kind: "flat", flat: 50, shown: "50%" },
    { kind: "ways", flats: 0, shown: "1가지" },
    { kind: "ways", flats: 1, shown: "4가지" },
    { kind: "pattern", value: -1, shown: "1가지" },
    { kind: "pattern", value: 1, shown: "3가지" },
    { kind: "ways", flats: 2, shown: "6가지" },
    { kind: "ways", flats: 3, shown: "4가지" },
    { kind: "ways", flats: 4, shown: "1가지" },
    odds([2], "34.6%"),
    odds([3], "34.6%"),
    odds([4], "13.0%"),
    odds([1], "11.5%"),
    odds([-1], "3.8%"),
    odds([5], "2.6%"),
  ],
};

export const ODDS_QUIZZES: readonly OddsQuiz[] = [
  {
    quiz: {
      kind: "quiz",
      question: "윷가락 넷 가운데 배가 **셋**인 모양은 몇 가지일까요?",
      scene: {
        pieces: [],
        sticks: [true, true, false, true],
        hideResult: true,
      },
      options: ["1가지", "4가지", "6가지", "3가지"],
      answer: 1,
      explain:
        "등인 가락 하나가 넷 가운데 어느 것인지에 따라 4가지예요. 그래서 걸은 개(6가지)보다 모양이 적어요.",
    },
    facts: [
      { kind: "ways", flats: 3, shown: "4가지" },
      { kind: "ways", flats: 2, shown: "6가지" },
    ],
    judge: { kind: "ways", flats: 3, options: [1, 4, 6, 3] },
  },
  {
    quiz: {
      kind: "quiz",
      question: "60%인 판에서 가장 자주 나오는 결과는?",
      options: ["도", "윷", "개와 걸", "모"],
      answer: 2,
      explain:
        "개와 걸이 똑같이 34.6%예요. 둘을 합치면 열 번에 일곱 번쯤이라, 던지면 대개 개나 걸이에요.",
    },
    facts: [FLAT_60, odds([2], "34.6%"), odds([3], "34.6%")],
    judge: { kind: "most", flat: 60, options: [[1], [4], [2, 3], [5]] },
  },
  {
    quiz: {
      kind: "quiz",
      question: "60%인 판에서 가장 드물게 나오는 결과는?",
      options: ["빽도", "모", "도", "윷"],
      answer: 1,
      explain:
        "모는 네 가락이 모두 등이어야 해서 2.6%예요. 빽도(3.8%)보다도 드물어요.",
    },
    facts: [FLAT_60, odds([5], "2.6%"), odds([-1], "3.8%")],
    judge: { kind: "least", flat: 60, options: [[-1], [5], [1], [4]] },
  },
  {
    quiz: {
      kind: "quiz",
      question:
        "60%인 판에서 **윷이나 모**가 나와 한 번 더 던지는 일은 대략 몇 번 던지면 한 번 생길까요?",
      options: [
        "3번에 한 번쯤",
        "20번에 한 번쯤",
        "100번에 한 번쯤",
        "6번에 한 번쯤",
      ],
      answer: 3,
      explain:
        "윷이나 모가 나올 확률은 15.5%쯤이에요. 100번 던지면 15번쯤이라 6번에 한 번쯤이에요.",
    },
    facts: [FLAT_60, odds([4, 5], "15.5%")],
    judge: {
      kind: "once-in",
      flat: 60,
      values: [4, 5],
      options: [3, 20, 100, 6],
    },
  },
  {
    quiz: {
      kind: "quiz",
      question:
        "옵션에서 가락이 배가 위로 오게 떨어질 확률을 **50%**로 바꾼 판에서 가장 자주 나오는 결과는?",
      options: ["개", "걸", "도", "윷"],
      answer: 0,
      explain:
        "배와 등이 반반이면 모양 가짓수가 그대로 확률을 정해요. 모양이 가장 많은(6가지) 개가 37.5%로 가장 많고, 걸은 25.0%예요.",
    },
    facts: [
      { kind: "flat", flat: 50, shown: "50%" },
      { kind: "ways", flats: 2, shown: "6가지" },
      odds([2], "37.5%", 50),
      odds([3], "25.0%", 50),
    ],
    judge: { kind: "most", flat: 50, options: [[2], [3], [1], [4]] },
  },
];

/* ---------- 남은 던지기로 말 재기(실전 단원) ---------- */

/** 판에 없는 말에서 `via`를 차례로 써서 닿은 내 말(지나온 길까지) */
const piece = (via: ThrowValue[]) => {
  const at = arrive(via);
  return { side: 0, point: at.point, trail: at.trail };
};

/** 내 말 둘에 가·나를 붙인 장면 */
function pair(a: ThrowValue[], b: ThrowValue[]): YutScene {
  return {
    pieces: [piece(a), piece(b)],
    marks: [
      { point: arrive(a).point, label: "가" },
      { point: arrive(b).point, label: "나" },
    ],
  };
}

const CLOSER = "**가**와 **나** 가운데 남은 평균 던지기가 더 적은 말은?";

const AT_MO: ThrowValue[] = [5];
const AT_6: ThrowValue[] = [4, 2];
const AT_9: ThrowValue[] = [4, 4, 1];
const AT_BACK_MO: ThrowValue[] = [4, 4, 2];
const AT_11: ThrowValue[] = [4, 4, 3];
/** 모 칸에서 지름길로 와 방에 멈춘 말 */
const AT_CENTER: ThrowValue[] = [5, 3];
const AT_16: ThrowValue[] = [4, 4, 4, 4];
const AT_19: ThrowValue[] = [4, 4, 4, 4, 3];
const AT_DO: ThrowValue[] = [1];
/** 도 자리에서 빽도로 참먹이에 선 말 */
const AT_START: ThrowValue[] = [1, -1];

export const DISTANCE_EXPLAIN: OddsExplain = {
  step: {
    kind: "explain",
    title: "남은 평균 던지기로 두 말 견주기",
    body: [
      "어느 말이 나기에 더 가까운지는 칸 수만으로 알 수 없어요. 말이 나기까지 평균 몇 번 던져야 하는지를 **남은 평균 던지기**라고 해요. 그 자리에서 수없이 많이 해 본다고 치고 나기까지 던진 횟수를 평균 낸 값이에요.",
      "그 말 하나만 움직인다고 보고, 윷·모로 한 번 더 던진 것도 한 번씩 세요. 지름길로 꺾는 것과 빽도로 물러나는 것도 모두 들어 있어요. 판에 없는 말은 7.5번, 참먹이에 선 말은 1.0번이에요.",
      "판에 **가·나**를 붙인 두 말 가운데 남은 평균 던지기가 더 적은 말을 골라요.",
    ],
  },
  facts: [throws([], "7.5번"), throws(AT_START, "1.0번")],
};

export const DISTANCE_QUIZZES: readonly OddsQuiz[] = [
  {
    quiz: {
      kind: "quiz",
      question: CLOSER,
      scene: pair(AT_MO, AT_6),
      options: ["가", "나"],
      answer: 0,
      explain:
        "모 칸에 멈춘 **가**는 4.4번, 한 칸 더 간 6번 칸 **나**는 5.8번이에요. 모 칸에 멈춘 말은 다음에 지름길로 꺾고, 모 칸을 지나친 말은 바깥 길로 판을 끝까지 돌아요.",
    },
    facts: [throws(AT_MO, "4.4번"), throws(AT_6, "5.8번")],
    judge: { kind: "closer", options: [AT_MO, AT_6] },
  },
  {
    quiz: {
      kind: "quiz",
      question: CLOSER,
      scene: pair(AT_11, AT_BACK_MO),
      options: ["가", "나"],
      answer: 1,
      explain:
        "뒷모 칸에 멈춘 **나**는 3.3번, 한 칸 지난 11번 칸 **가**는 4.4번이에요. 뒷모 칸에 멈춘 말은 지름길로 방을 지나 참먹이로 곧장 가요.",
    },
    facts: [throws(AT_BACK_MO, "3.3번"), throws(AT_11, "4.4번")],
    judge: { kind: "closer", options: [AT_11, AT_BACK_MO] },
  },
  {
    quiz: {
      kind: "quiz",
      question: CLOSER,
      scene: pair(AT_9, AT_MO),
      options: ["가", "나"],
      answer: 1,
      explain:
        "9번 칸 **가**가 번호로는 네 칸 앞이지만 5.1번이고, 모 칸에 멈춘 **나**는 4.4번이에요. 모 칸 말은 지름길로 꺾어 판을 덜 돌아요.",
    },
    facts: [throws(AT_9, "5.1번"), throws(AT_MO, "4.4번")],
    judge: { kind: "closer", options: [AT_9, AT_MO] },
  },
  {
    quiz: {
      kind: "quiz",
      question: CLOSER,
      scene: pair(AT_CENTER, AT_16),
      options: ["가", "나"],
      answer: 0,
      explain:
        "방에 멈춘 **가**는 2.1번, 16번 칸 **나**는 2.4번이에요. 방에 멈춘 말은 참먹이 쪽 지름길로 곧장 가요.",
    },
    facts: [throws(AT_CENTER, "2.1번"), throws(AT_16, "2.4번")],
    judge: { kind: "closer", options: [AT_CENTER, AT_16] },
  },
  {
    quiz: {
      kind: "quiz",
      question: CLOSER,
      scene: pair(AT_START, AT_19),
      options: ["가", "나"],
      answer: 0,
      explain:
        "참먹이에 선 **가**는 빽도만 아니면 무엇이 나와도 나서 1.0번이에요. 19번 칸 **나**는 도가 나오면 참먹이에 서기만 하고 아직 나지 않아 1.2번이에요.",
    },
    facts: [throws(AT_START, "1.0번"), throws(AT_19, "1.2번")],
    judge: { kind: "closer", options: [AT_START, AT_19] },
  },
  {
    quiz: {
      kind: "quiz",
      question:
        "도 자리 말에 **빽도**를 쓰면 이 말의 남은 평균 던지기는 어떻게 될까요?",
      scene: { pieces: [piece(AT_DO)], pending: [-1] },
      options: ["늘어나요", "그대로예요", "줄어요"],
      answer: 2,
      explain:
        "한 칸 뒤로 가지만 참먹이에 서요. 참먹이에 선 말은 빽도만 아니면 무엇이 나와도 나서, 도 자리의 7.0번이 1.0번으로 줄어요.",
    },
    facts: [throws(AT_DO, "7.0번"), throws(AT_START, "1.0번")],
    judge: {
      kind: "change",
      via: AT_DO,
      value: -1,
      options: ["up", "same", "down"],
    },
  },
];
