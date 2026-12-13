/*
 * 고스톱 「남은 패 세기·확률」 문제(docs/60-curriculum-gostop.md 4절 ⑤, G10·G11)의 판정과 글 속 숫자.
 *
 * - 문제 장면(`CountScene`)은 맞고에서 내 차례를 시작할 때 내 자리에서 보이는 것이다: 내 손패, 바닥, 두 사람의 먹은 패,
 *   상대가 흔들어 보인 카드. 상대 손패 장수와 더미 장수는 판의 어디쯤인지(내 손패 장수, 이번 바퀴에 상대가 먼저 냈는지)로 정한다.
 *   그림에 없는 카드(상대 손패의 나머지, 더미)는 시험이 남은 카드로 채워(`countDeal`) 실제 판에서 나올 수 있는지 본다.
 * - 확률은 보이는 정보만으로 정확히 센다. 상대가 낸 수에서 얻는 짐작은 넣지 않고, 못 본 카드는 상대 손패(흔들어 보인 카드를 뺀
 *   자리)와 더미에 고르게 섞여 있다고 본다. 이 가정은 단원 글에 밝힌다. 표본으로 어림하지 않는다.
 * - 셈은 화투 공용 `hwatu/learn/count-core.ts`가 한다(민화투 「남은 패 세기·확률」과 같은 셈). 이 파일은 맞고 장면을 공용 셈에 넘긴다.
 * - 문제마다 가르치는 개념(`CountConcept`)을 적는다. 판정 `countWith`는 「아는 개념 묶음」으로 센다. 모든 개념을 알면 정확한 셈이고,
 *   시험(count-lessons.test.ts)이 엔진 화면(`viewOf`)과 컴퓨터의 못 본 카드 셈(`tableOf`·`unseenOfMonth`)으로, 확률은 못 본 카드를
 *   하나씩 늘어놓고 세는 셈으로 다시 본다. 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * - 보기는 정답과 이름 붙은 틀린 셈(`WRONG_CALCS`: 그 개념만 모르는 셈과 흔히 하는 틀린 셈)이 낸 값뿐이고, 작은 값부터 둔다
 *   (차례 있는 보기). 값을 지어 채우지 않는다. 민화투 「남은 패 세기·확률」과 같은 틀이다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`CountFact`)이 「대상 이름 + 값」으로 채우고 시험이 다시 센다.
 */
import {
  createGostopScenario,
  type GostopState,
  MATGO_RULES,
  scoreCaptured,
  step,
} from "@game/gostop-engine";
import { HWATU_DECK, type Month, monthOf } from "@game/hwatu";

import {
  type CountConcept as CoreConcept,
  type Knows as CoreKnows,
  type CountTable,
  type CountView,
  chainOf,
  knowingWithout as coreWithout,
  countWith as countCore,
  DECK_SIZE,
  exactPercent,
  FULL,
  MONTHS,
  PER_MONTH,
  percent,
} from "@/hwatu/learn/count-core";

import { DEFAULT_GUKJIN } from "../settings";

import { countsOf } from "./turn-quiz";

/* ───────────────────────── 장면 ───────────────────────── */

export const ME = 0;
export const OPP = 1;

/** 맞고에서 내 차례를 시작할 때 내 자리에서 보이는 것 */
export interface CountScene {
  /** 내 손패(장수가 판의 어디쯤인지를 정한다) */
  hand: string[];
  /** 이번 바퀴에 상대가 나보다 먼저 냈는가(그러면 상대 손패가 한 장 적다) */
  before?: 0 | 1;
  floor: string[];
  /** 나·상대의 먹은 패 */
  captured: [string[], string[]];
  /** 상대가 앞에서 흔들어 보인 카드(지금도 상대 손패에 있다) */
  revealed?: string[];
}

const ALL_IDS = HWATU_DECK.map((c) => c.id);

export { MONTHS };

/** 이 차례를 시작할 때 상대 손패 장수와 더미 장수 */
export function countsFor(scene: CountScene): { opp: number; deck: number } {
  const c = countsOf({
    players: 2,
    left: scene.hand.length,
    before: scene.before ?? 0,
  });
  return { opp: c.hands[OPP] ?? 0, deck: c.deck };
}

