/*
 * 민화투 「광 먼저냐 약 먼저냐」 단원(docs/60-curriculum-minhwatu.md 4절 ⑥, M11)의 판정.
 *
 * - 장면은 「무엇을 먹을까」와 같은 꼴(`YakScene`)이다: 셋이서 하는 첫 판에서 내가 선일 때 내 차례를 시작하는 모습. 보기는
 *   모두 바닥 카드를 먹는 수다. 장면은 손으로 짓지 않고, 컴퓨터끼리 둬 본 판에서 장면 고르기 도구(order-select-suite.ts)가
 *   골라 기록(order-bench.json)에 남긴다.
 * - 정답은 컴퓨터 비교(고스톱 커리큘럼 1절 정의)로 정한다: 못 본 카드를 고르게 채워 판 끝까지 중수처럼 둬 본 판 점수 평균이
 *   1등이고 다른 보기보다 기준 넘게 높은 수(약 막기 단원과 같은 굴려 보기 `yak-rollout-suite.ts`).
 * - 판정 `pickWith`(아는 개념 묶음 → 고를 수)는 사람이 쓰는 어림 셈이다. 먹을 수 있는 카드가 여럿이면 하나만 지금 먹고 나머지는
 *   다음 내 차례로 미룬다. 미룬 카드는 그사이 남이 같은 달 카드로 먹어 갈 수 있다. 그래서 **미루면 잃을 값**(그 수로 얻을 값 ×
 *   남이 그 달 카드를 쥐었을 확률)이 가장 큰 수를 먼저 둔다. 얻을 값은 「무엇을 먹을까」 판정(`gainOf`: 카드 점수 + 내 약 진행 +
 *   남의 약 막기)이고, 확률은 「뒤집을 카드와 남의 손패 확률」 단원과 같은 공용 셈(`hwatu/learn/count-core.ts`)이다.
 *   두 보기 A·B만 보면 A를 먼저 먹을 때 얻는 값은 (A 값) + (B 값) × (1 − B 확률)이라, 두 값의 차이는 미루면 잃을 값의 차이와 같다.
 *   뒤집기로 바닥 카드를 먹어 가는 길은 어림에 넣지 않는다(정답은 굴려 보기가 정한다).
 * - 앞 단원들의 개념(끝내기·채우기·막기·죽은 약·바닥에 둘 때 둘)도 개념 묶음에 넣어, 그것만 모르는 판정도 정답을 고르는
 *   장면만 쓴다(문제가 앞 단원 개념으로 갈리지 않게).
 */
import { type Month, monthOf } from "@game/hwatu";
import { sumPoints, YAK_CARDS } from "@game/minhwatu-engine";

import {
  FULL as COUNT_FULL,
  type Knows as CountKnows,
  type CountTable,
  countWith,
  knowingWithout as countWithout,
} from "@/hwatu/learn/count-core";
import {
  CARD_KINDS,
  cardKind,
  matching,
  type Shortcut,
  type ShortcutProblem,
  shortcutHits as sharedShortcutHits,
} from "@/hwatu/learn/strategy-pick";

import {
  moreShortcuts,
  STRATEGY_CONCEPTS,
  type StrategyConcept,
  valueWith as strategyValueWith,
} from "./strategy-quiz";
import {
  capturesOf,
  countsOf,
  ME,
  type Move,
  playersOf,
  YAKS,
  type YakScene,
} from "./yak-quiz";

/* ───────────────────────── 개념 ───────────────────────── */

/**
 * 이 단원이 가르치는 개념과, 모르면 하는 셈
 * - safe: 그 달 남은 카드를 모두 볼 수 있으면(내 손패·바닥·먹은 패) 미룬 카드를 남이 먹어 갈 수 없다(모르면: 그 달 남은
 *   카드를 내가 쥐고 있어도 알아보지 못하고, 내 손패의 그 달 카드를 남이 쥐었을 수 있는 카드처럼 센다. 빼앗길 수 있는 다른
 *   달은 바르게 센다)
 * - odds: 빼앗길 확률은 남이 그 달 카드를 하나라도 쥐었을 확률이라, 못 본 그 달 카드가 많을수록 크다(모르면: 남이 먹어 갈 수
 *   있는 카드는 모두 똑같이 빼앗긴다고 본다. 그래서 빼앗길 수 있는 카드끼리는 지금 얻을 값만 견준다)
 * 둘 다 모르면 늘 지금 얻을 값이 큰 수를 고른다(「무엇을 먹을까」 판정과 같다).
 */
export type OrderConcept = "safe" | "odds";
export const ORDER_CONCEPTS: readonly OrderConcept[] = ["safe", "odds"];

