/*
 * 마이티 중급 1 「남은 카드 세기」 문제의 셈(docs/60-curriculum-mighty.md 중급 1). 판 기록 장면에서 못 본 카드를 센다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 셈이 낸 값뿐이다.
 */
import {
  type Card,
  countPoints,
  fullDeck,
  isPointCard,
  JOKER,
  jokerCallOf,
  type Kiruda,
  mightyOf,
  rankOf,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { ME, RECORD_RULES, type RecordScene } from "./mighty-record";
import { higherThan, inSuit, mixedIn, playsOf } from "./trick-record";

/**
 * 가르치는 개념
 * - hand: 내 손에 있는 카드도 뺀다 · buried: 내가 묻은 카드도 뺀다(주공)
 * - mixed: 다른 무늬로 시작한 턴에 섞여 나온 카드(간·버린 카드)도 뺀다
 * - friend: 프렌드가 이긴 턴의 점수 카드도 여당 것이다 · swap: 기루다에 따라 마이티와 조커콜 카드가 바뀐다
 */
export const COUNT_CONCEPTS = [
  "hand",
  "buried",
  "mixed",
  "friend",
  "swap",
] as const;
export type CountConcept = (typeof COUNT_CONCEPTS)[number];
export type Knows = ReadonlySet<CountConcept>;
export const FULL: Knows = new Set(COUNT_CONCEPTS);
export const without = (c: CountConcept): Knows =>
  new Set(COUNT_CONCEPTS.filter((x) => x !== c));

/** 묻는 것: 무늬 장수, 점수 카드 장수, 공약까지 남은 장수, 마이티·조커·조커콜 카드, 그 카드보다 높은 카드 */
export type CountAsked =
  | { kind: "suit"; suit: Suit }
  | { kind: "points" }
  | { kind: "gap" }
  | { kind: "roles" }
  | { kind: "higher"; card: Card };

/** 값: 장수, 또는 카드·역할 묶음 */
export type CountValue = number | readonly Card[] | readonly Role[];

export const ROLES = ["마이티", "조커", "조커콜 카드"] as const;
export type Role = (typeof ROLES)[number];

export const kirudaOf = (scene: RecordScene): Kiruda =>
  scene.view.goal?.kiruda ?? "NT";

/** 이 판의 마이티·조커·조커콜 카드 */
export const roleCards = (kiruda: Kiruda): Record<Role, Card> => ({
  마이티: mightyOf(RECORD_RULES, kiruda),
  조커: JOKER,
  "조커콜 카드": jokerCallOf(RECORD_RULES, kiruda),
});

/** 그 앎으로 본 카드. 섞여 나온 카드를 놓치는 셈은 무늬를 물을 때만 다르다 */
function seenCards(
  { record }: RecordScene,
  knows: Knows,
  suit?: Suit,
): Set<Card> {
  const missed =
    suit && !knows.has("mixed") ? mixedIn(record, suit).map((p) => p.card) : [];
  return new Set([
    ...playsOf(record)
      .map((p) => p.card)
      .filter((c) => !missed.includes(c)),
    ...(knows.has("hand") ? record.hand : []),
    ...(knows.has("buried") ? (record.buried ?? []) : []),
  ]);
}

const notIn = (cards: readonly Card[], seen: ReadonlySet<Card>) =>
  cards.filter((c) => !seen.has(c));

/** 여당이 턴에서 가져온 점수 카드 장수. 드러나지 않은 프렌드는 세지 않는다 */
function rulingPoints({ view, record }: RecordScene, friend: boolean): number {
  const seats = [view.declarer, friend ? view.friend : null];
  return record.tricks
    .filter((t) => t.winner !== null && seats.includes(t.winner))
    .reduce((n, t) => n + countPoints(t.plays.map((p) => p.card)), 0);
}

export const buriedPoints = ({ record }: RecordScene) =>
  countPoints(record.buried ?? []);

export function countValue(
  scene: RecordScene,
  asked: CountAsked,
  knows: Knows = FULL,
): CountValue {
  switch (asked.kind) {
    case "suit":
      return notIn(
        inSuit(fullDeck(), asked.suit),
        seenCards(scene, knows, asked.suit),
      ).length;
    case "points":
      return notIn(fullDeck().filter(isPointCard), seenCards(scene, knows))
        .length;
    case "gap":
      return (
        (scene.view.goal?.score ?? 0) -
        rulingPoints(scene, knows.has("friend")) -
        (knows.has("buried") ? buriedPoints(scene) : 0)
      );
    case "roles": {
      const cards = roleCards(knows.has("swap") ? kirudaOf(scene) : "NT");
      const seen = seenCards(scene, knows);
      return ROLES.filter((r) => !seen.has(cards[r]));
    }
    case "higher":
      return notIn(
        higherThan(asked.card),
        seenCards(scene, knows, suitOf(asked.card) as Suit),
      );
  }
}

/** 값을 보기 글로 */
export function countOption(value: CountValue): string {
  if (typeof value === "number") return `${value}장`;
  if (value.length === 0) return "없어요";
  return value
    .map((v) =>
      (ROLES as readonly string[]).includes(v) ? v : cardLabel(v as Card),
    )
    .join("·");
}

interface WrongCalc {
  name: string;
  value: (scene: RecordScene, asked: CountAsked) => CountValue | null;
}

const myPlays = ({ record }: RecordScene) =>
  playsOf(record)
    .filter((p) => p.seat === ME)
    .map((p) => p.card);

/** 물은 갈래의 카드(무늬나 점수 카드) */
const askedCards = (asked: CountAsked, cards: readonly Card[]) =>
  asked.kind === "suit"
    ? inSuit(cards, asked.suit)
    : asked.kind === "points"
      ? cards.filter(isPointCard)
      : null;

/** 개념은 알지만 셈이나 물음을 틀리는, 이름 붙은 틀린 셈 */
export const COUNT_WRONG: readonly WrongCalc[] = [
  {
    name: "처음 받은 손으로 빼고, 내가 낸 카드를 또 뺀다",
    value: (scene, asked) => {
      const mine = askedCards(asked, myPlays(scene));
      return mine ? (countValue(scene, asked) as number) - mine.length : null;
    },
  },
  {
    name: "못 본 장수 대신 본 장수를 답한다",
    value: (scene, asked) => {
      const all = askedCards(asked, fullDeck());
      return all ? all.length - (countValue(scene, asked) as number) : null;
    },
  },
  {
    name: "10을 점수 카드로 세지 않는다",
    value: (scene, asked) => {
      if (asked.kind !== "points") return null;
      const seen = [...seenCards(scene, FULL)].filter(isPointCard);
      return 20 - seen.filter((c) => rankOf(c) !== "10").length;
    },
  },
  {
    name: "야당이 이긴 턴의 점수 카드까지 여당 것으로 센다",
    value: (scene, asked) =>
      asked.kind === "gap"
        ? (scene.view.goal?.score ?? 0) -
          countPoints(
            scene.record.tricks
              .filter((t) => t.winner !== null)
              .flatMap((t) => t.plays.map((p) => p.card)),
          ) -
          buriedPoints(scene)
        : null,
  },
  {
    name: "남은 장수 대신 여당이 가져온 장수를 답한다",
    value: (scene, asked) =>
      asked.kind === "gap"
        ? (scene.view.goal?.score ?? 0) - (countValue(scene, asked) as number)
        : null,
  },
  {
    name: "못 본 것 대신 나온 것을 답한다",
    value: (scene, asked) => {
      if (asked.kind === "roles") {
        const left = countValue(scene, asked) as readonly Role[];
        return ROLES.filter((r) => !left.includes(r));
      }
      if (asked.kind !== "higher") return null;
      const left = countValue(scene, asked) as readonly Card[];
      return higherThan(asked.card).filter((c) => !left.includes(c));
    },
  },
  {
    name: "나온 카드를 보지 않고 내 손만 본다",
    value: (scene, asked) => {
      const hand = new Set(scene.record.hand);
      if (asked.kind === "higher") return notIn(higherThan(asked.card), hand);
      if (asked.kind !== "roles") return null;
      const cards = roleCards(kirudaOf(scene));
      return ROLES.filter((r) => !hand.has(cards[r]));
    },
  },
];

/** 보기: 정답과 틀린 셈이 낸 값. 같은 글은 합친다. 장수는 작은 것부터, 묶음은 정답이 먼저 */
export function countOptions(
  scene: RecordScene,
  asked: CountAsked,
): { options: string[]; answer: number; ordered: boolean } {
  const right = countValue(scene, asked);
  const values = [
    right,
    ...COUNT_CONCEPTS.map((c) => countValue(scene, asked, without(c))),
    ...COUNT_WRONG.map((w) => w.value(scene, asked)),
  ].filter(
    (v): v is CountValue => v !== null && (typeof v !== "number" || v >= 0),
  );
  const ordered = typeof right === "number";
  if (ordered) values.sort((a, b) => Number(a) - Number(b));
  const options = [...new Set(values.map(countOption))];
  return { options, answer: options.indexOf(countOption(right)), ordered };
}
