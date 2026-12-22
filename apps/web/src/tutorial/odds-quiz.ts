/*
 * 마이티 중급 3 「확률」 문제의 셈(docs/60-curriculum-mighty.md 중급 3). 못 본 카드가 어느 자리에 있을지를 자리 수로 셈한다. 이 파일의
 * 「자리」는 단원 글의 「칸」이다(간 단원이 「자리」를 앉은 차례로 써서 글에서는 가른다).
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 셈이 낸 값뿐이다.
 *
 * 규칙으로 확실히 아는 것(손 장수, 묻은 카드, 따라 내지 않은 무늬)만 넣고, 다른 사람이 왜 그 카드를 냈는지는 넣지 않는다.
 * 없는 무늬는 한 무늬까지만 셈한다. 두 무늬가 얽힌 판을 문제로 쓰면 정답을 따로 세는 시험이 다르다고 알린다.
 */
import {
  type Card,
  fullDeck,
  rankPower,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import {
  anyIn,
  NEVER,
  noneIn,
  not,
  type Odds,
  odds,
  oddsValue,
  percentText,
  plus,
  splitAs,
  splitShape,
  times,
} from "./card-odds";
import { ME, type RecordScene } from "./mighty-record";
import { inSuit } from "./trick-record";
import { missesIn, seenIn } from "./void-quiz";

/**
 * 가르치는 개념
 * - size: 사람마다 남은 장수가 다르면 확률도 다르다(늘 넷 중 하나가 아니다)
 * - buried: 주공이 아니면 묻은 3장도 못 본 카드가 있을 자리다
 * - three: 바닥은 한 장이 아니라 세 자리다
 * - any: 여럿 가운데 하나라도 있을 확률은 더하지 않고, 하나도 없을 확률을 뺀다
 * - next: 앞 카드가 자리를 하나 차지하면 다음 카드가 갈 자리가 줄어든다
 * - who: 누구든 상관없으면 사람마다의 확률을 모두 더한다
 * - which: 세 장이 두 장과 한 장으로 갈릴 때 어느 카드가 따로 떨어지는지도 세 가지다
 * - void: 그 무늬가 없는 사람의 자리는 뺀다
 * - filled: 한 무늬가 없는 사람의 손은 다른 무늬로 차 있다
 * - ruff: 기루다가 있어도 그 무늬가 없어야 간을 친다
 * - one: 카드 한 장이 누구에게 있는지는 그 무늬가 몇 장 남았는지와 상관없다
 */
export const ODDS_CONCEPTS = [
  "size",
  "buried",
  "three",
  "any",
  "next",
  "who",
  "which",
  "void",
  "filled",
  "ruff",
  "one",
] as const;
export type OddsConcept = (typeof ODDS_CONCEPTS)[number];
export type Knows = ReadonlySet<OddsConcept>;
export const FULL: Knows = new Set(ODDS_CONCEPTS);
/** 그 개념만 모르는 앎. 물음이 알려 준 앞 개념(`tells`)은 누구나 안다 */
export const without = (
  c: OddsConcept,
  tells: readonly OddsConcept[] = [],
): Knows => new Set(ODDS_CONCEPTS.filter((x) => x !== c || tells.includes(x)));

/**
 * 묻는 것
 * - seat: 그 카드가 그 사람에게 있을 확률 · kitty: 공약을 부르기 전, 바닥에 그 카드들이 하나라도 있을 확률
 * - apart: 모두 서로 다른 사람에게 · together: 모두 한 사람에게 · pair: 세 장이 두 장과 한 장으로
 * - ruff: 내 카드 가운데 누군가 간을 칠 수 있을 확률이 가장 낮은 것
 * - pass: 내 카드 가운데 그 사람에게 그 무늬의 탑이 있을 확률이 가장 높은 것
 */
export type ShareAsked =
  | { kind: "seat"; card: Card; seat: number }
  | { kind: "kitty"; cards: readonly Card[] }
  | { kind: "apart" | "together" | "pair"; cards: readonly Card[] };
export type CompareAsked =
  | { kind: "ruff"; cards: readonly Card[] }
  | { kind: "pass"; cards: readonly Card[]; seat: number };
export type OddsAsked = ShareAsked | CompareAsked;

export const isCompare = (asked: OddsAsked): asked is CompareAsked =>
  asked.kind === "ruff" || asked.kind === "pass";

/** 판을 시작할 때 한 사람의 손 */
export const HAND = 10;
export const KITTY = 3;

/** 내 자리에서 본 못 본 카드의 자리 */
export interface Layout {
  /** 나를 뺀 사람마다 자리 번호와 남은 장수 */
  seats: readonly { seat: number; size: number }[];
  /** 내가 모르는 엎어 둔 카드(공약 전의 바닥, 주공이 아니면 묻은 카드) */
  faceDown: number;
  unseen: readonly Card[];
  /** 그 무늬가 없는 것이 확실한 사람들. 못 본 카드가 있는 무늬만 */
  voids: readonly { seat: number; suit: Suit }[];
}

export function layoutOf(scene: RecordScene): Layout {
  const { record } = scene;
  const seen = new Set(seenIn(scene));
  const unseen = fullDeck().filter((c) => !seen.has(c));
  const voids = missesIn(scene).filter(
    (m) => m.seat !== ME && inSuit(unseen, m.suit).length > 0,
  );
  const key = (v: { seat: number; suit: Suit }) => `${v.seat}${v.suit}`;
  return {
    seats: record.seats.flatMap((_, seat) => {
      if (seat === ME) return [];
      const played = record.tricks.filter((t) =>
        t.plays.some((p) => p.seat === seat),
      ).length;
      return [{ seat, size: HAND - played }];
    }),
    faceDown: record.buried ? 0 : KITTY,
    unseen,
    voids: [...new Map(voids.map((v) => [key(v), v])).values()].map(
      ({ seat, suit }) => ({ seat, suit }),
    ),
  };
}

/** 나눠 주고 아무도 공약을 부르기 전 */
export const dealtLayout = (hand: readonly Card[]): Layout => ({
  seats: [1, 2, 3, 4].map((seat) => ({ seat, size: HAND })),
  faceDown: KITTY,
  unseen: fullDeck().filter((c) => !hand.includes(c)),
  voids: [],
});

const total = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);