/** 판정이 보는 개념 모두: 앞 단원 개념(`STRATEGY_CONCEPTS`)과 이 단원 개념 */
export type Concept = StrategyConcept | OrderConcept;
export const ALL_CONCEPTS: readonly Concept[] = [
  ...STRATEGY_CONCEPTS,
  ...ORDER_CONCEPTS,
];

export type Knows = ReadonlySet<Concept>;
export const FULL: Knows = new Set(ALL_CONCEPTS);
export const knowingWithout = (...missing: Concept[]): Knows =>
  new Set(ALL_CONCEPTS.filter((c) => !missing.includes(c)));

/** 앞 단원 판정(`gainOf`)에 넘기는 앎: 앞 단원 개념만 */
const strategyKnows = (k: Knows): ReadonlySet<StrategyConcept> =>
  new Set(STRATEGY_CONCEPTS.filter((c) => k.has(c)));

/* ───────────────────────── 빼앗길 확률 ───────────────────────── */

/**
 * 공용 셈에 넘기는 장면: 보이는 곳(내 손패·바닥·먹은 패 모두), 남마다 손패 장수(내가 선이라 내 손패와 같다), 더미 장수.
 * 내 손패만 개념 「hand」로 두어, 「safe」를 모를 때 손패를 빼지 않고 센다
 */
export function orderTable(scene: YakScene): CountTable {
  const { hand, deck } = countsOf(scene);
  return {
    places: [
      { cards: scene.hand, concept: "hand" },
      { cards: scene.floor },
      ...scene.captured.map((cards) => ({ cards })),
    ],
    others: Array.from({ length: playersOf(scene) - 1 }, () => ({
      hand,
      revealed: 0,
    })),
    deck,
  };
}

/** 내 손패를 빼지 않고 세는 공용 셈의 앎(「safe」를 모를 때 미뤄도 안전한 달에만 쓴다) */
const HAND_UNCOUNTED: CountKnows = countWithout("hand");

/** 그 수로 먹을 바닥 카드의 달(먹지 않으면 빈 값) */
export function takenMonth(scene: YakScene, move: Move): Month | null {
  const floor = capturesOf(scene, move).filter((id) => id !== move.card);
  const first = floor[0];
  return first === undefined ? null : monthOf(first);
}

/**
 * 그 수를 미루면 그 바닥 카드를 남이 먹어 갈 확률: 남이 그 달 카드를 하나라도 쥐었을 확률(공용 셈 `held`, 남 모두).
 * - 「safe」를 모르면 그 달 남은 카드를 모두 볼 수 있어(확률 0) 미뤄도 안전한 달을 알아보지 못하고, 그 달만 내 손패의 같은
 *   달 카드를 못 본 카드처럼 세어 확률을 낸다(다른 달은 바르게 센다)
 * - 「odds」를 모르면 그 확률이 0보다 크기만 하면 1로 본다(빼앗길 수 있으면 꼭 빼앗긴다고 본다)
 */
export function stealChance(scene: YakScene, move: Move, k: Knows): number {
  const month = takenMonth(scene, move);
  if (month === null) return 0;
  let p = countWith(orderTable(scene), COUNT_FULL).held(month, true);
  if (p < 1e-12 && !k.has("safe"))
    p = countWith(orderTable(scene), HAND_UNCOUNTED).held(month, true);
  if (k.has("odds")) return p;
  return p > 1e-12 ? 1 : 0;
}

/**
 * 그 수로 얻을 값(「무엇을 먹을까」 판정 `valueWith`: 먹는 수면 카드 점수 + 내 약 진행 + 남의 약 막기). 이 단원 보기는
 * 모두 바닥 카드를 먹는 수라 바닥에 둘 때의 셈은 쓰지 않는다
 */
export function gainWith(scene: YakScene, move: Move, k: Knows): number {
  if (capturesOf(scene, move).length === 0)
    throw new Error("바닥 카드를 먹지 않는 수");
  return strategyValueWith(scene, move, strategyKnows(k));
}

/** 그 수를 미루면 잃을 값: 얻을 값 × 빼앗길 확률. 「safe」·「odds」를 모두 모르면 얻을 값 그대로(늘 빼앗긴다고 본다) */
export const valueWith = (scene: YakScene, move: Move, k: Knows): number =>
  gainWith(scene, move, k) * stealChance(scene, move, k);

/** 판정: 보기 가운데 미루면 잃을 값이 가장 큰 수(같으면 앞 보기). 단원 정답과 시험이 함께 쓴다 */
export function pickWith(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): number {
  let best = 0;
  let bestValue = -Infinity;
  for (const [i, m] of options.entries()) {
    const v = valueWith(scene, m, k);
    if (v > bestValue + 1e-9) {
      best = i;
      bestValue = v;
    }
  }
  return best;
}

