/*
 * 민화투 「남은 패 세기」·「뒤집을 카드와 남의 손패 확률」 문제(docs/60-curriculum-minhwatu.md 4절 ⑤, M9·M10)의 판정과 글 속 숫자.
 *
 * - 문제 장면(`CountScene`)은 셋이서 하는 민화투에서 내 차례를 시작할 때 내 자리에서 보이는 것이다: 내 손패, 바닥, 세 사람의 먹은 패.
 *   남의 손패 장수와 더미 장수는 판의 어디쯤인지(내 손패 장수, 이번 바퀴에 나보다 먼저 낸 사람 수)로 정한다(`turn-quiz.ts` `countsOf`).
 *   그림에 없는 카드(남의 손패, 더미)는 시험이 남은 카드로 채워(`countDeal`) 엔진에 넣고 실제 판에서 나올 수 있는지 본다.
 * - 셈은 화투 공용 `hwatu/learn/count-core.ts`가 한다(고스톱 「남은 패 세기·확률」과 같은 셈). 확률은 보이는 정보만으로 정확히 센다.
 *   못 본 카드는 남의 손패와 더미에 고르게 섞여 있다고 보고, 남이 낸 수에서 얻는 짐작은 넣지 않는다. 이 가정은 단원 글에 밝힌다.
 * - 카드 점수는 엔진 `cardPoints`·`sumPoints`로 센다.
 * - 문제마다 가르치는 개념(`MinhwatuCountConcept`)을 적는다. 보기는 정답과 이름 붙은 틀린 셈(`WRONG_CALCS`: 그 개념만 모르는 셈과
 *   흔히 하는 틀린 셈)이 낸 값뿐이고, 작은 값부터 둔다(차례 있는 보기). 값을 지어 채우지 않는다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`CountFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import {
  cardPoints,
  createMinhwatuScenario,
  type MinhwatuState,
  STANDARD_RULES,
  sumPoints,
} from "@game/minhwatu-engine";

import {
  about,
  type CountConcept,
  type CountTable,
  chainOf,
  countWith as countCore,
  DECK_SIZE,
  FULL,
  type Knows,
  knowingWithout,
  MONTHS,
  PER_MONTH,
  percent,
} from "@/hwatu/learn/count-core";

import { countsOf, seatName } from "./turn-quiz";

export type { Knows };
export { about, FULL, knowingWithout, MONTHS, percent };

/* ───────────────────────── 장면 ───────────────────────── */

export const ME = 0;
/** 셋이서 한다(사이트 기본 규칙) */
export const PLAYERS = 3 as const;
/** 남: 다음 차례(지우)부터 */
export const OTHERS = [1, 2] as const;

/** 셋이서 하는 민화투에서 내 차례를 시작할 때 내 자리에서 보이는 것 */
export interface CountScene {
  /** 내 손패(장수가 판의 어디쯤인지를 정한다) */
  hand: string[];
  /** 이번 바퀴에 나보다 먼저 낸 사람 수(하준, 하준·지우 차례로 먼저 낸다) */
  before?: 0 | 1 | 2;
  floor: string[];
  /** 나·지우·하준의 먹은 패 */
  captured: [string[], string[], string[]];
}

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 이 차례를 시작할 때 사람마다 손패 장수와 더미 장수 */
export function countsFor(scene: CountScene): {
  hands: number[];
  deck: number;
} {
  const c = countsOf({
    players: PLAYERS,
    left: scene.hand.length,
    before: scene.before ?? 0,
  });
  return { hands: c.hands, deck: c.deck };
}

/** 보이는 카드가 있는 곳 */
export type Where = "hand" | "floor" | "mine" | "next" | "last";
export const WHERES: readonly Where[] = [
  "hand",
  "floor",
  "mine",
  "next",
  "last",
];

export function cardsAt(scene: CountScene, where: Where): readonly string[] {
  switch (where) {
    case "hand":
      return scene.hand;
    case "floor":
      return scene.floor;
    case "mine":
      return scene.captured[ME];
    case "next":
      return scene.captured[1];
    case "last":
      return scene.captured[2];
  }
}