/** 보이는 카드가 있는 곳 */
export type Where = "hand" | "floor" | "mine" | "theirs" | "revealed";
export const WHERES: readonly Where[] = [
  "hand",
  "floor",
  "mine",
  "theirs",
  "revealed",
];

export function cardsAt(scene: CountScene, where: Where): readonly string[] {
  switch (where) {
    case "hand":
      return scene.hand;
    case "floor":
      return scene.floor;
    case "mine":
      return scene.captured[ME];
    case "theirs":
      return scene.captured[OPP];
    case "revealed":
      return scene.revealed ?? [];
  }
}

/** 내 자리에서 보이는 카드 모두 */
export const visibleOf = (scene: CountScene) =>
  WHERES.flatMap((w) => cardsAt(scene, w));

/**
 * 그림에 없는 카드를 채운 판: 상대 손패(흔들어 보인 카드 + 남은 카드), 더미.
 * 남은 카드를 상대 손패·더미에 돌아가며 나눠 한 손에 같은 달이 몰리지 않게 한다
 */
export function countDeal(scene: CountScene): {
  opp: string[];
  deck: string[];
  /** 채우고 남거나 모자란 카드 수(실제 판이면 0) */
  extra: number;
} {
  const seen = new Set(visibleOf(scene));
  const unseen = ALL_IDS.filter((id) => !seen.has(id));
  const counts = countsFor(scene);
  const revealed = scene.revealed ?? [];
  const room = [Math.max(0, counts.opp - revealed.length), counts.deck];
  const buckets: string[][] = [[], []];
  let at = 0;
  let left = 0;
  for (const id of unseen) {
    const b = [at, 1 - at].find(
      (x) => (buckets[x] as string[]).length < (room[x] ?? 0),
    );
    if (b === undefined) {
      left++;
      continue;
    }
    (buckets[b] as string[]).push(id);
    at = 1 - b;
  }
  const missing = room.reduce(
    (n, r, i) => n + r - (buckets[i] as string[]).length,
    0,
  );
  return {
    opp: [...revealed, ...(buckets[0] as string[])],
    deck: buckets[1] as string[],
    extra: left + missing,
  };
}

/** 엔진에 넣을 판 상태(내 차례, 상대가 흔들었으면 흔든 기록과 보인 카드) */
export function countState(scene: CountScene): GostopState {
  const deal = countDeal(scene);
  const base = createGostopScenario({
    rules: { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN },
    hands: [[...scene.hand], deal.opp],
    floor: scene.floor,
    deck: deal.deck,
    captured: [[...scene.captured[ME]], [...scene.captured[OPP]]],
  });
  const revealed = scene.revealed ?? [];
  return {
    ...base,
    shakes: [0, revealed.length > 0 ? 1 : 0],
    revealed: [[], [...revealed]],
  };
}

/** 사람마다 먹은 패 점수(기본 설정) */
export const scoreOf = (cards: readonly string[]) =>
  scoreCaptured(cards, DEFAULT_GUKJIN).total;

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 고스톱 단원이 가르치는 개념(공용 `count-core.ts`의 개념 가운데 일부). 셈은 화투 공용 셈이 한다
 * 두 단원 모두: revealed(흔들어 보인 카드. 그 카드는 보이는 카드이고, 상대 손패 가운데 아는 카드다). 공용 셈의 두 개념
 *   「revealed」(보이는 카드로 친다)와 「revealed-hand」(상대 손패 자리를 차지한다)를 하나로 합친 것이라, 모르는 셈은 두 효과를 모두 모른다
 * 남은 패 세기(G10): hand · floor · theirs(상대의 먹은 패도 보이는 카드) · revealed
 * 확률(G11): unseen-hands(못 본 카드는 상대 손패까지 센다. 못 본 카드 장수와 뒤집을 카드 확률의 분모)
 *   · no-replace(하나도 쥐지 않았을 확률은 하나씩 줄어드는 분수를 곱한다) · at-least-one(하나라도 쥐었을 확률은 100%에서 뺀다) · revealed
 * 다음 뒤집을 카드를 열둘 가운데 하나로 보는 셈은 문제의 개념으로 두지 않고 틀린 셈으로만 둔다(뒤집을 카드의 확률은 못 본 카드 장수를
 * 아는지와 늘 함께 갈린다)
 */
