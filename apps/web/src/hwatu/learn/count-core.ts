/*
 * 화투 「남은 패 세기·확률」 공용 셈(고스톱 G10·G11, 민화투 M9·M10).
 *
 * 내 자리에서 보이는 카드(곳마다)와 남의 손패 장수·더미 장수로 달마다 못 본 카드, 다음 뒤집을 카드가 ○월일 확률,
 * 남이 ○월을 쥐었을 확률을 센다. 확률은 보이는 정보만으로 정확히 센다: 남이 낸 수에서 얻는 짐작은 넣지 않고,
 * 못 본 카드는 남의 손패(보인 카드를 뺀 자리)와 더미에 고르게 섞여 있다고 본다. 표본으로 어림하지 않는다.
 *
 * 셈은 「아는 개념 묶음」으로 한다. 모든 개념을 알면 정확한 셈이고, 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * 게임마다 문제가 가르치는 개념은 이 가운데 일부다(고스톱 `gostop/learn/count-quiz.ts`, 민화투 `minhwatu/learn/count-quiz.ts`).
 * 게임이 가르치지 않는 개념은 그 게임 장면에서 셈을 바꾸지 않거나(남이 한 사람이면 「두 사람 손패」), 그 게임이 모르는 셈을 쓰지 않는다.
 */
import { HWATU_DECK, type Month, monthOf } from "@game/hwatu";

/* ───────────────────────── 개념 ───────────────────────── */

/**
 * 개념과, 모르면 하는 셈
 * 남은 패 세기
 * - hand: 내 손패도 보이는 카드다(모르면: 손패를 빼지 않고 센다)
 * - floor: 바닥 카드도 보이는 카드다(모르면: 바닥을 빼지 않고 센다)
 * - theirs: 남의 먹은 패도 보이는 카드다(모르면: 내 먹은 패만 뺀다)
 * - revealed: 남이 흔들어 보인 카드도 보이는 카드다(모르면: 빼지 않고 센다)
 * 확률
 * - mixed: 못 본 카드는 남의 손패와 더미에 섞여 있다(모르면: 모두 더미에 있다고 보고 더미 장수로 나눈다. 남의 손패에는 없다고 본다)
 * - unseen-hands: 못 본 카드는 남의 손패까지 센다(모르면: 더미만 못 본 카드로 센다. 그래서 못 본 카드 장수를 더미 장수로 답하고,
 *   다음 뒤집을 카드의 확률도 더미 장수로 나눈다). 「mixed」와 달리 남 손패의 모르는 자리(`hidden`) 셈은 바꾸지 않아,
 *   못 본 카드 장수와 뒤집을 카드 확률만 가른다(남이 쥐었을 확률 문제와 개념이 겹치지 않게)
 * - flip-ratio: 다음 뒤집을 카드가 ○월일 확률은 못 본 ○월 장수 ÷ 못 본 카드 장수(모르면: 달이 열둘이라 열둘 가운데 하나로 본다)
 * - no-replace: 하나도 쥐지 않았을 확률은 하나씩 볼 때마다 줄어든 분수를 곱한다(모르면: 같은 분수를 거듭 곱한다)
 * - at-least-one: 하나라도 쥐었을 확률은 100%에서 하나도 쥐지 않았을 확률을 뺀다(모르면: 카드마다의 확률을 더한다)
 * - revealed-hand: 흔들어 보인 카드는 남의 손패 자리를 차지한다(모르면: 남의 손패를 모두 모르는 카드로 본다)
 * - all-hands: 「남 누구라도」는 남 모두의 손패를 더한 자리다(모르면: 다음 차례 한 사람의 손패만 본다)
 */
export type CountConcept =
  | "hand"
  | "floor"
  | "theirs"
  | "revealed"
  | "mixed"
  | "unseen-hands"
  | "flip-ratio"
  | "no-replace"
  | "at-least-one"
  | "revealed-hand"
  | "all-hands";

export const ALL_COUNT_CONCEPTS: readonly CountConcept[] = [
  "hand",
  "floor",
  "theirs",
  "revealed",
  "mixed",
  "unseen-hands",
  "flip-ratio",
  "no-replace",
  "at-least-one",
  "revealed-hand",
  "all-hands",
];

export type Knows = ReadonlySet<CountConcept>;
export const FULL: Knows = new Set(ALL_COUNT_CONCEPTS);
export const knowingWithout = (...missing: CountConcept[]): Knows =>
  new Set(ALL_COUNT_CONCEPTS.filter((c) => !missing.includes(c)));

/* ───────────────────────── 보이는 것 ───────────────────────── */