/** 내 자리에서 보이는 카드 모두 */
export const visibleOf = (scene: CountScene) =>
  WHERES.flatMap((w) => cardsAt(scene, w));

/**
 * 그림에 없는 카드를 채운 판: 남의 손패, 더미.
 * 남은 카드를 돌아가며 나눠 한 손에 같은 달이 몰리지 않게 한다
 */
export function countDeal(scene: CountScene): {
  hands: string[][];
  deck: string[];
  /** 채우고 남거나 모자란 카드 수(실제 판이면 0) */
  extra: number;
} {
  const seen = new Set(visibleOf(scene));
  const unseen = ALL_IDS.filter((id) => !seen.has(id));
  const counts = countsFor(scene);
  const room = [...OTHERS.map((s) => counts.hands[s] ?? 0), counts.deck];
  const buckets: string[][] = room.map(() => []);
  let at = 0;
  let left = 0;
  for (const id of unseen) {
    let placed = false;
    for (let k = 0; k < buckets.length; k++) {
      const b = (at + k) % buckets.length;
      if ((buckets[b] as string[]).length < (room[b] ?? 0)) {
        (buckets[b] as string[]).push(id);
        at = b + 1;
        placed = true;
        break;
      }
    }
    if (!placed) left++;
  }
  const missing = room.reduce(
    (n, r, i) => n + r - (buckets[i] as string[]).length,
    0,
  );
  return {
    hands: [[...scene.hand], buckets[0] as string[], buckets[1] as string[]],
    deck: buckets[2] as string[],
    extra: left + missing,
  };
}

/** 엔진에 넣을 판 상태(내 차례, 사이트 기본 규칙 셋이서 한 판) */
export function countState(scene: CountScene): MinhwatuState {
  const deal = countDeal(scene);
  return createMinhwatuScenario({
    rules: { ...STANDARD_RULES, players: PLAYERS, rounds: 1 },
    hands: deal.hands,
    floor: scene.floor,
    deck: deal.deck,
    captured: scene.captured.map((c) => [...c]),
  });
}

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 민화투 단원이 가르치는 개념(공용 `count-core.ts`의 개념 가운데 일부)
 * 남은 패 세기(M9): hand · floor · theirs(남 두 사람의 먹은 패도 보이는 카드)
 * 확률(M10): unseen-hands(못 본 카드는 남의 손패까지 센다. 못 본 카드 장수와 뒤집을 카드 확률의 분모)
 *   · at-least-one(하나라도 쥐었을 확률은 100%에서 뺀다) · all-hands(두 사람을 물으면 두 사람 손패를 한 묶음으로 본다)
 */
export type MinhwatuCountConcept = Extract<
  CountConcept,
  "hand" | "floor" | "theirs" | "unseen-hands" | "at-least-one" | "all-hands"
>;
export const LEFT_CONCEPTS: readonly MinhwatuCountConcept[] = [
  "hand",
  "floor",
  "theirs",
];
export const ODDS_CONCEPTS: readonly MinhwatuCountConcept[] = [
  "unseen-hands",
  "at-least-one",
  "all-hands",
];
export const COUNT_CONCEPTS: readonly MinhwatuCountConcept[] = [
  ...LEFT_CONCEPTS,
  ...ODDS_CONCEPTS,
];

const CONCEPT_OF: Partial<Record<Where, CountConcept>> = {
  hand: "hand",
  floor: "floor",
  next: "theirs",
  last: "theirs",
};

/** 공용 셈에 넘기는 장면: 보이는 곳마다 카드, 남마다 손패, 더미. `drop`의 곳은 보이는 카드로 치지 않는다 */
export function countTable(
  scene: CountScene,
  drop: readonly Where[] = [],
): CountTable {
  const counts = countsFor(scene);
  return {
    places: WHERES.filter((w) => !drop.includes(w)).map((w) => {
      const concept = CONCEPT_OF[w];
      return { cards: cardsAt(scene, w), ...(concept ? { concept } : {}) };
    }),
    others: OTHERS.map((s) => ({ hand: counts.hands[s] ?? 0, revealed: 0 })),
    deck: counts.deck,
  };
}

