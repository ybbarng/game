/*
 * 마이티 초급 1 「공약 어림하기」 문제의 셈(docs/60-curriculum-mighty.md 초급 1). 공약 숫자는 정답이 하나가 아니라서 묻지 않고,
 * 규칙과 세기로 정해지는 것만 묻는다. 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 생각이
 * 낸 답뿐이다. 표준 규칙(5마)으로 센다.
 */
import {
  type Card,
  isJoker,
  JOKER,
  type Kiruda,
  makeCard,
  mightyOf,
  presetRules,
  RANKS,
  rankPower,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { kirudaCount, LENGTH_ROWS, lengthRow, strongCount } from "./bid-cells";

export const BID_RULES = presetRules("standard5");

/**
 * 가르치는 개념
 * - edge: 여당은 공약과 같은 장수여도 이긴다(그래서 야당 몫은 20 − 공약까지)
 * - mightySuit: 기루다가 ♠면 마이티는 ◆A다
 * - kirudaTop: 기루다 A도 마이티와 조커에는 진다
 * - mine: 내 손에 있는 마이티와 조커는 남이 낼 수 없으니 빼고 센다
 * - run: 내 손에 있는 더 높은 카드도 빼고 센다(A·K·Q가 이어지면 Q도 A만큼 세다)
 * - gap: 사이에 내게 없는 높은 카드가 있으면 그만큼 약하다
 * - ruffable: 기루다가 아닌 무늬의 A는 기루다에도 진다
 * - follow: 선 무늬가 손에 있으면 기루다를 낼 수 없다
 * - single: 한 장뿐인 무늬도 그 한 장을 내고 나면 간 칠 자리다
 * - friendOurs: 프렌드로 부른 카드는 여당 것이다
 * - noRuff: 노기루다에는 간이 없다
 * - cell: 표의 마이티·조커 장수에 기루다 A는 넣지 않는다
 * - raise: 누가 이미 불렀으면 그보다 큰 숫자만 부를 수 있다
 */
export const BID_CONCEPTS = [
  "edge",
  "mightySuit",
  "kirudaTop",
  "mine",
  "run",
  "gap",
  "ruffable",
  "follow",
  "single",
  "friendOurs",
  "noRuff",
  "cell",
  "raise",
] as const;
export type BidConcept = (typeof BID_CONCEPTS)[number];
export type Knows = ReadonlySet<BidConcept>;
export const FULL: Knows = new Set(BID_CONCEPTS);
export const without = (c: BidConcept): Knows =>
  new Set(BID_CONCEPTS.filter((x) => x !== c));

/**
 * 묻는 것
 * - room: 야당이 몇 장까지 가져가도 여당이 이기나(`max`), 야당이 적어도 몇 장을 가져가야 야당이 이기나(`min`)
 * - strong: 내 손의 카드 가운데 마이티나 조커인 것 · holds: 어느 무늬를 기루다로 할 때 마이티가 내 손에 있나
 * - beat: 내가 선으로 그 카드를 내면 이길 수 있는, 내 손에 없는 카드의 장수
 * - can: 서연이 그 카드로 선 카드를 이길 수 있나(서연의 남은 손은 `hand`)
 * - seats: 두 번째로 나올 때 간을 칠 수 있는(비었거나 한 장뿐인) 무늬의 수 · when: 그 무늬가 몇 번째로 나올 때부터 간을 칠 수 있나
 * - opponents: 내 카드를 이길 수 있는 카드(`beaters`) 가운데 야당이 가질 수 있는 것
 * - cell: 표의 어느 칸인가
 * - bids: 남이 `bid`를 불렀을 때 내 범위(`range`) 안에서 부를 수 있는 숫자
 */
export type BidAsked =
  | { kind: "room"; goal: number; side: "max" | "min" }
  | { kind: "strong"; hand: readonly Card[]; kiruda: Suit }
  | { kind: "holds"; hand: readonly Card[]; suits: readonly [Suit, Suit] }
  | { kind: "beat"; hand: readonly Card[]; kiruda: Kiruda; card: Card }
  | {
      kind: "can";
      hand: readonly Card[];
      kiruda: Kiruda;
      lead: Card;
      card: Card;
    }
  | { kind: "seats"; hand: readonly Card[]; kiruda: Suit }
  | { kind: "when"; hand: readonly Card[]; kiruda: Suit; suit: Suit }
  | {
      kind: "opponents";
      hand: readonly Card[];
      kiruda: Suit;
      card: Card;
      friend: Card;
    }
  | { kind: "cell"; hand: readonly Card[]; kiruda: Suit }
  | { kind: "bids"; bid: number; range: readonly [number, number] };

const POINT_CARDS = 20;
export const sheets = (n: number) => `${n}장`;

/** 마이티·조커는 이름으로, 나머지는 카드로 */
export const cardName = (kiruda: Kiruda, c: Card) =>
  c === mightyOf(BID_RULES, kiruda) ? "마이티" : cardLabel(c);
const list = (names: readonly string[]) =>
  names.length === 0 ? "없어요" : names.join("·");

export const ofSuit = (hand: readonly Card[], suit: Suit) =>
  hand.filter((c) => !isJoker(c) && suitOf(c) === suit);

/** 그 카드를 선으로 냈을 때 이길 수 있는 카드(내 손에 없는 것) */
export interface Beaters {
  /** 같은 무늬의 더 높은 카드 */
  higher: Card[];
  /** 간을 칠 기루다 */
  ruffs: Card[];
  /** 마이티·조커 */
  strong: Card[];
}

export function beatersOf(
  hand: readonly Card[],
  kiruda: Kiruda,
  card: Card,
  knows: Knows = FULL,
): Beaters {
  const suit = suitOf(card) as Suit;
  const mighty = mightyOf(BID_RULES, kiruda);
  if (!knows.has("kirudaTop") && suit === kiruda && rankPower(card) === 12)
    return { higher: [], ruffs: [], strong: [] };
  const top = Math.max(...ofSuit(hand, suit).map(rankPower));
  const higher = RANKS.map((r) => makeCard(suit, r))
    .filter((c) => c !== mighty && rankPower(c) > rankPower(card))
    .filter((c) => !hand.includes(c) || !knows.has("run"))
    // 「내 가장 높은 카드는 A만큼 세다」고 보면 그보다 높은 카드가 남은 것을 보지 못한다
    .filter((c) => rankPower(c) <= top || knows.has("gap"));
  const ruffs =
    kiruda === "NT" || suit === kiruda || !knows.has("ruffable")
      ? []
      : RANKS.map((r) => makeCard(kiruda, r)).filter(
          // 마이티는 기루다 무늬가 아니어서(기루다가 ♠면 ◆A) 여기 들지 않는다
          (c) => !hand.includes(c),
        );
  const strong = ([mighty, JOKER] as Card[]).filter(
    (c) => !hand.includes(c) || !knows.has("mine"),
  );
  return { higher, ruffs, strong };
}

export const beaterCards = ({ higher, ruffs, strong }: Beaters) => [
  ...higher,
  ...ruffs,
  ...strong,
];

/** 기루다가 아닌 무늬 가운데 `most`장 이하인 것 */
export const shortSuits = (
  hand: readonly Card[],
  kiruda: Suit,
  most: number,
): Suit[] =>
  SUITS.filter((s) => s !== kiruda && ofSuit(hand, s).length <= most);

export const CELL_COLUMNS = ["0장", "1장", "2장"] as const;
const ROW_LABEL = {
  "3": "3장",
  "4": "4장",
  "5": "5장",
  "6+": "6장 이상",
} as const;
export const ROW_LABELS = LENGTH_ROWS.map((r) => ROW_LABEL[r]);

export const cellText = (count: number, strong: number) =>
  `기루다 ${ROW_LABEL[lengthRow(count)]}, 마이티·조커 ${sheets(strong)}`;

/** 범위 안의 숫자 가운데 `least` 이상인 것 */
const bidsFrom = ([from, to]: readonly [number, number], least: number) =>
  list(
    Array.from({ length: to - from + 1 }, (_, i) => from + i)
      .filter((n) => n >= least)
      .map(String),
  );

const kirudaAceOf = (kiruda: Suit) => makeCard(kiruda, "A");

export function bidAnswer(asked: BidAsked, knows: Knows = FULL): string {
  switch (asked.kind) {
    case "room": {
      const spare = POINT_CARDS - asked.goal;
      const most = knows.has("edge") === (asked.side === "max");
      return sheets(most ? spare : spare + 1);
    }
    case "strong": {
      const mighty = knows.has("mightySuit")
        ? mightyOf(BID_RULES, asked.kiruda)
        : "SA";
      return list(
        asked.hand.filter((c) => isJoker(c) || c === mighty).map(cardLabel),
      );
    }
    case "holds":
      return holdsText(asked.suits, (s) =>
        asked.hand.includes(
          knows.has("mightySuit") ? mightyOf(BID_RULES, s) : "SA",
        ),
      );
    case "beat":
      return sheets(
        beaterCards(beatersOf(asked.hand, asked.kiruda, asked.card, knows))
          .length,
      );
    case "can": {
      const { hand, kiruda, lead, card } = asked;
      const ruffs =
        kiruda === "NT"
          ? !knows.has("noRuff")
          : suitOf(card) === kiruda && knows.has("ruffable");
      const free =
        !knows.has("follow") || ofSuit(hand, suitOf(lead) as Suit).length === 0;
      return canText(ruffs && free);
    }
    case "seats":
      return `${shortSuits(asked.hand, asked.kiruda, knows.has("single") ? 1 : 0).length}개`;
    case "when":
      return nth(
        knows.has("follow") ? ofSuit(asked.hand, asked.suit).length + 1 : 1,
      );
    case "opponents": {
      const { hand, kiruda, card, friend } = asked;
      return list(
        beaterCards(beatersOf(hand, kiruda, card))
          .filter((c) => c !== friend || !knows.has("friendOurs"))
          .map((c) => cardName(kiruda, c)),
      );
    }
    case "cell": {
      const { hand, kiruda } = asked;
      const mighty = knows.has("mightySuit")
        ? mightyOf(BID_RULES, kiruda)
        : "SA";
      const strong = hand.filter(
        (c) =>
          isJoker(c) ||
          c === mighty ||
          (!knows.has("cell") && c === kirudaAceOf(kiruda)),
      ).length;
      return cellText(kirudaCount(BID_RULES, hand, kiruda), strong);
    }
    case "bids":
      return bidsFrom(asked.range, asked.bid + (knows.has("raise") ? 1 : 0));
  }
}

export const canText = (can: boolean) =>
  can ? "이길 수 있어요" : "이길 수 없어요";
const NTH = ["첫 번째", "두 번째", "세 번째", "네 번째"];
export const nth = (n: number) => `${NTH[n - 1]}부터`;

function holdsText(
  [a, b]: readonly [Suit, Suit],
  has: (s: Suit) => boolean,
): string {
  const at = [a, b].filter(has);
  if (at.length === 2) return "둘 다";
  return at[0]
    ? `${cardLabel(makeCard(at[0], "A")).slice(0, 1)}일 때만`
    : "둘 다 아니에요";
}

/** 마이티·조커 장수만 다르게 센 칸. 표에 없는 장수(3장부터)면 null */
const strongText = (
  { hand, kiruda }: Extract<BidAsked, { kind: "cell" }>,
  strong: number,
) =>
  strong < CELL_COLUMNS.length
    ? cellText(kirudaCount(BID_RULES, hand, kiruda), strong)
    : null;

/** 개념 하나로는 나오지 않는 이름 붙은 틀린 생각. 그 물음에 해당하지 않으면 null */
export const BID_WRONG: readonly {
  name: string;
  answer: (asked: BidAsked) => string | null;
}[] = [
  {
    name: "야당도 공약만큼 가져가야 한다",
    answer: (a) => (a.kind === "room" ? sheets(a.goal) : null),
  },
  {
    name: "♠A와 ◆A가 늘 둘 다 마이티다",
    answer: (a) =>
      a.kind === "strong"
        ? list(
            a.hand
              .filter((c) => isJoker(c) || c === "SA" || c === "DA")
              .map(cardLabel),
          )
        : null,
  },
  {
    name: "기루다 A가 마이티다",
    answer: (a) =>
      a.kind === "holds"
        ? holdsText(a.suits, (s) => a.hand.includes(kirudaAceOf(s)))
        : null,
  },
  {
    name: "기루다 A는 마이티에만 진다",
    answer: (a) =>
      a.kind === "beat" &&
      suitOf(a.card) === a.kiruda &&
      rankPower(a.card) === 12
        ? sheets(1)
        : null,
  },
  {
    name: "마이티와 조커를 잊고 센다",
    answer: (a) => {
      if (a.kind !== "beat") return null;
      const { higher, ruffs } = beatersOf(a.hand, a.kiruda, a.card);
      return sheets(higher.length + ruffs.length);
    },
  },
  {
    name: "두 장뿐인 무늬까지 센다",
    answer: (a) =>
      a.kind === "seats" ? `${shortSuits(a.hand, a.kiruda, 2).length}개` : null,
  },
  {
    name: "한 번만 따라 내면 그 무늬가 빈다",
    answer: (a) => (a.kind === "when" ? nth(2) : null),
  },
  {
    name: "프렌드를 부르면 센 카드가 모두 여당 것이 된다",
    answer: (a) => (a.kind === "opponents" ? list([]) : null),
  },
  {
    name: "기루다 가운데 10보다 높은 것만 센다",
    answer: (a) => {
      if (a.kind !== "cell") return null;
      const high = ofSuit(a.hand, a.kiruda).filter((c) => rankPower(c) > 8);
      return high.length < 3
        ? null
        : cellText(high.length, strongCount(BID_RULES, a.hand, a.kiruda));
    },
  },
  {
    name: "내 패에 있는 기루다까지 센다",
    answer: (a) => {
      if (a.kind !== "beat") return null;
      const { higher, ruffs, strong } = beatersOf(a.hand, a.kiruda, a.card);
      return ruffs.length === 0
        ? null
        : sheets(higher.length + RANKS.length + strong.length);
    },
  },
  {
    name: "기루다 A와 K를 마이티·조커 장수에 넣는다",
    answer: (a) =>
      a.kind === "cell"
        ? strongText(
            a,
            strongCount(BID_RULES, a.hand, a.kiruda) +
              ofSuit(a.hand, a.kiruda).filter((c) => rankPower(c) >= 11).length,
          )
        : null,
  },
  {
    name: "마이티와 조커를 기루다 장수에도 넣는다",
    answer: (a) => {
      if (a.kind !== "cell") return null;
      const strong = strongCount(BID_RULES, a.hand, a.kiruda);
      return cellText(
        kirudaCount(BID_RULES, a.hand, a.kiruda) + strong,
        strong,
      );
    },
  },
  {
    name: "마이티와 조커를 기루다로만 센다",
    answer: (a) => {
      if (a.kind !== "cell") return null;
      const strong = strongCount(BID_RULES, a.hand, a.kiruda);
      return cellText(kirudaCount(BID_RULES, a.hand, a.kiruda) + strong, 0);
    },
  },
  {
    name: "남이 내 범위 안의 숫자를 부르면 포기해야 한다",
    answer: (a) => (a.kind === "bids" ? list([]) : null),
  },
];

export interface BidProblem {
  concept: BidConcept;
  asked: BidAsked;
}

/** 보기: 정답과, 그 개념만 모르는 답과, 이름 붙은 틀린 생각의 답(같은 답은 하나로) */
export function bidOptions({ concept, asked }: BidProblem): string[] {
  const wrongs = BID_WRONG.flatMap((w) => w.answer(asked) ?? []);
  return [
    ...new Set([
      bidAnswer(asked),
      bidAnswer(asked, without(concept)),
      ...wrongs,
    ]),
  ];
}