const ALL_IDS = HWATU_DECK.map((c) => c.id);
export const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
/** 화투 카드 장수 */
export const DECK_SIZE = ALL_IDS.length;
/** 한 달 카드 장수 */
export const PER_MONTH = ALL_IDS.length / MONTHS.length;

/** 내 자리에서 보이는 것: 곳마다 카드(그 곳이 보이는 카드라는 개념), 남마다 손패, 더미 장수 */
export interface CountTable {
  /** 보이는 카드가 있는 곳. `concept`가 없으면 누구나 빼는 곳(내 먹은 패) */
  places: readonly { cards: readonly string[]; concept?: CountConcept }[];
  /** 남마다(다음 차례부터) 손패 장수와 그 가운데 보인 카드 장수 */
  others: readonly { hand: number; revealed: number }[];
  deck: number;
}

/** 아는 셈으로 센 값 */
export interface CountView {
  /** 보이는 카드로 친 카드(모르는 개념의 곳은 빠진다) */
  seen: readonly string[];
  /** 달마다 못 본 카드 */
  unseenOf: (m: Month) => string[];
  /** 달마다 못 본 장수 */
  left: (m: Month) => number;
  /** 못 본 카드 장수. 「mixed」를 모르면 더미 장수 */
  unseen: number;
  /**
   * 못 본 카드로 센 장수(「못 본 카드는 모두 몇 장」의 답이자 다음 뒤집을 카드 확률의 분모). 모든 개념을 알면 `unseen`과 같고,
   * 「unseen-hands」를 모르면 더미 장수다
   */
  unseenCounted: number;
  /** 남 손패 가운데 내가 모르는 카드 장수(`all`이면 남 모두, 아니면 다음 차례 한 사람) */
  hidden: (all: boolean) => number;
  /** 다음 뒤집을 카드가 ○월일 확률 */
  flip: (m: Month) => number;
  /** 남이 ○월을 하나도 쥐지 않았을 확률 */
  none: (m: Month, all?: boolean) => number;
  /** 남이 ○월을 하나라도 쥐었을 확률 */
  held: (m: Month, all?: boolean) => number;
}

/** 하나씩 볼 때마다 줄어드는 분수들: 모르는 남 손패가 하나씩 ○월이 아닐 확률 */
export function chainOf(
  unseen: number,
  left: number,
  hidden: number,
): [number, number][] {
  return Array.from({ length: hidden }, (_, i) => [
    unseen - left - i,
    unseen - i,
  ]);
}

export function countWith(table: CountTable, knows: Knows): CountView {
  const k = (c: CountConcept) => knows.has(c);
  const seen = table.places.flatMap((p) =>
    p.concept === undefined || k(p.concept) ? p.cards : [],
  );
  const seenSet = new Set(seen);
  const unseenOf = (m: Month) =>
    ALL_IDS.filter((id) => monthOf(id) === m && !seenSet.has(id));
  const left = (m: Month) => unseenOf(m).length;
  const unseen = k("mixed") ? ALL_IDS.length - seen.length : table.deck;
  const unseenCounted = k("unseen-hands") ? unseen : table.deck;
  const hidden = (all: boolean) => {
    if (!k("mixed")) return 0;
    const who = all && k("all-hands") ? table.others : table.others.slice(0, 1);
    return who.reduce(
      (n, o) => n + o.hand - (k("revealed-hand") ? o.revealed : 0),
      0,
    );
  };
  const none = (m: Month, all = true) => {
    const u = left(m);
    const h = hidden(all);
    if (!k("no-replace")) return ((unseen - u) / unseen) ** h;
    return chainOf(unseen, u, h).reduce((p, [a, b]) => (p * a) / b, 1);
  };
  return {
    seen,
    unseenOf,
    left,
    unseen,
    unseenCounted,
    hidden,
    flip: (m) =>
      k("flip-ratio") ? left(m) / unseenCounted : 1 / MONTHS.length,
    none,
    held: (m, all = true) =>
      k("at-least-one") ? 1 - none(m, all) : (hidden(all) * left(m)) / unseen,
  };
}

/* ───────────────────────── 글 ───────────────────────── */

/** 확률을 백분율 글로(소수점 아래는 반올림) */
export const percent = (p: number) => `${Math.round(p * 100)}%`;
/** 반올림하지 않아도 되는 값인가(「약」을 붙이지 않는다) */
export const exactPercent = (p: number) =>
  Math.abs(p * 100 - Math.round(p * 100)) < 1e-9;
/** 반올림한 값에 붙이는 말 */
export const about = (p: number) => (exactPercent(p) ? "" : "약 ");