export const countWith = (scene: CountScene, knows: Knows) =>
  countCore(countTable(scene), knows);

/* ───────────────────────── 문제 ───────────────────────── */

/**
 * 묻는 것
 * - left: 못 본 ○월 카드 장수 · leftPoints: 못 본 ○월 카드의 카드 점수 합
 * - unseen: 못 본 카드 장수(다음 뒤집을 카드가 될 수 있는 카드, 달을 묻지 않는다) · flip: 다음 뒤집을 카드가 ○월일 확률
 * - heldNext: 다음 차례 사람(지우)이 ○월을 하나라도 쥐었을 확률
 * - noneAny: 남 두 사람 모두 ○월을 하나도 쥐지 않았을 확률 · heldAny: 두 사람 가운데 누구라도 하나라도 쥐었을 확률
 */
export type Asked =
  | "left"
  | "leftPoints"
  | "unseen"
  | "flip"
  | "heldNext"
  | "noneAny"
  | "heldAny";

export interface CountQuiz {
  concept: MinhwatuCountConcept;
  scene: CountScene;
  asked: Asked;
  /** 묻는 달(못 본 카드 장수는 달을 묻지 않는다) */
  month?: Month;
}

/** 문제가 묻는 달 */
export function monthAsked(q: Pick<CountQuiz, "asked" | "month">): Month {
  if (q.month === undefined) throw new Error(`묻는 달이 없다: ${q.asked}`);
  return q.month;
}

const PROBABILITY: ReadonlySet<Asked> = new Set([
  "flip",
  "heldNext",
  "noneAny",
  "heldAny",
]);
export const isProbability = (asked: Asked) => PROBABILITY.has(asked);

/** 그 셈으로 센 값(정확한 수). `v`는 아는 셈으로 센 장면 */
function askedValue(
  q: Pick<CountQuiz, "asked" | "month">,
  v: ReturnType<typeof countCore>,
): number {
  // 못 본 카드로 센 장수: 모든 개념을 알면 못 본 카드 장수(`unseen`)와 같고, 남의 손패를 빼먹으면 더미 장수가 된다
  if (q.asked === "unseen") return v.unseenCounted;
  const m = monthAsked(q);
  switch (q.asked) {
    case "left":
      return v.left(m);
    case "leftPoints":
      return sumPoints(v.unseenOf(m));
    case "flip":
      return v.flip(m);
    case "heldNext":
      return v.held(m, false);
    case "noneAny":
      return v.none(m, true);
    case "heldAny":
      return v.held(m, true);
  }
}

/** 아는 셈으로 낸 값 */
export const valueWith = (q: CountQuiz, knows: Knows): number =>
  askedValue(q, countWith(q.scene, knows));

/** 값을 보기 글로 */
export function optionOf(asked: Asked, value: number): string {
  if (asked === "left" || asked === "unseen") return `${value}장`;
  if (asked === "leftPoints") return `${value}점`;
  return percent(value);
}

/** 고스톱처럼 피를 장수로 세는 셈: 피 1점, 쌍피 2점, 나머지는 민화투 점수 */
const piAsOne = (id: string) => {
  const c = cardOf(id);
  return c.kind === "pi" ? (c.piValue ?? 1) : cardPoints(id);
};

/**
 * 이름 붙은 틀린 셈. 보기의 오답은 이 셈들이 낸 값뿐이다(정답과 같은 값은 보기에 따로 두지 않는다)
 * - 개념 하나만 모르는 셈(`concept`): 그 개념 대신 흔히 하는 셈(공용 `count-core.ts`)
 * - 흔히 하는 틀린 셈: 묻는 것을 바꿔 읽거나 단원 밖의 셈 버릇
 */
export interface WrongCalc {
  id: string;
  /** 풀이·시험에 쓰는 이름 */
  name: string;
  concept?: MinhwatuCountConcept;
  /** 이 셈이 낸 값. 이 물음에 쓰지 않는 셈이면 null */
  value: (q: CountQuiz) => number | null;
}

