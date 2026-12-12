/*
 * 민화투 「복기」 단원(docs/60-curriculum-minhwatu.md 4절, M13)의 판정.
 *
 * - 장면은 앞 전략 단원과 같은 꼴(`YakScene`)이다: 셋이서 하는 첫 판에서 내가 선일 때 내 차례를 시작하는 모습. 장면은 손으로
 *   짓지 않고, 고정 씨앗으로 컴퓨터끼리 둬 본 판(정해 둔 판)에서 장면 고르기 도구(review-select-suite.ts)가 골라 기록
 *   (review-bench.json)에 남긴다.
 * - 문제는 「나쁜 수 찾기」다: 보기 셋 가운데 내면 가장 손해인 카드를 고른다. 정답은 컴퓨터 비교(고스톱 커리큘럼 1절 정의)로
 *   정한다: 못 본 카드를 고르게 채워 판 끝까지 중수처럼 둬 본 판 점수 평균이 손패의 모든 수 가운데 꼴찌이고, 다른 보기보다
 *   기준 넘게 낮은 수. 다시 보기 해설(`explainMinhwatu`)은 고수 한 번의 선택과 견주니 정답 기준으로 쓰지 않는다.
 * - 복기는 앞에서 배운 판단으로 아쉬운 수를 찾는 일이라, 판정은 앞 전략 단원의 어림 셈(`strategy-quiz.ts` `valueWith`: 먹는
 *   수면 카드 점수 + 내 약 진행 + 남의 약 막기, 바닥에 두는 수면 남에게 내줄 값)을 그대로 쓰고 값이 가장 작은 수를 가장 나쁘다고
 *   본다(`badWith`). 보기에는 바닥에 내려놓는 수가 섞인다.
 * - 개념은 앞 전략 단원 개념 여섯(끝내기·채우기·남의 약 카드 내주지 않기·내 약 카드 지키기·막기·죽은 약)이다. 문제마다 그 개념
 *   하나만 모르는 판정은 다른 보기를 가장 나쁘다고 보고, 다른 개념 하나만 모르는 판정은 정답을 고른다. 개념을 모두 모르는
 *   판정(카드 점수만 본다)은 단원 문제의 반 넘게 틀린다. 문제로 낸 개념은 「남의 약 카드 내주지 않기」와 「내 약 카드 지키기」다
 *   (다른 개념은 굴려 보기 기준이나 묶음 검사를 지나는 장면이 모자랐다, docs/60-curriculum-minhwatu.md M13).
 * - 「광 먼저냐 약 먼저냐」 판정을 거꾸로 쓴 먹는 차례 문제(미뤄도 되는 카드를 먼저 먹은 수)도 찾아봤지만, 4만 판에서 판정이
 *   가르는 장면 가운데 굴려 보기로 다른 보기보다 5점 넘게 낮은 장면이 없어 두지 않았다.
 */
import { cardOf } from "@game/hwatu";
import { sumPoints, YAK_CARDS } from "@game/minhwatu-engine";

import {
  type ReviewRules,
  badMargin as sharedBadMargin,
  badWith as sharedBadWith,
  picksBad as sharedPicksBad,
  reviewSplitting as sharedSplitting,
} from "@/hwatu/learn/review-pick";
import {
  matching,
  type Shortcut,
  type ShortcutProblem,
  shortcutHits as sharedShortcutHits,
} from "@/hwatu/learn/strategy-pick";

import {
  broughtCardShortcuts,
  FULL,
  type Knows,
  knowingWithout,
  moreShortcuts,
  PICK_MARGIN,
  STRATEGY_CONCEPTS,
  type StrategyConcept,
  valueWith,
} from "./strategy-quiz";
import {
  capturesOf,
  type Move,
  movesOf,
  sameMove,
  YAKS,
  type YakScene,
} from "./yak-quiz";

/* ───────────────────────── 개념 ───────────────────────── */

/** 복기 문제가 짚는 개념: 앞 전략 단원 개념 여섯(정의와 모르면 하는 셈은 그 단원 그대로) */
export type ReviewConcept = StrategyConcept;
export const REVIEW_CONCEPTS: readonly ReviewConcept[] = STRATEGY_CONCEPTS;
export type { Knows };
export { FULL, knowingWithout };

/** 개념을 모두 모르는 앎: 카드 점수만 본다 */
export const NONE: Knows = knowingWithout(...STRATEGY_CONCEPTS);

/* ───────────────────────── 판정 ───────────────────────── */

/** 그 수로 먹는 바닥 카드(낸 카드 빼고, 바닥에 내려놓으면 빈 배열). 판정·지름길·풀이 글이 함께 쓴다 */
export const takenBy = (scene: YakScene, m: Move) =>
  capturesOf(scene, m).filter((id) => id !== m.card);

/** 보기로 쓸 수 있는 수: 고르기 칸 없이 카드 한 장으로 정해지는 수(바닥에 같은 달이 둘인 카드는 고르기 칸이 붙어 빠진다) */
export function plainMoves(scene: YakScene): Move[] {
  return movesOf(scene).filter((m) => !m.target);
}

/** 보기 수: 셋(둘이면 반을 찍어 맞힌다) */
export const REVIEW_OPTION_COUNT = 3;