/** 그 앎으로 본, 그 무늬가 있을 수 있는 사람들 */
export const holdersOf = (l: Layout, suit: Suit | null, knows: Knows = FULL) =>
  l.seats.filter(
    ({ seat }) =>
      !knows.has("void") ||
      !l.voids.some((v) => v.seat === seat && v.suit === suit),
  );

/** 그 카드가 그 사람에게 있을 확률 */
export function seatOdds(
  l: Layout,
  card: Card,
  seat: number,
  knows: Knows = FULL,
): Odds {
  const suit = suitOf(card);
  // 모두 같은 장수를 들고 있으면 장수를 보지 않아도 셈이 같다
  const even = new Set(l.seats.map((p) => p.size)).size === 1;
  const weigh = (size: number) =>
    knows.has("size") || even || size === 0 ? size : 1;
  const down = knows.has("buried") ? weigh(l.faceDown) : 0;
  const slots = (people: Layout["seats"]) =>
    total(people.map((p) => weigh(p.size)));
  const mine = l.seats.find((p) => p.seat === seat);
  const holders = holdersOf(l, suit, knows);
  if (!mine || !holders.includes(mine)) return NEVER;
  const known = knows.has("void") && knows.has("filled") ? l.voids : [];
  const other = known.find((v) => v.suit !== suit);
  if (holders.length < l.seats.length || !other)
    return odds(weigh(mine.size), slots(holders) + down);
  // 다른 무늬가 없는 사람의 자리는 그 무늬가 아닌 카드로만 찬다
  const emptyHanded = l.seats.filter((p) =>
    known.some((v) => v.seat === p.seat && v.suit === other.suit),
  );
  const fits = l.unseen.length - inSuit(l.unseen, other.suit).length;
  if (emptyHanded.includes(mine)) return odds(mine.size, fits);
  const rest = slots(l.seats) + down - slots(emptyHanded);
  return times(not(odds(slots(emptyHanded), fits)), odds(mine.size, rest));
}

/** 찾는 카드들이 갈린 모양 */
function splitOdds(
  l: Layout,
  asked: Extract<ShareAsked, { kind: "apart" | "together" | "pair" }>,
  knows: Knows,
): Odds {
  const n = asked.cards.length;
  const suit = suitOf(asked.cards[0] as Card);
  const piles = holdersOf(l, suit, knows).map((p) => p.size);
  const k = piles.length;
  // 앞 카드가 차지한 자리를 빼지 않는 셈: 카드마다 사람을 따로 고른다
  const free = (ways: number) => odds(ways, k ** n);
  switch (asked.kind) {
    case "apart": {
      const ways = Array.from({ length: n }, (_, i) => k - i);
      return knows.has("next")
        ? splitShape(piles, Array<number>(n).fill(1))
        : free(ways.reduce((a, b) => a * b, 1));
    }
    case "together": {
      const one = knows.has("next") ? splitAs(piles, [n]) : free(1);
      return knows.has("who") ? times(one, odds(k, 1)) : one;
    }
    case "pair": {
      const all = knows.has("next")
        ? splitShape(piles, [n - 1, 1])
        : free(n * k * (k - 1));
      return knows.has("which") ? all : times(all, odds(1, n));
    }
  }
}

