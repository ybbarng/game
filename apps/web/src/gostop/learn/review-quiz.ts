/*
 * 고스톱 「복기」 단원(docs/60-curriculum-gostop.md 4절 ⑦, G15)의 판정. 민화투 복기(M13)와 같은 틀(화투 공용 `review-pick.ts`)이다.
 *
 * - 장면은 앞 기본 전략 단원과 같은 꼴(`CountScene`)이다: 맞고에서 내 차례를 시작할 때 내 자리에서 보이는 것. 장면은 손으로
 *   짓지 않고, 고정 씨앗으로 컴퓨터끼리 둬 본 판(정해 둔 판)에서 장면 고르기 도구(review-select-suite.ts)가 골라 기록
 *   (review-bench.json)에 남긴다.
 * - 문제는 「나쁜 수 찾기」다: 보기 셋 가운데 냈다면 가장 손해였을 카드를 고른다. 정답은 컴퓨터 비교(1절 정의)로 정한다: 못 본
 *   카드를 고르게 채워 판 끝까지 중수처럼 둬 본 평균이 손패의 모든 수 가운데 꼴찌이고, 다른 보기보다 기준 넘게 낮은 수.
 *   다시 보기 해설(`explainGostop`)은 고수 한 번의 선택과 견주니 정답 기준으로 쓰지 않는다.
 * - 판정은 앞 기본 전략 단원의 어림 셈(`strategy-quiz.ts` `valueWith`)을 그대로 쓰고 값이 가장 작은 수를 가장 나쁘다고 본다.
 *   개념은 그 단원 개념 다섯(내 약 끝내기·상대 약 막기·내주지 않기·피박 피하기·광박 피하기)이다.
 */
import { cardOf } from "@game/hwatu";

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

import type { CountScene } from "./count-quiz";
import {
  capturesOf,
  FULL,
  type Knows,
  knowingWithout,
  type Move,
  movesOf,
  STRATEGY_CONCEPTS,
  type StrategyConcept,
  sameMove,
  setOf,
  takenShortcuts,
  valueWith,
} from "./strategy-quiz";

/* ───────────────────────── 개념과 판정 ───────────────────────── */

export type ReviewConcept = StrategyConcept;
export const REVIEW_CONCEPTS: readonly ReviewConcept[] = STRATEGY_CONCEPTS;
export { FULL, knowingWithout };
export const NONE: Knows = knowingWithout(...STRATEGY_CONCEPTS);

/** 판정 가름 폭(기본 전략 장면 고르기의 `PICK_MARGIN`과 같은 값, 시험이 본다) */
export const REVIEW_MARGIN = 0.15;

/** 그 수로 먹는 바닥 카드(낸 카드 빼고, 바닥에 내려놓으면 빈 배열) */
export const takenBy = (scene: CountScene, m: Move) =>
  capturesOf(scene, m).filter((id) => id !== m.card);

/** 보기로 쓸 수 있는 수: 먹을 바닥 카드를 고르지 않고 카드 한 장으로 정해지는 수 */
export const plainMoves = (scene: CountScene): Move[] =>
  movesOf(scene).filter((m) => !m.take);

/** 보기 수 */
export const REVIEW_OPTION_COUNT = 3;

/** 화투 공용 「나쁜 수 찾기」 셈에 넘기는 고스톱 판정 셋 */
export const REVIEW_RULES: ReviewRules<CountScene, Move, ReviewConcept> = {
  concepts: REVIEW_CONCEPTS,
  value: valueWith,
  full: FULL,
  knowingWithout,
  margin: REVIEW_MARGIN,
  plainMoves,
  same: sameMove,
  taken: takenBy,
  optionCount: REVIEW_OPTION_COUNT,
};

/** 판정: 보기 가운데 그 앎으로 값이 가장 작은 수(같으면 앞 보기). 단원 정답과 시험이 함께 쓴다 */
export const badWith = (
  scene: CountScene,
  options: readonly Move[],
  k: Knows,
) => sharedBadWith(REVIEW_RULES, scene, options, k);

export const badMargin = (
  scene: CountScene,
  options: readonly Move[],
  k: Knows,
) => sharedBadMargin(REVIEW_RULES, scene, options, k);

export const picksBad = (
  scene: CountScene,
  options: readonly Move[],
  k: Knows,
) => sharedPicksBad(REVIEW_RULES, scene, options, k);

/** 그 문제를 실제로 가르는 개념 모두 */
export const reviewSplitting = (
  scene: CountScene,
  options: readonly Move[],
): ReviewConcept[] => sharedSplitting(REVIEW_RULES, scene, options);

/* ───────────────────────── 단원 ───────────────────────── */

export const REVIEW_LESSON_ID = "review";
export const reviewLessonOf = (_c: ReviewConcept) => REVIEW_LESSON_ID;
export const reviewSlotSeed = (lesson: string) => `gostop/${lesson}`;

/** 개념을 모두 모르는 판정(카드 낱장 값만 본다)이 정답(보기 0번)을 고르는가 */
export const reviewNaiveAllRight = (
  scene: CountScene,
  options: readonly Move[],
) => badWith(scene, options, NONE) === 0;

/* ───────────────────────── 지름길 ───────────────────────── */

/**
 * 「복기」 문제에 더하는 지름길(개념 없이 보기 겉모습만 보는 풀이): 기본 전략의 먹는 카드 종류 지름길에 더해, 나쁜 수를 찾는
 * 물음이라 바닥 카드를 먹지 않는(먹는) 보기, 낼 카드 달이 가장 이른·늦은 보기. 같은 달 빼고 고르기는 화투 공용 셈이 늘 더한다
 */
export function reviewShortcuts(): Shortcut<Move, CountScene>[] {
  const takenOf = (scene: CountScene | undefined, m: Move) => {
    if (!scene) throw new Error("먹는 카드를 보는 지름길에 장면이 없다");
    return takenBy(scene, m);
  };
  const extreme =
    (sign: 1 | -1): Shortcut<Move, CountScene>["pick"] =>
    (shown) => {
      const xs = shown.map((m) => sign * cardOf(m.card).month);
      const top = Math.max(...xs);
      return shown.flatMap((_, i) => (xs[i] === top ? [i] : []));
    };
  return [
    ...takenShortcuts(),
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
          (m) => takenOf(scene, m).length === 0 && setOf(m.card) !== undefined,
        ),
    },
    {
      name: "약 카드를 바닥에 두지 않는 보기",
      pick: (shown, scene) =>
        matching(
          shown,
          (m) =>
            !(takenOf(scene, m).length === 0 && setOf(m.card) !== undefined),
        ),
    },
    { name: "낼 카드 달이 가장 이른 보기", pick: extreme(-1) },
    { name: "낼 카드 달이 가장 늦은 보기", pick: extreme(1) },
  ];
}

/** 단원 문제에서 지름길마다 맞힌 수 */
export const reviewShortcutHits = (
  problems: readonly ShortcutProblem<Move, CountScene>[],
) => sharedShortcutHits(problems, reviewShortcuts, capturesOf);