/** 화투 공용 「나쁜 수 찾기」 셈에 넘기는 민화투 판정 셋(앞 전략 단원 판정 `valueWith`) */
export const REVIEW_RULES: ReviewRules<YakScene, Move, ReviewConcept> = {
  concepts: REVIEW_CONCEPTS,
  value: valueWith,
  full: FULL,
  knowingWithout,
  margin: PICK_MARGIN,
  plainMoves,
  same: sameMove,
  taken: (scene, m) => takenBy(scene, m),
  optionCount: REVIEW_OPTION_COUNT,
};

/** 판정: 보기 가운데 그 앎으로 값이 가장 작은 수(같으면 앞 보기, 화투 공용 셈). 단원 정답과 시험이 함께 쓴다 */
export const badWith = (scene: YakScene, options: readonly Move[], k: Knows) =>
  sharedBadWith(REVIEW_RULES, scene, options, k);

/** 판정의 가름 폭: 가장 나쁜 수와 그다음 나쁜 수의 값 차이 */
export const badMargin = (
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
) => sharedBadMargin(REVIEW_RULES, scene, options, k);

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 나쁘게 보는가 */
export const picksBad = (scene: YakScene, options: readonly Move[], k: Knows) =>
  sharedPicksBad(REVIEW_RULES, scene, options, k);

export { PICK_MARGIN };

/** 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답을 가름 폭 넘게 나쁘다고 보지 못하는 개념 모두 */
export const reviewSplitting = (
  scene: YakScene,
  options: readonly Move[],
): ReviewConcept[] => sharedSplitting(REVIEW_RULES, scene, options);

/* ───────────────────────── 단원 ───────────────────────── */

export const REVIEW_LESSON_ID = "review";
export const reviewLessonOf = (_c: ReviewConcept) => REVIEW_LESSON_ID;
export const reviewSlotSeed = (lesson: string) => `minhwatu/${lesson}`;

/** 개념을 모두 모르는 판정(카드 점수만 본다)이 정답(보기 0번)을 고르는가 */
export const reviewNaiveAllRight = (
  scene: YakScene,
  options: readonly Move[],
) => badWith(scene, options, NONE) === 0;

/* ───────────────────────── 지름길 ───────────────────────── */

/** 지름길이 보는 먹는 바닥 카드(지름길에는 장면이 꼭 있어야 한다) */
const takenOf = (scene: YakScene | undefined, m: Move) => {
  if (!scene) throw new Error("먹는 카드를 보는 지름길에 장면이 없다");
  return takenBy(scene, m);
};

const yakCard = (id: string) =>
  YAKS.some(({ id: y }) => YAK_CARDS[y].includes(id));

/** 값이 가장 작은(큰) 보기 모두 */
const extreme =
  (
    score: (scene: YakScene | undefined, m: Move) => number,
    sign: 1 | -1,
  ): Shortcut<Move, YakScene>["pick"] =>
  (shown, scene) => {
    const xs = shown.map((m) => sign * score(scene, m));
    const top = Math.max(...xs);
    return shown.flatMap((_, i) => (xs[i] === top ? [i] : []));
  };

/**
 * 「복기」 문제에 더하는 지름길(개념 없이 보기 겉모습만 보는 풀이): 민화투 공용 지름길(「무엇을 먹을까」의 먹는 카드·낼 카드·약
 * 카드, 가져오는 카드)에 더해, 나쁜 수를 찾는 물음이라 「가장 작은」 쪽을 고르는 풀이, 바닥 카드를 먹지 않는(먹는) 보기, 약
 * 카드를 바닥에 두는(두지 않는) 보기, 낼 카드 달이 가장 이른·늦은 보기. 같은 달 빼고 고르기는 화투 공용 셈이 늘 더한다
 */
export function reviewShortcuts(): Shortcut<Move, YakScene>[] {
  return [
    ...moreShortcuts(),
    ...broughtCardShortcuts(),
    {
      name: "먹는 카드 점수가 가장 작은 보기",
      pick: extreme((s, m) => sumPoints(takenOf(s, m)), -1),
    },
    {
      name: "가져오는 카드 점수가 가장 작은 보기",
      pick: extreme(
        (s, m) => sumPoints(takenOf(s, m)) + sumPoints([m.card]),
        -1,
      ),
    },
    {
      name: "바닥 카드를 먹지 않는 보기",
      pick: (shown, scene) =>
        matching(shown, (m) => takenOf(scene, m).length === 0),
    },
    {
      name: "바닥 카드를 먹는 보기",
      pick: (shown, scene) =>
        matching(shown, (m) => takenOf(scene, m).length > 0),
    },
    {
      name: "약 카드를 바닥에 두는 보기",
      pick: (shown, scene) =>
        matching(
          shown,
          (m) => takenOf(scene, m).length === 0 && yakCard(m.card),
        ),
    },
    {
      name: "약 카드를 바닥에 두지 않는 보기",
      pick: (shown, scene) =>
        matching(
          shown,
          (m) => !(takenOf(scene, m).length === 0 && yakCard(m.card)),
        ),
    },
    {
      name: "낼 카드 달이 가장 이른 보기",
      pick: extreme((_s, m) => cardOf(m.card).month, -1),
    },
    {
      name: "낼 카드 달이 가장 늦은 보기",
      pick: extreme((_s, m) => cardOf(m.card).month, 1),
    },
  ];
}

/** 단원 문제에서 지름길마다 맞힌 수 */
export const reviewShortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits(problems, reviewShortcuts, capturesOf);