export type CountConcept = Extract<
  CoreConcept,
  | "hand"
  | "floor"
  | "theirs"
  | "revealed"
  | "unseen-hands"
  | "no-replace"
  | "at-least-one"
>;

export const LEFT_CONCEPTS: readonly CountConcept[] = [
  "hand",
  "floor",
  "theirs",
  "revealed",
];
export const ODDS_CONCEPTS: readonly CountConcept[] = [
  "unseen-hands",
  "no-replace",
  "at-least-one",
  "revealed",
];
export const COUNT_CONCEPTS: readonly CountConcept[] = [
  ...new Set([...LEFT_CONCEPTS, ...ODDS_CONCEPTS]),
];

export type Knows = CoreKnows;
export { FULL };

/** 그 개념들을 모르는 앎. 「revealed」는 흔들어 보인 카드의 두 효과(보이는 카드, 상대 손패 자리)를 함께 모른다 */
export const knowingWithout = (...missing: CoreConcept[]): Knows =>
  coreWithout(
    ...missing.flatMap((c): CoreConcept[] =>
      c === "revealed" ? ["revealed", "revealed-hand"] : [c],
    ),
  );

const CONCEPT_OF: Partial<Record<Where, CoreConcept>> = {
  hand: "hand",
  floor: "floor",
  theirs: "theirs",
  revealed: "revealed",
};

export { chainOf };

/**
 * 공용 셈에 넘기는 맞고 장면: 보이는 곳마다 카드, 상대 손패(흔들어 보인 카드), 더미.
 * `drop`의 곳은 보이는 카드로 치지 않는다(「내 먹은 패를 빼지 않음」 같은 틀린 셈)
 */
export function countTable(
  scene: CountScene,
  drop: readonly Where[] = [],
): CountTable {
  const counts = countsFor(scene);
  return {
    places: WHERES.filter((w) => !drop.includes(w)).map((w) => {
      const concept = CONCEPT_OF[w];
      return {
        cards: cardsAt(scene, w),
        ...(concept ? { concept } : {}),
      };
    }),
    others: [{ hand: counts.opp, revealed: scene.revealed?.length ?? 0 }],
    deck: counts.deck,
  };
}

/** 아는 셈으로 센 값(남은 상대 한 사람이라 `hidden`·`none`·`held`의 「남 모두」는 상대다) */
export const countWith = (scene: CountScene, knows: Knows): CountView =>
  countCore(countTable(scene), knows);

/* ───────────────────────── 문제 ───────────────────────── */

/**
 * 묻는 것
 * - left: 못 본 ○월 카드 장수 · gwang: 못 본 광 장수 · unseen: 못 본 카드 장수
 * - flip: 다음 뒤집을 카드가 ○월일 확률
 * - held: 상대가 ○월을 하나라도 쥐었을 확률 · none: 하나도 쥐지 않았을 확률
 * - heldFromNone: 하나도 쥐지 않았을 확률을 물음에 알려 주고, 하나라도 쥐었을 확률을 묻는다. 맞고는 상대 손패가 못 본 카드의
 *   3분의 1쯤이라 「하나라도」를 처음부터 셈하게 하면 「하나씩 줄어드는 분수」를 모르는 셈도 늘 값이 달라진다. 알려 준 확률에서
 *   시작하면 「100%에서 뺀다」 하나로만 갈린다
 */
export type Asked =
  | "left"
  | "gwang"
  | "unseen"
  | "flip"
  | "held"
  | "none"
  | "heldFromNone";

/** 광 카드(카드 자료 차례) */
export const GWANG_IDS = HWATU_DECK.filter((c) => c.kind === "gwang").map(
  (c) => c.id,
);
/** 못 본 광 장수 */
export const gwangLeft = (v: Pick<CountView, "seen">) =>
  GWANG_IDS.filter((id) => !v.seen.includes(id)).length;

export { exactPercent, percent };

export interface CountQuiz {
  concept: CountConcept;
  scene: CountScene;
  asked: Asked;
  /** 묻는 달(못 본 카드 장수·광은 달을 묻지 않는다) */
  month?: Month;
}