const onlyFor =
  (asked: readonly Asked[], f: (q: CountQuiz) => number) =>
  (q: CountQuiz): number | null =>
    asked.includes(q.asked) ? f(q) : null;

const conceptCalc = (
  concept: MinhwatuCountConcept,
  name: string,
  asked: readonly Asked[],
): WrongCalc => ({
  id: concept,
  name,
  concept,
  value: onlyFor(asked, (q) => valueWith(q, knowingWithout(concept))),
});

const COUNTING: readonly Asked[] = ["left", "leftPoints"];

export const WRONG_CALCS: readonly WrongCalc[] = [
  conceptCalc("hand", "내 손패를 빼지 않음", COUNTING),
  conceptCalc("floor", "바닥을 빼지 않음", COUNTING),
  conceptCalc("theirs", "남의 먹은 패를 빼지 않음", COUNTING),
  {
    id: "mine",
    name: "내 먹은 패를 빼지 않음",
    value: onlyFor(COUNTING, (q) =>
      askedValue(q, countCore(countTable(q.scene, ["mine"]), FULL)),
    ),
  },
  {
    id: "seen",
    name: "못 본 카드 대신 보이는 그 달 카드를 셈",
    value: onlyFor(COUNTING, (q) => {
      const m = monthAsked(q);
      const all = ALL_IDS.filter((id) => monthOf(id) === m);
      const left = new Set(countWith(q.scene, FULL).unseenOf(m));
      const seen = all.filter((id) => !left.has(id));
      return q.asked === "left" ? seen.length : sumPoints(seen);
    }),
  },
  {
    id: "count",
    name: "점수 대신 장수를 셈",
    value: onlyFor(["leftPoints"], (q) =>
      countWith(q.scene, FULL).left(monthAsked(q)),
    ),
  },
  {
    id: "pi-one",
    name: "피를 고스톱처럼 1점(쌍피 2점)으로 셈",
    value: onlyFor(["leftPoints"], (q) =>
      countWith(q.scene, FULL)
        .unseenOf(monthAsked(q))
        .reduce((n, id) => n + piAsOne(id), 0),
    ),
  },
  conceptCalc("unseen-hands", "못 본 카드를 더미만으로 셈", ["unseen", "flip"]),
  {
    id: "visible",
    name: "못 본 카드 대신 보이는 카드 장수를 셈",
    value: onlyFor(["unseen"], (q) => countWith(q.scene, FULL).seen.length),
  },
  {
    id: "twelve",
    name: "달이 열둘이라 열둘 가운데 하나로 봄",
    value: onlyFor(["flip"], (q) => valueWith(q, knowingWithout("flip-ratio"))),
  },
  {
    id: "next-deck",
    name: "못 본 카드를 다음 차례 한 사람 손패와 더미만으로 셈",
    value: onlyFor(["unseen", "flip"], (q) => {
      const c = countsFor(q.scene);
      const base = (c.hands[OTHERS[0]] ?? 0) + c.deck;
      return q.asked === "unseen"
        ? base
        : countWith(q.scene, FULL).left(monthAsked(q)) / base;
    }),
  },
  {
    id: "whole",
    name: "화투 전체 장수로 나눔",
    value: onlyFor(
      ["flip"],
      (q) => countWith(q.scene, FULL).left(monthAsked(q)) / DECK_SIZE,
    ),
  },
  conceptCalc("at-least-one", "카드마다의 확률을 더함", [
    "heldNext",
    "heldAny",
  ]),
  conceptCalc("all-hands", "다음 차례 한 사람 손패만 봄", [
    "noneAny",
    "heldAny",
  ]),
  {
    id: "replace",
    name: "같은 분수를 거듭 곱함",
    value: onlyFor(["heldNext", "noneAny", "heldAny"], (q) =>
      valueWith(q, knowingWithout("no-replace")),
    ),
  },
  {
    id: "both",
    name: "두 사람 손패를 모두 셈",
    value: onlyFor(["heldNext"], (q) =>
      countWith(q.scene, FULL).held(monthAsked(q), true),
    ),
  },
  {
    id: "flipped",
    name: "반대쪽 확률을 답함",
    value: onlyFor(
      ["heldNext", "noneAny", "heldAny"],
      (q) => 1 - valueWith(q, FULL),
    ),
  },
];

