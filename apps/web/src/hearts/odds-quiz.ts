/*
 * 하트 중급 3 「확률」 문제의 셈(docs/60-curriculum-hearts.md 중급 3). 못 본 카드가 누구 손에 있을지를 칸 수로 셈한다. 하트에는 엎어 둔
 * 카드가 없어서 칸은 모두 다른 세 사람의 손이다. 분수 셈은 마이티와 함께 `tutorial/card-odds.ts`를 쓴다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 셈이 낸 값뿐이다.
 *
 * 규칙으로 확실히 아는 것(손 장수, 내가 넘긴 카드, 따라 내지 않은 무늬)만 넣고, 다른 사람이 왜 그 카드를 냈거나 넘겼는지는 넣지
 * 않는다. 없는 무늬는 한 무늬까지만 셈한다. 두 무늬가 얽힌 판을 문제로 쓰면 정답을 따로 세는 시험이 다르다고 알린다.
 */
import { QUEEN_OF_SPADES } from "@game/hearts-engine";
import { type Card, rankPower, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import {
  noneIn,
  odds,
  oddsValue,
  plus,
  splitAs,
  splitShape,
  times,
} from "@/tutorial/card-odds";
import { bestCard, SAME, separateValues } from "@/tutorial/odds-options";
import { notIn } from "@/tutorial/record-count";
import { inSuit } from "@/tutorial/trick-record";

import { receiverOf } from "./count-quiz";
import type { HeartsScene } from "./hearts-record";
import { heartLeads, missesIn, OTHERS, seenIn, unseenIn } from "./void-quiz";

/**
 * 가르치는 개념
 * - size: 사람마다 남은 장수가 다르면 확률도 다르다(늘 셋 중 하나가 아니다)
 * - kept: 내가 넘긴 카드가 받은 사람 손에 있으면 그 칸은 이미 찼다
 * - gone: 넘긴 카드라도 이미 나왔으면 빼지 않는다
 * - void: 그 무늬가 없는 사람의 칸은 뺀다
 * - filled: 한 무늬가 없는 사람의 손은 다른 무늬로 차 있다
 * - none: 여럿이 하나도 없을 확률은 한 장의 확률을 더해 빼지 않고, 한 장씩 이어서 곱한다
 * - next: 앞 카드가 칸을 하나 차지하면 다음 카드가 갈 칸이 줄어든다
 * - who: 누구든 상관없으면 사람마다의 확률을 모두 더한다
 * - which: 세 장이 두 장과 한 장으로 갈릴 때 어느 카드가 따로 떨어지는지도 세 가지다
 * - forced: ♠Q를 쥔 사람은 다른 ♠가 하나도 없을 때만 ♠Q를 낼 수밖에 없다
 * - left: 못 본 카드가 많은 무늬일수록 ♠Q를 쥔 사람도 그 무늬가 있기 쉽다
 */
export const ODDS_CONCEPTS = [
  "size",
  "kept",
  "gone",
  "void",
  "filled",
  "none",
  "next",
  "who",
  "which",
  "forced",
  "left",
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
 * - seat: 그 카드가 그 사람에게 있을 확률 · none: 그 카드들이 그 사람에게 하나도 없을 확률
 * - apart: 모두 서로 다른 사람에게 · together: 모두 한 사람에게 · pair: 세 장이 두 장과 한 장으로
 * - forced: 내가 낮은 ♠로 시작했을 때 ♠Q를 쥔 사람이 ♠Q를 낼 수밖에 없을 확률. `cards`는 ♠Q를 뺀 못 본 ♠
 * - dump: 내 카드 가운데, 그 카드로 시작했을 때 누군가 ♠Q를 버릴 수 있을 확률이 가장 낮은 것
 */
export type ShareAsked =
  | { kind: "seat"; card: Card; seat: number }
  | { kind: "none"; cards: readonly Card[]; seat: number }
  | { kind: "forced"; cards: readonly Card[] }
  | { kind: "apart" | "together" | "pair"; cards: readonly Card[] };
export type CompareAsked = { kind: "dump"; cards: readonly Card[] };
export type OddsAsked = ShareAsked | CompareAsked;

export const isCompare = (asked: OddsAsked): asked is CompareAsked =>
  asked.kind === "dump";

const HAND = 13;

/** 내 자리에서 본 못 본 카드의 칸 */
export interface Layout {
  /** 나를 뺀 사람마다 자리 번호와 남은 장수 */
  seats: readonly { seat: number; size: number }[];
  unseen: readonly Card[];
  /** 내가 넘긴 카드를 받은 사람. 안 넘기는 판이면 null */
  receiver: number | null;
  /** 내가 넘긴 카드 모두와, 그 가운데 아직 나오지 않은(받은 사람 손에 있는) 카드 */
  passed: readonly Card[];
  kept: readonly Card[];
  /** 그 무늬가 없는 것이 확실한 사람들. 못 본 카드가 있는 무늬만 */
  voids: readonly { seat: number; suit: Suit }[];
}

export function layoutOf(scene: HeartsScene): Layout {
  const { record } = scene;
  const unseen = unseenIn(scene);
  const passed = record.passed ?? [];
  const known = [
    ...missesIn(scene),
    // 하트가 깨지기 전에 하트로 시작한 사람은 하트만 남았다
    ...heartLeads(scene).flatMap(({ seat, broken }) =>
      broken ? [] : (["C", "D", "S"] as const).map((suit) => ({ seat, suit })),
    ),
  ].filter((v) => inSuit(unseen, v.suit).length > 0);
  return {
    seats: OTHERS.map((seat) => ({
      seat,
      size:
        HAND -
        record.tricks.filter((t) => t.plays.some((p) => p.seat === seat))
          .length,
    })),
    unseen,
    receiver: receiverOf(scene),
    passed,
    kept: notIn(passed, seenIn(scene)),
    voids: [
      ...new Map(
        known.map(({ seat, suit }) => [`${seat}${suit}`, { seat, suit }]),
      ).values(),
    ],
  };
}

const total = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);

interface Pile {
  seat: number;
  /** 무엇이 들었는지 모르는 칸 */
  cells: number;
}

/** 사람마다 무엇이 들었는지 모르는 칸. 내가 넘긴 카드가 차지한 칸은 뺀다 */
export function pilesOf(l: Layout, knows: Knows = FULL): Pile[] {
  const even = Math.round(total(l.seats.map((p) => p.size)) / l.seats.length);
  const filled = !knows.has("kept")
    ? 0
    : knows.has("gone")
      ? l.kept.length
      : l.passed.length;
  return l.seats.map(({ seat, size }) => ({
    seat,
    cells: Math.max(
      0,
      (knows.has("size") ? size : even) - (seat === l.receiver ? filled : 0),
    ),
  }));
}

const lacks = (l: Layout, seat: number, suit: Suit | null, knows: Knows) =>
  knows.has("void") && l.voids.some((v) => v.seat === seat && v.suit === suit);

/** 그 무늬가 있을 수 있는 사람들의 칸 */
export const holdersOf = (l: Layout, suit: Suit | null, knows: Knows = FULL) =>
  pilesOf(l, knows).filter((p) => !lacks(l, p.seat, suit, knows));

const cellsIn = (piles: readonly Pile[]) => total(piles.map((p) => p.cells));

/** 누가 쥐었는지 모르는 못 본 카드 */
export const looseIn = (l: Layout, suit: Suit, knows: Knows = FULL): Card[] =>
  inSuit(l.unseen, suit).filter(
    (c) => !(knows.has("kept") && l.kept.includes(c)),
  );

function seatShare(l: Layout, card: Card, seat: number, knows: Knows): number {
  const suit = suitOf(card);
  const piles = pilesOf(l, knows);
  const holders = holdersOf(l, suit, knows);
  const mine = holders.find((p) => p.seat === seat);
  if (!mine) return 0;
  const other = knows.has("filled")
    ? l.voids.find((v) => v.suit !== suit && lacks(l, v.seat, v.suit, knows))
    : undefined;
  if (holders.length < piles.length || !other)
    return mine.cells / cellsIn(holders);
  // 다른 무늬가 없는 사람의 칸은 그 무늬가 아닌 카드로만 찬다
  const empty = piles.filter((p) => lacks(l, p.seat, other.suit, knows));
  const fits = cellsIn(piles) - looseIn(l, other.suit, knows).length;
  if (empty.some((p) => p.seat === seat)) return mine.cells / fits;
  return (
    ((1 - cellsIn(empty) / fits) * mine.cells) /
    (cellsIn(piles) - cellsIn(empty))
  );
}

/** 찾는 `n`장이 `all`칸 가운데 `mine`칸에 하나도 없을 확률 */
function noneShare(mine: number, all: number, n: number, knows: Knows): number {
  if (!knows.has("none")) return Math.max(0, 1 - (n * mine) / all);
  return knows.has("next")
    ? oddsValue(noneIn(mine, all, n))
    : (1 - mine / all) ** n;
}

/** 찾는 카드들이 갈린 모양 */
function splitShare(
  l: Layout,
  asked: { kind: "apart" | "together" | "pair"; cards: readonly Card[] },
  knows: Knows,
): number {
  const n = asked.cards.length;
  const piles = holdersOf(l, suitOf(asked.cards[0] as Card), knows).map(
    (p) => p.cells,
  );
  const k = piles.length;
  // 앞 카드가 차지한 칸을 빼지 않는 셈: 카드마다 사람을 따로 고른다
  const free = (ways: number) => odds(ways, k ** n);
  switch (asked.kind) {
    case "apart": {
      const ways = Array.from({ length: n }, (_, i) => k - i);
      return oddsValue(
        knows.has("next")
          ? splitShape(piles, Array<number>(n).fill(1))
          : free(ways.reduce((a, b) => a * b, 1)),
      );
    }
    case "together": {
      const each = piles.map((_, i) =>
        knows.has("next")
          ? splitAs(
              piles,
              piles.map((_, j) => (j === i ? n : 0)),
            )
          : free(1),
      );
      return oddsValue(
        knows.has("who") ? plus(...each) : (each[0] ?? odds(0, 1)),
      );
    }
    case "pair": {
      const all = knows.has("next")
        ? splitShape(piles, [n - 1, 1])
        : free(n * k * (k - 1));
      return oddsValue(knows.has("which") ? all : times(all, odds(1, n)));
    }
  }
}

/** ♠Q를 쥔 사람에게 그 `n`장이 하나도 없을 확률. ♠Q가 먼저 한 칸을 차지한다 */
function queenAlone(l: Layout, n: number, knows: Knows): number {
  const piles = holdersOf(l, "S", knows);
  const all = cellsIn(piles);
  const taken = knows.has("next") ? 1 : 0;
  return total(
    piles
      .filter((p) => p.cells > 0)
      .map(
        ({ cells }) =>
          (cells / all) * noneShare(cells - taken, all - taken, n, knows),
      ),
  );
}

export function shareValue(
  l: Layout,
  asked: ShareAsked,
  knows: Knows = FULL,
): number {
  switch (asked.kind) {
    case "seat":
      return seatShare(l, asked.card, asked.seat, knows);
    case "none": {
      const holders = holdersOf(l, suitOf(asked.cards[0] as Card), knows);
      const mine = holders.find((p) => p.seat === asked.seat)?.cells ?? 0;
      return noneShare(mine, cellsIn(holders), asked.cards.length, knows);
    }
    case "forced": {
      const alone = queenAlone(l, asked.cards.length, knows);
      // ♠가 더 있어야 따라 내다가 ♠Q가 나온다고 본다
      return knows.has("forced") ? alone : 1 - alone;
    }
    default:
      return splitShare(l, asked, knows);
  }
}

/**
 * 그 무늬로 시작했을 때 누군가 ♠Q를 버릴 수 있을 확률: ♠Q를 쥔 사람에게 그 무늬가 없을 확률. 그 무늬의 못 본 카드를 먼저 칸에
 * 놓으면 ♠Q는 남은 칸 가운데 하나에 똑같이 있을 수 있다. 다른 무늬가 없는 사람을 알면 그 다른 무늬의 카드를 나머지 사람이 몇 장씩
 * 쥐었는지로 나눠 더한다
 */
export function dumpShare(l: Layout, suit: Suit, knows: Knows = FULL): number {
  const loose = looseIn(l, suit, knows).length;
  const mustFollow = (seat: number) =>
    knows.has("kept") && seat === l.receiver && inSuit(l.kept, suit).length > 0;
  const shareIn = (piles: readonly Pile[]) => {
    const holders = piles.filter((p) => !lacks(l, p.seat, suit, knows));
    return total(
      piles.map((p) => {
        const queen = p.cells / (cellsIn(piles) - loose);
        if (mustFollow(p.seat)) return 0;
        // 그 무늬가 없는 사람은 ♠Q를 쥐기만 하면 버릴 수 있다
        return holders.includes(p)
          ? queen * oddsValue(noneIn(p.cells, cellsIn(holders), loose))
          : queen;
      }),
    );
  };
  const piles = pilesOf(l, knows);
  const other = l.voids.find(
    (v) => v.suit !== suit && lacks(l, v.seat, v.suit, knows),
  )?.suit;
  if (!other) return shareIn(piles);
  const cells = piles.map((p) =>
    lacks(l, p.seat, other, knows) ? 0 : p.cells,
  );
  return total(
    dealsOf(cells, looseIn(l, other, knows).length).map(
      (held) =>
        oddsValue(splitAs(cells, held)) *
        shareIn(
          piles.map((p, i) => ({ ...p, cells: p.cells - (held[i] ?? 0) })),
        ),
    ),
  );
}

/** `n`장을 칸이 그만큼인 사람들이 몇 장씩 쥐는지의 모든 갈래 */
function dealsOf(cells: readonly number[], n: number): number[][] {
  const [first, ...rest] = cells;
  if (first === undefined) return n === 0 ? [[]] : [];
  return Array.from({ length: Math.min(first, n) + 1 }, (_, held) =>
    dealsOf(rest, n - held).map((tail) => [held, ...tail]),
  ).flat();
}

/** 견주는 카드마다 그 카드로 시작했을 때의 확률 */
export const compareValues = (
  l: Layout,
  asked: CompareAsked,
  knows: Knows = FULL,
): number[] =>
  asked.cards.map((card) =>
    knows.has("left") ? dumpShare(l, suitOf(card) as Suit, knows) : 1,
  );

export const compareAnswer = (
  l: Layout,
  asked: CompareAsked,
  knows: Knows = FULL,
) => bestCard(asked.cards, compareValues(l, asked, knows), true);

/* ---------- 이름 붙은 틀린 셈 ---------- */

/** 문제마다 뺄 수 있게 이름을 따로 둔다. 많이 두면 더해서 100%가 되는 두 보기 가운데 하나로 좁혀진다 */
export const OPPOSITE = "물은 것의 반대쪽 확률을 답한다";
/** 넘긴 카드를 받지 않은 사람을 물으면 이 셈이 정답과 멀어진다. 시험이 그런 문제가 있는지 본다 */
export const KEPT_COUNTED =
  "넘긴 카드를 그 사람 칸에서만 빼고, 못 본 카드에서는 빼지 않는다";

/** 개념은 알지만 셈이나 물음을 틀리는 값 */
export const SHARE_WRONG: readonly {
  name: string;
  value: (l: Layout, asked: ShareAsked) => number | null;
}[] = [
  {
    name: KEPT_COUNTED,
    value: (l, asked) =>
      asked.kind === "seat" && l.kept.length > 0
        ? (pilesOf(l).find((p) => p.seat === asked.seat)?.cells ?? 0) /
          l.unseen.length
        : null,
  },
  {
    name: "사람 수만 보고 셋 중 하나로 본다",
    value: () => 1 / 3,
  },
  {
    name: "있거나 없거나 둘 중 하나라 절반으로 본다",
    value: () => 1 / 2,
  },
  {
    name: "찾는 카드 장수를 못 본 카드 장수로 나누고, 칸이 몇인지 넣지 않는다",
    value: (l, asked) => (asked.kind === "seat" ? 1 / l.unseen.length : null),
  },
  {
    name: OPPOSITE,
    value: (l, asked) => 1 - shareValue(l, asked),
  },
  {
    name: "찾는 카드 가운데 한 장만 셈한다",
    value: (l, asked) =>
      (asked.kind === "none" || asked.kind === "forced") &&
      asked.cards.length > 1
        ? shareValue(l, { ...asked, cards: asked.cards.slice(1) })
        : null,
  },
  {
    name: "세 장 가운데 두 장만 맞으면 된다고 본다",
    value: (l, asked) =>
      (asked.kind === "apart" || asked.kind === "together") &&
      asked.cards.length === 3
        ? shareValue(l, { ...asked, cards: asked.cards.slice(1) })
        : null,
  },
];

/** 아홉 칸에서 두 칸을 고르는 조합 문제의 보기마다 그 값을 낸 셈 */
export const COMBO_CHOICES: readonly { ways: number; from: string }[] = [
  { ways: 8, from: "한 장의 칸을 정해 두고 나머지 한 장의 칸만 센다" },
  { ways: 18, from: "칸 수에 찾는 카드 장수를 곱한다" },
  { ways: 36, from: "정답" },
  { ways: 72, from: "고른 차례가 다르면 따로 센다" },
];

/** 견주는 문제의 틀린 생각이 고르는 답 */
export const COMPARE_WRONG: readonly {
  name: string;
  answer: (l: Layout, asked: CompareAsked) => string;
}[] = [
  {
    name: "가장 낮은 카드로 시작한다",
    answer: (_l, { cards }) => bestCard(cards, cards.map(rankPower), true),
  },
  {
    name: "못 본 카드가 적은 무늬가 안전하다고 본다",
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

/** 보기에 넣을 값, 작은 것부터. 가르치는 개념을 모르는 셈이 먼저 자리를 얻는다. `leave`는 뺄 틀린 셈의 이름 */
export const shareOptions = (
  l: Layout,
  asked: ShareAsked,
  concept: OddsConcept,
  tells: readonly OddsConcept[] = [],
  leave: readonly string[] = [],
): { values: number[]; answer: number } =>
  separateValues(shareValue(l, asked), [
    shareValue(l, asked, without(concept, tells)),
    ...SHARE_WRONG.filter((w) => !leave.includes(w.name)).map((w) =>
      w.value(l, asked),
    ),
    ...ODDS_CONCEPTS.map((c) => shareValue(l, asked, without(c, tells))),
  ]);

export const compareOptions = ({ cards }: CompareAsked): string[] => [
  ...cards.map(cardLabel),
  SAME,
];

/** ♠Q를 뺀 못 본 ♠ */
export const otherSpades = (l: Layout): Card[] =>
  inSuit(l.unseen, "S").filter((c) => c !== QUEEN_OF_SPADES);