/** 문제가 묻는 달 */
export function monthAsked(q: Pick<CountQuiz, "asked" | "month">): Month {
  if (q.month === undefined) throw new Error(`묻는 달이 없다: ${q.asked}`);
  return q.month;
}

const PROBABILITY: ReadonlySet<Asked> = new Set([
  "flip",
  "held",
  "none",
  "heldFromNone",
]);
export const isProbability = (asked: Asked) => PROBABILITY.has(asked);

/** 장수를 묻는가 */
export const isCount = (asked: Asked) => !PROBABILITY.has(asked);

/** 그 셈으로 센 값(정확한 수). `v`는 아는 셈으로 센 장면 */
function askedValue(
  q: Pick<CountQuiz, "scene" | "asked" | "month">,
  v: CountView,
): number {
  // 못 본 카드로 센 장수: 모든 개념을 알면 못 본 카드 장수와 같고, 상대 손패를 빼먹으면 더미 장수가 된다
  if (q.asked === "unseen") return v.unseenCounted;
  if (q.asked === "gwang") return gwangLeft(v);
  const m = monthAsked(q);
  switch (q.asked) {
    case "left":
      return v.left(m);
    case "flip":
      return v.flip(m);
    case "held":
    case "heldFromNone":
      return v.held(m);
    case "none":
      return v.none(m);
  }
}

/** 아는 셈으로 낸 값(정확한 수) */
export function valueWith(
  q: Pick<CountQuiz, "scene" | "asked" | "month">,
  knows: Knows,
): number {
  // 알려 준 「하나도 쥐지 않았을 확률」을 100%에서 빼는 셈은 그 확률을 어떻게 셈했는지에 기대지 않는다
  if (q.asked === "heldFromNone" && knows.has("at-least-one"))
    return 1 - countWith(q.scene, FULL).none(monthAsked(q));
  return askedValue(q, countWith(q.scene, knows));
}

/** 값을 보기 글로 */
export function optionOf(asked: Asked, value: number): string {
  return isCount(asked) ? `${value}장` : percent(value);
}

/**
 * 이름 붙은 틀린 셈. 보기의 오답은 이 셈들이 낸 값뿐이다(정답과 같은 값은 보기에 따로 두지 않는다)
 * - 개념 하나만 모르는 셈(`concept`): 그 개념 대신 흔히 하는 셈(공용 `count-core.ts`)
 * - 흔히 하는 틀린 셈: 묻는 것을 바꿔 읽거나 단원 밖의 셈 버릇
 */
export interface WrongCalc {
  id: string;
  /** 풀이·시험에 쓰는 이름 */
  name: string;
  concept?: CountConcept;
  /** 이 셈이 낸 값. 이 물음에 쓰지 않는 셈이면 null */
  value: (q: CountQuiz) => number | null;
}

const onlyFor =
  (asked: readonly Asked[], f: (q: CountQuiz) => number) =>
  (q: CountQuiz): number | null =>
    asked.includes(q.asked) ? f(q) : null;

const conceptCalc = (
  concept: CountConcept,
  name: string,
  asked: readonly Asked[],
): WrongCalc => ({
  id: concept,
  name,
  concept,
  value: onlyFor(asked, (q) => valueWith(q, knowingWithout(concept))),
});

const full = (scene: CountScene) => countWith(scene, FULL);
const FLIPS: readonly Asked[] = ["flip"];
/** 못 본 장수를 세는 물음(그 달, 광) */
const COUNTING: readonly Asked[] = ["left", "gwang"];

/** 세는 카드 묶음의 장수(그 달이면 한 달 장수, 광이면 광 장수) */
const groupSize = (q: CountQuiz) =>
  q.asked === "gwang" ? GWANG_IDS.length : PER_MONTH;