/** 보기 하나: 글, 값, 그 값을 낸 셈 이름(정답이면 빈 목록이 아니라 「정답」 하나) */
export interface CountOption {
  text: string;
  value: number;
  calcs: string[];
}

/** 보기: 정답과 틀린 셈이 낸 값. 같은 글은 하나로 합치고, 작은 값부터 */
export function countOptionsOf(q: CountQuiz): CountOption[] {
  const out = new Map<string, CountOption>();
  const add = (value: number, calc: string) => {
    const text = optionOf(q.asked, value);
    const o = out.get(text);
    if (o) o.calcs.push(calc);
    else out.set(text, { text, value, calcs: [calc] });
  };
  add(valueWith(q, FULL), "정답");
  for (const w of WRONG_CALCS) {
    const v = w.value(q);
    if (v !== null) add(v, w.id);
  }
  return [...out.values()].sort((a, b) => a.value - b.value);
}

/** 판정: 그 앎으로 센 값이 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const countFits = (q: CountQuiz, option: string, knows: Knows) =>
  optionOf(q.asked, valueWith(q, knows)) === option;

export function fittingOptions(
  q: CountQuiz,
  options: readonly string[],
  knows: Knows,
): number[] {
  return options.flatMap((o, i) => (countFits(q, o, knows) ? [i] : []));
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 규칙 글의 숫자. 값은 카드 자료·엔진으로 센다
 * - total: 화투 카드 장수 · perMonth: 한 달 카드 장수 · hands: 셋이서 처음 나누는 손패 장수 · floor: 처음 까는 바닥 장수
 * - kind: 종류 하나의 카드 점수(엔진 `cardPoints`) · certain·never·hundred: 100%, 0%, %로 적을 때 곱하는 수
 */
export type RuleFact =
  | {
      kind: "total" | "perMonth" | "certain" | "never" | "hundred";
      shown: string;
    }
  | { kind: "kind"; card: string; shown: string };

/**
 * 문제 글의 숫자. 값은 장면에서 센다(시험이 엔진 화면·컴퓨터의 못 본 카드 셈으로 다시 센다)
 * - month: 묻는 달 · seen: ○월 카드가 그곳에 보이는 장수 · left: 못 본 ○월 장수 · unseen: 못 본 카드 장수
 * - hand: 그 사람 손패 장수 · deck: 더미 장수 · hidden: 남 손패 장수(한 사람 또는 둘)
 * - leftKind: 못 본 ○월 카드 가운데 그 종류 장수 · leftPoints: 못 본 ○월 카드 점수 합
 * - fraction: 못 본 ○월 ÷ 못 본 카드 · chain: 하나도 쥐지 않았을 확률을 이루는 분수들 · percent: 확률(반올림)
 */
export type QuizFact =
  | { kind: "month"; month: Month; shown: string }
  | {
      kind: "seen";
      scene: CountScene;
      month: Month;
      where: Where;
      shown: string;
    }
  | {
      kind: "left" | "fraction";
      scene: CountScene;
      month: Month;
      shown: string;
    }
  | { kind: "unseen" | "deck"; scene: CountScene; shown: string }
  | { kind: "hand"; scene: CountScene; seat: number; shown: string }
  | { kind: "hidden"; scene: CountScene; all: boolean; shown: string }
  | {
      kind: "leftKind";
      scene: CountScene;
      month: Month;
      card: string;
      shown: string;
    }
  | { kind: "leftPoints"; scene: CountScene; month: Month; shown: string }
  | {
      kind: "chain";
      scene: CountScene;
      month: Month;
      all: boolean;
      shown: string;
    }
  | {
      kind: "percent";
      scene: CountScene;
      month: Month;
      asked: "flip" | "heldNext" | "noneAny" | "heldAny" | "noneNext";
      shown: string;
    };

export type CountFact = RuleFact | QuizFact;

/** 근거 항목을 글에 넣는 꼴: 값을 굵게 */
export const toldCount = (fact: CountFact) => `**${fact.shown}**`;