function kittyOdds(l: Layout, wanted: number, knows: Knows): number {
  const slots = knows.has("three") ? l.faceDown : 1;
  const all = l.unseen.length;
  if (!knows.has("any")) return (wanted * slots) / all;
  return knows.has("next")
    ? oddsValue(anyIn(slots, all, wanted))
    : 1 - ((all - wanted) / all) ** slots;
}

export function shareValue(
  l: Layout,
  asked: ShareAsked,
  knows: Knows = FULL,
): number {
  switch (asked.kind) {
    case "seat":
      return oddsValue(seatOdds(l, asked.card, asked.seat, knows));
    case "kitty":
      return kittyOdds(l, asked.cards.length, knows);
    default:
      return oddsValue(splitOdds(l, asked, knows));
  }
}

/**
 * 못 본 기루다가 한 장일 때, 그 무늬로 시작하면 누군가 간을 칠 수 있을 확률: 기루다를 쥔 사람에게 그 무늬가 없을 확률.
 * 없는 무늬는 한 사람의 한 무늬까지만 셈한다
 */
export function ruffOdds(l: Layout, suit: Suit, knows: Knows = FULL): Odds {
  const known = knows.has("void") ? l.voids[0] : undefined;
  const many = inSuit(l.unseen, suit).length;
  const gone = known ? inSuit(l.unseen, known.suit).length : 0;
  const all = l.unseen.length;
  /** 없는 무늬의 카드를 놓고 남는 자리. 기루다는 이 가운데 하나에 있다 */
  const open = all - gone;
  return plus(
    ...l.seats.map(({ seat, size }) => {
      if (seat === known?.seat)
        return suit === known.suit
          ? odds(size, open)
          : times(odds(size, open), noneIn(size - 1, open - 1, many));
      const others = all - (known ? sizeOf(l, known.seat) : 0);
      if (suit === known?.suit)
        return times(noneIn(size, others, gone), odds(size, open));
      // 없는 무늬의 카드를 이 사람이 몇 장 쥐었는지로 나눠 더한다
      return plus(
        ...Array.from({ length: Math.min(size - 1, gone) + 1 }, (_, held) =>
          times(
            splitAs([size, others - size], [held, gone - held]),
            odds(size - held, open),
            noneIn(size - held - 1, open - 1, many),
          ),
        ),
      );
    }),
  );
}

const sizeOf = (l: Layout, seat: number) =>
  l.seats.find((p) => p.seat === seat)?.size ?? 0;

/** 그 무늬에서 못 본 가장 높은 카드 */
export const topUnseen = (l: Layout, suit: Suit): Card =>
  [...inSuit(l.unseen, suit)].sort(
    (a, b) => rankPower(b) - rankPower(a),
  )[0] as Card;

/** 견주는 카드마다 그 카드로 시작했을 때의 확률 */
export function compareValues(
  l: Layout,
  asked: CompareAsked,
  knows: Knows = FULL,
): number[] {
  return asked.cards.map((card) => {
    const suit = suitOf(card) as Suit;
    if (asked.kind === "ruff")
      return knows.has("ruff") ? oddsValue(ruffOdds(l, suit, knows)) : 1;
    const held = oddsValue(seatOdds(l, topUnseen(l, suit), asked.seat, knows));
    // 그 무늬가 많이 남았을수록 그 사람에게 탑도 있기 쉽다고 본다
    return knows.has("one") ? held : held * inSuit(l.unseen, suit).length;
  });
}

export const SAME = "어느 쪽이나 같아요";

/** 값이 가장 좋은 카드. 가장 좋은 것이 둘이면 같다고 답한다 */
function bestCard(
  cards: readonly Card[],
  values: readonly number[],
  lowest: boolean,
): string {
  const best = lowest ? Math.min(...values) : Math.max(...values);
  const at = values.flatMap((v, i) => (Math.abs(v - best) < 1e-9 ? [i] : []));
  return at.length === 1 ? cardLabel(cards[at[0] as number] as Card) : SAME;
}

export const compareAnswer = (
  l: Layout,
  asked: CompareAsked,
  knows: Knows = FULL,
) =>
  bestCard(asked.cards, compareValues(l, asked, knows), asked.kind === "ruff");

/* ---------- 이름 붙은 틀린 셈 ---------- */