export const WRONG_CALCS: readonly WrongCalc[] = [
  conceptCalc("hand", "내 손패를 빼지 않음", COUNTING),
  conceptCalc("floor", "바닥을 빼지 않음", COUNTING),
  conceptCalc("theirs", "상대 먹은 패를 빼지 않음", [...COUNTING, "unseen"]),
  {
    id: "mine",
    name: "내 먹은 패를 빼지 않음",
    value: onlyFor(COUNTING, (q) =>
      askedValue(q, countCore(countTable(q.scene, ["mine"]), FULL)),
    ),
  },
  conceptCalc("revealed", "흔들어 보인 카드를 모르는 카드로 셈", [
    ...COUNTING,
    "unseen",
    "flip",
    "held",
    "none",
  ]),
  {
    id: "seen",
    name: "못 본 카드 대신 보이는 카드를 셈",
    value: onlyFor(COUNTING, (q) => groupSize(q) - valueWith(q, FULL)),
  },
  {
    id: "nothing",
    name: "보이는 카드를 빼지 않고 모두 셈",
    value: onlyFor(COUNTING, groupSize),
  },
  conceptCalc("unseen-hands", "못 본 카드를 더미만으로 셈", [
    "unseen",
    ...FLIPS,
  ]),
  {
    id: "visible",
    name: "못 본 카드 대신 보이는 카드 장수를 셈",
    value: onlyFor(["unseen"], (q) => full(q.scene).seen.length),
  },
  {
    id: "twelve",
    name: "달이 열둘이라 열둘 가운데 하나로 봄",
    value: onlyFor(FLIPS, (q) => valueWith(q, knowingWithout("flip-ratio"))),
  },
  {
    id: "whole",
    name: "화투 전체 장수로 나눔",
    value: onlyFor(FLIPS, (q) => full(q.scene).left(monthAsked(q)) / DECK_SIZE),
  },
  conceptCalc("no-replace", "같은 분수를 거듭 곱함", ["held", "none"]),
  conceptCalc("at-least-one", "카드마다의 확률을 더함", [
    "held",
    "heldFromNone",
  ]),
  {
    id: "flipped",
    name: "반대쪽 확률을 답함",
    value: onlyFor(
      ["held", "none", "heldFromNone"],
      (q) => 1 - valueWith(q, FULL),
    ),
  },
];

/** 보기 하나: 글, 값, 그 값을 낸 셈(정답이면 「정답」) */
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
 * - total: 화투 카드 장수 · perMonth: 한 달 카드 장수
 * - shakeHeld: 흔들 때 손에 든 같은 달 장수 · shakeShown: 흔들 때 보이는 장수(엔진 장면으로 센다)
 * - certain: 꼭 일어나는 일의 확률 · never: 일어나지 않는 일의 확률 · hundred: 분수를 %로 적을 때 곱하는 수
 * - gwangTotal: 광 장수(카드 자료)
 */
export type RuleFact =
  | {
      kind: "total" | "perMonth" | "shakeHeld" | "shakeShown" | "gwangTotal";
      shown: string;
    }
  | { kind: "certain" | "never" | "hundred"; shown: string };

/**
 * 문제 글의 숫자. 값은 장면에서 센다(시험이 엔진 화면·늘어놓고 세기로 다시 센다)
 * - month: 묻는 달 · seen: ○월 카드가 그곳에 보이는 장수 · place: 그곳에 보이는 카드 장수
 * - gwangSeen: 그곳에 보이는 광 장수 · gwangLeft: 못 본 광 장수
 * - left: 못 본 ○월 장수 · unseen: 못 본 카드 장수 · opp: 상대 손패 장수 · revealedCount: 흔들어 보인 장수
 * - hidden: 상대 손패 가운데 모르는 장수 · deck: 더미 장수
 * - fraction: 못 본 ○월 ÷ 못 본 카드 · chain: 하나도 쥐지 않았을 확률을 이루는 분수들
 * - percent: 묻는 확률(반올림)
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
      kind: "place" | "gwangSeen";
      scene: CountScene;
      where: Where;
      shown: string;
    }
  | { kind: "left"; scene: CountScene; month: Month; shown: string }
  | {
      kind:
        | "unseen"
        | "opp"
        | "revealedCount"
        | "hidden"
        | "deck"
        | "gwangLeft";
      scene: CountScene;
      shown: string;
    }
  | {
      kind: "fraction" | "chain";
      scene: CountScene;
      month: Month;
      shown: string;
    }
  | {
      kind: "percent";
      scene: CountScene;
      month: Month;
      asked: "flip" | "held" | "none";
      shown: string;
    };

export type CountFact = RuleFact | QuizFact;

/** 근거 항목을 글에 넣는 꼴: 값을 굵게 */
export const toldCount = (fact: CountFact) => `**${fact.shown}**`;