const full = (scene: CountScene) => countWith(scene, FULL);

export const ruleFact = {
  total: (): RuleFact => ({ kind: "total", shown: `${DECK_SIZE}장` }),
  perMonth: (): RuleFact => ({ kind: "perMonth", shown: `${PER_MONTH}장` }),
  kind: (card: string): RuleFact => ({
    kind: "kind",
    card,
    shown: `${cardPoints(card)}점`,
  }),
  certain: (): RuleFact => ({ kind: "certain", shown: percent(1) }),
  hundred: (): RuleFact => ({
    kind: "hundred",
    shown: percent(1).replace("%", ""),
  }),
  never: (): RuleFact => ({ kind: "never", shown: percent(0) }),
};

/** 남 손패 확률 셈의 값(`noneNext`는 다음 차례 한 사람이 하나도 쥐지 않았을 확률) */
function probabilityOf(
  scene: CountScene,
  month: Month,
  asked: "flip" | "heldNext" | "noneAny" | "heldAny" | "noneNext",
): number {
  const v = full(scene);
  switch (asked) {
    case "flip":
      return v.flip(month);
    case "heldNext":
      return v.held(month, false);
    case "noneNext":
      return v.none(month, false);
    case "noneAny":
      return v.none(month, true);
    case "heldAny":
      return v.held(month, true);
  }
}

export const quizFact = {
  month: (month: Month): QuizFact => ({
    kind: "month",
    month,
    shown: `${month}월`,
  }),
  seen: (scene: CountScene, month: Month, where: Where): QuizFact => ({
    kind: "seen",
    scene,
    month,
    where,
    shown: `${cardsAt(scene, where).filter((id) => monthOf(id) === month).length}장`,
  }),
  left: (scene: CountScene, month: Month): QuizFact => ({
    kind: "left",
    scene,
    month,
    shown: `${full(scene).left(month)}장`,
  }),
  unseen: (scene: CountScene): QuizFact => ({
    kind: "unseen",
    scene,
    shown: `${full(scene).unseen}장`,
  }),
  deck: (scene: CountScene): QuizFact => ({
    kind: "deck",
    scene,
    shown: `${countsFor(scene).deck}장`,
  }),
  hand: (scene: CountScene, seat: number): QuizFact => ({
    kind: "hand",
    scene,
    seat,
    shown: `${countsFor(scene).hands[seat] ?? 0}장`,
  }),
  hidden: (scene: CountScene, all: boolean): QuizFact => ({
    kind: "hidden",
    scene,
    all,
    shown: `${full(scene).hidden(all)}장`,
  }),
  leftKind: (scene: CountScene, month: Month, card: string): QuizFact => ({
    kind: "leftKind",
    scene,
    month,
    card,
    shown: `${
      full(scene)
        .unseenOf(month)
        .filter((id) => cardOf(id).kind === cardOf(card).kind).length
    }장`,
  }),
  leftPoints: (scene: CountScene, month: Month): QuizFact => ({
    kind: "leftPoints",
    scene,
    month,
    shown: `${sumPoints(full(scene).unseenOf(month))}점`,
  }),
  fraction: (scene: CountScene, month: Month): QuizFact => {
    const v = full(scene);
    return {
      kind: "fraction",
      scene,
      month,
      shown: `${v.left(month)}/${v.unseenCounted}`,
    };
  },
  chain: (scene: CountScene, month: Month, all: boolean): QuizFact => {
    const v = full(scene);
    return {
      kind: "chain",
      scene,
      month,
      all,
      shown: chainOf(v.unseen, v.left(month), v.hidden(all))
        .map(([a, b]) => `${a}/${b}`)
        .join(" × "),
    };
  },
  percent: (
    scene: CountScene,
    month: Month,
    asked: "flip" | "heldNext" | "noneAny" | "heldAny" | "noneNext",
  ): QuizFact => ({
    kind: "percent",
    scene,
    month,
    asked,
    shown: percent(probabilityOf(scene, month, asked)),
  }),
};

export { probabilityOf, seatName };