/** 개념은 알지만 셈이나 물음을 틀리는 값 */
export const SHARE_WRONG: readonly {
  name: string;
  value: (l: Layout, asked: ShareAsked) => number | null;
}[] = [
  {
    name: "있거나 없거나 둘 중 하나라 절반으로 본다",
    value: () => 1 / 2,
  },
  {
    name: "찾는 카드 장수를 못 본 카드 장수로 나누고, 자리가 몇인지 넣지 않는다",
    value: (l, asked) => (asked.kind === "seat" ? 1 / l.unseen.length : null),
  },
  {
    name: "내가 묻은 3장도 못 본 카드로 센다",
    value: (l, asked) =>
      asked.kind === "seat" && l.faceDown === 0
        ? sizeOf(l, asked.seat) / (l.unseen.length + KITTY)
        : null,
  },
  {
    name: "물은 것의 반대쪽 확률을 답한다",
    value: (l, asked) =>
      asked.kind === "seat" ? null : 1 - shareValue(l, asked),
  },
  {
    name: "찾는 카드 가운데 한 장만 센다",
    value: (l, asked) =>
      asked.kind === "kitty"
        ? shareValue(l, { ...asked, cards: asked.cards.slice(0, 1) })
        : null,
  },
  {
    name: "모두 바닥에 있을 확률을 답한다",
    value: (l, asked) =>
      asked.kind === "kitty" && asked.cards.length <= l.faceDown
        ? oddsValue(
            splitAs(
              [l.faceDown, l.unseen.length - l.faceDown],
              [asked.cards.length],
            ),
          )
        : null,
  },
  {
    name: "세 장 가운데 두 장만 따로 있으면 된다고 본다",
    value: (l, asked) =>
      asked.kind === "apart" && asked.cards.length === 3
        ? shareValue(l, { ...asked, cards: asked.cards.slice(1) })
        : null,
  },
  {
    name: "두 장만 한 사람에게 있으면 된다고 본다",
    value: (l, asked) =>
      asked.kind === "together" && asked.cards.length === 3
        ? shareValue(l, { ...asked, cards: asked.cards.slice(1) })
        : null,
  },
];

/** 견주는 문제의 틀린 생각이 고르는 답 */
export const COMPARE_WRONG: readonly {
  name: string;
  answer: (l: Layout, asked: CompareAsked) => string;
}[] = [
  {
    name: "가장 높은 카드로 시작한다",
    answer: (_l, { cards }) => bestCard(cards, cards.map(rankPower), false),
  },
  {
    name: "못 본 카드가 적은 무늬가 안전하거나 탑이 있기 쉽다고 본다",
    answer: (l, { cards }) =>
      bestCard(
        cards,
        cards.map((c) => inSuit(l.unseen, suitOf(c) as Suit).length),
        true,
      ),
  },
  { name: "확률은 무늬와 상관없다고 본다", answer: () => SAME },
];

/* ---------- 보기 ---------- */

/** 정답과 이만큼 떨어지지 않은 값은 어림으로 가를 수 없어 보기로 쓰지 않는다 */
const APART = 0.055;
const apartEnough = (a: number, b: number, gap: number) =>
  Math.abs(a - b) >= gap || Math.max(a, b) >= 1.5 * Math.min(a, b);
const MAX_OPTIONS = 5;

/** 보기에 넣을 값, 작은 것부터. 가르치는 개념을 모르는 셈이 먼저 자리를 얻는다. `leave`는 뺄 틀린 셈의 이름 */
export function shareOptions(
  l: Layout,
  asked: ShareAsked,
  concept: OddsConcept,
  tells: readonly OddsConcept[] = [],
  leave: readonly string[] = [],
): { values: number[]; answer: number } {
  return separateValues(shareValue(l, asked), [
    shareValue(l, asked, without(concept, tells)),
    ...SHARE_WRONG.filter((w) => !leave.includes(w.name)).map((w) =>
      w.value(l, asked),
    ),
    ...ODDS_CONCEPTS.map((c) => shareValue(l, asked, without(c, tells))),
  ]);
}

/** 정답과 틀린 셈의 값 가운데 서로 어림으로 가를 수 있는 것, 작은 것부터. 앞에 적은 틀린 셈이 먼저 자리를 얻는다 */
export function separateValues(
  right: number,
  wrong: readonly (number | null)[],
): { values: number[]; answer: number } {
  const values = [right];
  for (const v of wrong)
    if (
      v !== null &&
      v > 0 &&
      v < 1 &&
      values.length < MAX_OPTIONS &&
      values.every((x, i) => apartEnough(x, v, i === 0 ? APART : APART / 2))
    )
      values.push(v);
  values.sort((a, b) => a - b);
  return { values, answer: values.indexOf(right) };
}

/** 셈한 값과 가장 가까운 보기. 조금 다르게 어림한 사람도 이것을 고른다 */
export const nearestOption = (values: readonly number[], v: number): number =>
  values.reduce(
    (best, x, i) =>
      Math.abs(x - v) < Math.abs((values[best] as number) - v) ? i : best,
    0,
  );

export const shareOptionTexts = (values: readonly number[]) =>
  values.map(percentText);

export const compareOptions = ({ cards }: CompareAsked): string[] => [
  ...cards.map(cardLabel),
  SAME,
];