/** 판정의 가름 폭: 고른 수와 다음 수의 값 차이 */
export function pickMargin(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): number {
  const values = options
    .map((m) => valueWith(scene, m, k))
    .sort((a, b) => b - a);
  return (values[0] ?? 0) - (values[1] ?? -Infinity);
}

/** 판정 가름 폭이 이보다 작으면 갈렸다고 보지 않는다(앞 전략 단원과 같다: 카드 점수 단위 5점의 반) */
export const PICK_MARGIN = 2.5;

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 높게 보는가 */
export function picksAnswer(
  scene: YakScene,
  options: readonly Move[],
  k: Knows,
): boolean {
  const [first, ...rest] = options.map((m) => valueWith(scene, m, k));
  return (first ?? -Infinity) - Math.max(...rest) >= PICK_MARGIN;
}

/** 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답을 가름 폭 넘게 고르지 못하는 개념 모두 */
export const splittingConcepts = (
  scene: YakScene,
  options: readonly Move[],
): Concept[] =>
  ALL_CONCEPTS.filter((c) => !picksAnswer(scene, options, knowingWithout(c)));

/* ───────────────────────── 단원 ───────────────────────── */

export const ORDER_LESSON_ID = "strategy-order";
export const orderLessonOf = (_c: OrderConcept) => ORDER_LESSON_ID;
export const orderSlotSeed = (lesson: string) => `minhwatu/${lesson}`;

/** 두 개념을 모두 모르는 판정(지금 얻을 값이 큰 수를 먼저 먹는다)이 정답(보기 0번)을 고르는가 */
export const orderNaiveAllRight = (scene: YakScene, options: readonly Move[]) =>
  pickWith(scene, options, knowingWithout(...ORDER_CONCEPTS)) === 0;

/* ───────────────────────── 지름길 ───────────────────────── */

/** 그 수로 가져오는 카드(낸 카드와 먹는 바닥 카드) */
const broughtOf = (scene: YakScene | undefined, m: Move) => {
  if (!scene) throw new Error("가져오는 카드를 보는 지름길에 장면이 없다");
  return capturesOf(scene, m);
};

/**
 * 「광 먼저냐 약 먼저냐」 문제에 더하는 지름길(개념 없이 보기 겉모습만 보는 풀이): 「무엇을 먹을까」 지름길에 더해,
 * 가져오는 카드(낸 카드 포함)에 그 종류가 있는 보기를 고른다·피한다, 가져오는 카드 점수가 가장 큰 보기, 내 약 카드를
 * 가져오는 보기를 고른다·피한다. 「광 먼저」·「약 먼저」 가운데 한쪽 종류로만 풀리지 않게 한다
 */
export function orderShortcuts(): Shortcut<Move, YakScene>[] {
  const out: Shortcut<Move, YakScene>[] = [...moreShortcuts()];
  for (const k of CARD_KINDS) {
    const has = (scene: YakScene | undefined, m: Move) =>
      broughtOf(scene, m).some((id) => cardKind(id) === k);
    out.push({
      name: `가져오는 카드 종류 고른다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => has(scene, m)),
    });
    out.push({
      name: `가져오는 카드 종류 피한다 ${k}`,
      pick: (shown, scene) => matching(shown, (m) => !has(scene, m)),
    });
  }
  out.push({
    name: "가져오는 카드 점수가 가장 큰 보기",
    pick: (shown, scene) => {
      const sums = shown.map((m) => sumPoints(broughtOf(scene, m)));
      const top = Math.max(...sums);
      return shown.flatMap((_, i) => (sums[i] === top ? [i] : []));
    },
  });
  const mineYak = (scene: YakScene | undefined, m: Move) => {
    if (!scene) throw new Error("내 약 카드를 보는 지름길에 장면이 없다");
    const mine = scene.captured[ME] ?? [];
    return broughtOf(scene, m).some((id) =>
      YAKS.some(
        ({ id: y }) =>
          YAK_CARDS[y].includes(id) &&
          YAK_CARDS[y].some((c) => mine.includes(c)),
      ),
    );
  };
  out.push({
    name: "내가 먹은 약의 카드를 가져오는 보기",
    pick: (shown, scene) => matching(shown, (m) => mineYak(scene, m)),
  });
  out.push({
    name: "내가 먹은 약의 카드를 가져오지 않는 보기",
    pick: (shown, scene) => matching(shown, (m) => !mineYak(scene, m)),
  });
  return out;
}

/** 단원 문제에서 지름길마다 맞힌 수 */
export const orderShortcutHits = (
  problems: readonly ShortcutProblem<Move, YakScene>[],
) => sharedShortcutHits(problems, orderShortcuts, capturesOf);