/** 흔들기를 엔진에 물어본다: 같은 달 `n`장을 들고 흔들 수 있는지, 흔든 뒤 보이는 카드 */
function shakeProbe(n: number): string[] | null {
  const s = createGostopScenario({
    rules: MATGO_RULES,
    hands: [
      ["01g", "01r", "01p", "01q"].slice(0, n).concat(["05p"]),
      ["10q", "11q"],
    ],
    floor: ["07p", "09p"],
    deck: ["12a", "12r"],
  });
  const r = step(s, ME, { type: "play", card: "01g", shake: true });
  return r.ok ? (r.state.revealed[ME] ?? []) : null;
}

function shakeHeld(): number {
  for (let n = 1; n <= 4; n++) if (shakeProbe(n)) return n;
  throw new Error("엔진이 흔들기를 받지 않는다");
}

export const ruleFact = {
  total: (): RuleFact => ({ kind: "total", shown: `${ALL_IDS.length}장` }),
  perMonth: (): RuleFact => ({
    kind: "perMonth",
    shown: `${ALL_IDS.length / MONTHS.length}장`,
  }),
  shakeHeld: (): RuleFact => ({
    kind: "shakeHeld",
    shown: `${shakeHeld()}장`,
  }),
  shakeShown: (): RuleFact => ({
    kind: "shakeShown",
    shown: `${shakeProbe(shakeHeld())?.length}장`,
  }),
  certain: (): RuleFact => ({ kind: "certain", shown: percent(1) }),
  /** 분수를 %로 적을 때 곱하는 수(`percent`가 쓰는 배율) */
  hundred: (): RuleFact => ({
    kind: "hundred",
    shown: percent(1).replace("%", ""),
  }),
  never: (): RuleFact => ({ kind: "never", shown: percent(0) }),
  gwangTotal: (): RuleFact => ({
    kind: "gwangTotal",
    shown: `${GWANG_IDS.length}장`,
  }),
};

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
  place: (scene: CountScene, where: Where): QuizFact => ({
    kind: "place",
    scene,
    where,
    shown: `${cardsAt(scene, where).length}장`,
  }),
  gwangSeen: (scene: CountScene, where: Where): QuizFact => ({
    kind: "gwangSeen",
    scene,
    where,
    shown: `${cardsAt(scene, where).filter((id) => GWANG_IDS.includes(id)).length}장`,
  }),
  gwangLeft: (scene: CountScene): QuizFact => ({
    kind: "gwangLeft",
    scene,
    shown: `${gwangLeft(full(scene))}장`,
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
  opp: (scene: CountScene): QuizFact => ({
    kind: "opp",
    scene,
    shown: `${countsFor(scene).opp}장`,
  }),
  revealedCount: (scene: CountScene): QuizFact => ({
    kind: "revealedCount",
    scene,
    shown: `${scene.revealed?.length ?? 0}장`,
  }),
  hidden: (scene: CountScene): QuizFact => ({
    kind: "hidden",
    scene,
    shown: `${full(scene).hidden(true)}장`,
  }),
  deck: (scene: CountScene): QuizFact => ({
    kind: "deck",
    scene,
    shown: `${countsFor(scene).deck}장`,
  }),
  fraction: (scene: CountScene, month: Month): QuizFact => {
    const v = full(scene);
    return {
      kind: "fraction",
      scene,
      month,
      shown: `${v.left(month)}/${v.unseen}`,
    };
  },
  chain: (scene: CountScene, month: Month): QuizFact => {
    const v = full(scene);
    return {
      kind: "chain",
      scene,
      month,
      shown: chainOf(v.unseen, v.left(month), v.hidden(true))
        .map(([a, b]) => `${a}/${b}`)
        .join(" × "),
    };
  },
  percent: (
    scene: CountScene,
    month: Month,
    asked: "flip" | "held" | "none",
  ): QuizFact => ({
    kind: "percent",
    scene,
    month,
    asked,
    shown: percent(full(scene)[asked](month)),
  }),
};
