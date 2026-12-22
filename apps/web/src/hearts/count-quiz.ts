/*
 * 하트 중급 1 「남은 카드 세기」 문제의 셈(docs/60-curriculum-hearts.md 중급 1). 판 기록 장면에서 다른 세 사람 손에 있는 카드와
 * 아직 나오지 않은 점수를 센다. 하트는 52장을 모두 나눠 가지므로, 나오지 않았고 내 손에도 없는 카드는 모두 남의 손에 있다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 셈이 낸 값뿐이다.
 */
import {
  heartsDeck,
  isHeart,
  type PassDirection,
  passTarget,
  QUEEN_OF_SPADES,
} from "@game/hearts-engine";
import { type Card, rankPower, type Suit, suitOf } from "@game/mighty-engine";

import { cardList, notIn, valueOptions } from "@/tutorial/record-count";
import {
  higherThan,
  inSuit,
  lowerThan,
  playsOf,
  type RecordedTrick,
} from "@/tutorial/trick-record";

import { type HeartsScene, ME } from "./hearts-record";
import { SEAT_NAMES } from "./tutorial-tricks";

/**
 * 가르치는 개념
 * - hand: 내 손에 있는 카드도 뺀다(남의 손에 없다) · mixed: 다른 무늬로 시작한 턴에 버린 카드도 나온 것이다
 * - passed: 내가 넘긴 카드는 없어지지 않고 받은 사람이 쥐고 있다 · gone: 받은 사람이 이미 낸 것은 뺀다
 * - direction: 받은 사람은 넘긴 방향으로 정해진다 · unknown: 내가 넘기지 않은 카드는 넘긴 기록만으로는 남의 손 어디에 있는지 모른다
 * - queen: ♠Q는 한 장에 13점이다 · own: 내 손의 점수 카드는 아직 나오지 않은 점수다 · current: 지금 하고 있는 턴의 점수도 나온 것이다
 * - both: 내 카드보다 높은 카드와 낮은 카드를 함께 봐야 먹을지 안다
 */
export const COUNT_CONCEPTS = [
  "hand",
  "mixed",
  "passed",
  "gone",
  "direction",
  "unknown",
  "queen",
  "own",
  "current",
  "both",
] as const;
export type CountConcept = (typeof COUNT_CONCEPTS)[number];
export type Knows = ReadonlySet<CountConcept>;
export const FULL: Knows = new Set(COUNT_CONCEPTS);
export const without = (c: CountConcept): Knows =>
  new Set(COUNT_CONCEPTS.filter((x) => x !== c));

/**
 * 묻는 것: 남의 손에 있는 무늬 장수, 아직 나오지 않은 점수, 내가 넘긴 3장 가운데 받은 사람이 쥔 것, 카드 한 장이 있는 곳,
 * 받은 사람이 아직 쥐고 있는 카드의 그 사람(쥐고 있다는 것은 물음이 알려 줘 방향 하나로 풀린다), 남의 손에 있는 더
 * 높은·낮은 카드, 내가 선으로 그 카드를 내면 먹을지
 */
export type CountAsked =
  | { kind: "suit"; suit: Suit }
  | { kind: "points" }
  | { kind: "kept" }
  | { kind: "where"; card: Card }
  | { kind: "receiver"; card: Card }
  | { kind: "higher"; card: Card }
  | { kind: "lower"; card: Card }
  | { kind: "lead"; card: Card };

/** 카드 한 장이 있는 곳: 이미 나옴, 자리 번호(0번이 내 손), 모름 */
export type Place = { at: "out" | "unknown" | number };
export type Taking = "take" | "duck" | "depends";
export type CountValue = number | readonly Card[] | Place | Taking;

const TAKING_TEXT: Record<Taking, string> = {
  take: "꼭 내가 먹어요",
  duck: "절대 내가 먹지 않아요",
  depends: "남이 내는 카드에 달렸어요",
};

/** 넘긴 카드를 받은 자리. 안 넘기는 판이면 null */
export const receiverOf = ({ view }: HeartsScene): number | null =>
  view.direction === "none" ? null : passTarget(ME, view.direction);

/** 하트 1점, ♠Q 13점(`queen`은 ♠Q를 잘못 세는 셈이 바꾼다) */
export const penaltyPoints = (cards: readonly Card[], queen = 13) =>
  cards.reduce(
    (n, c) => n + (isHeart(c) ? 1 : c === QUEEN_OF_SPADES ? queen : 0),
    0,
  );

/** 그 앎으로 본, 나온 카드가 있는 턴들. 버린 카드를 놓치면 선 무늬 카드만 남는다 */
function playedIn({ record }: HeartsScene, knows: Knows): RecordedTrick[] {
  return record.tricks.map((t) => ({
    ...t,
    plays: t.plays.filter(
      (p) => knows.has("mixed") || suitOf(p.card) === t.leadSuit,
    ),
  }));
}

const playedCards = (scene: HeartsScene, knows: Knows = FULL): Card[] =>
  playedIn(scene, knows).flatMap((t) => t.plays.map((p) => p.card));

/** 그 카드들 가운데 다른 세 사람 손에 있는 것 */
export function heldByOthers(
  scene: HeartsScene,
  cards: readonly Card[],
  knows: Knows = FULL,
): Card[] {
  return notIn(
    cards,
    new Set([
      ...playedCards(scene, knows),
      ...(knows.has("hand") ? scene.record.hand : []),
      // 넘긴 카드는 이제 없는 카드라고 여긴다
      ...(knows.has("passed") ? [] : (scene.record.passed ?? [])),
    ]),
  );
}

/** 이미 나온 점수. 점수 카드는 표에서 바탕색이 달라, 버린 카드를 놓치는 셈(mixed)은 여기에 없다 */
export function pointsOut(scene: HeartsScene, knows: Knows = FULL): number {
  return scene.record.tricks
    .filter((t) => knows.has("current") || t.winner !== null)
    .reduce(
      (n, t) =>
        n +
        penaltyPoints(
          t.plays.map((p) => p.card),
          knows.has("queen") ? 13 : 1,
        ),
      0,
    );
}

/** 그 앎으로 본 받은 자리. 방향을 모르면 늘 왼쪽 사람에게 넘긴다고 안다 */
function receiverBy(scene: HeartsScene, knows: Knows): number | null {
  const receiver = receiverOf(scene);
  return knows.has("direction") || receiver === null ? receiver : ME + 1;
}

function placeOf(scene: HeartsScene, card: Card, knows: Knows): Place {
  const { record } = scene;
  const known = receiverBy(scene, knows);
  const passed = record.passed?.includes(card) ?? false;
  const missesPlay = passed && !knows.has("gone");
  if (playedCards(scene, knows).includes(card) && !missesPlay)
    return { at: "out" };
  if (knows.has("hand") && record.hand.includes(card)) return { at: ME };
  if (passed && knows.has("passed")) return { at: known as number };
  // 넘기지 않은 카드도 넘긴 사람(안 넘기는 판이면 다음 사람)이 쥐었다고 넘겨짚는다
  return { at: knows.has("unknown") ? "unknown" : (known ?? ME + 1) };
}

function takingOf(scene: HeartsScene, card: Card, knows: Knows): Taking {
  const higher = heldByOthers(scene, higherThan(card), knows).length > 0;
  const lower = heldByOthers(scene, lowerThan(card), knows).length > 0;
  if (!higher) return "take";
  return lower && knows.has("both") ? "depends" : "duck";
}

export function countValue(
  scene: HeartsScene,
  asked: CountAsked,
  knows: Knows = FULL,
): CountValue {
  const { record } = scene;
  switch (asked.kind) {
    case "suit":
      return heldByOthers(scene, inSuit(heartsDeck(), asked.suit), knows)
        .length;
    case "points":
      return (
        26 -
        pointsOut(scene, knows) -
        (knows.has("own") ? 0 : penaltyPoints(record.hand))
      );
    case "kept": {
      const cards = record.passed ?? [];
      return knows.has("gone")
        ? notIn(cards, new Set(playedCards(scene, knows)))
        : cards;
    }
    case "where":
      return placeOf(scene, asked.card, knows);
    case "receiver":
      return { at: receiverBy(scene, knows) ?? "unknown" };
    case "higher":
      return heldByOthers(scene, higherThan(asked.card), knows);
    case "lower":
      return heldByOthers(scene, lowerThan(asked.card), knows);
    case "lead":
      return takingOf(scene, asked.card, knows);
  }
}

/** 값을 보기 글로 */
export function countOption(asked: CountAsked, value: CountValue): string {
  if (typeof value === "number")
    return `${value}${asked.kind === "points" ? "점" : "장"}`;
  if (typeof value === "string") return TAKING_TEXT[value];
  // 배열에도 `at`이 있어 묶음을 먼저 가른다
  if (!isPlace(value)) return value.length === 0 ? "없어요" : cardList(value);
  if (value.at === "out") return "이미 나왔어요";
  if (value.at === "unknown") return "누구 손에 있는지 몰라요";
  if (asked.kind === "receiver") return SEAT_NAMES[value.at] ?? "";
  return `${value.at === ME ? "내" : SEAT_NAMES[value.at]} 손에 있어요`;
}

const isPlace = (value: readonly Card[] | Place): value is Place =>
  !Array.isArray(value);

interface WrongCalc {
  name: string;
  value: (scene: HeartsScene, asked: CountAsked) => CountValue | null;
}

/** 판마다 도는 넘기는 방향 */
const TURNS: readonly PassDirection[] = ["left", "right", "across", "none"];

/** 한 판 앞이나 뒤의 방향으로 넘겼다고 볼 때 받은 자리. 그 판이 안 넘기는 판이면 null */
function turnedReceiver(
  { view }: HeartsScene,
  asked: CountAsked,
  by: 1 | -1,
): Place | null {
  if (asked.kind !== "receiver") return null;
  const other = TURNS[TURNS.indexOf(view.direction) + by] ?? "none";
  return other === "none" ? null : { at: passTarget(ME, other) };
}

/** 개념은 알지만 셈이나 물음을 틀리는, 이름 붙은 틀린 셈 */
export const COUNT_WRONG: readonly WrongCalc[] = [
  {
    name: "처음 받은 손으로 빼고, 내가 낸 카드를 또 뺀다",
    value: (scene, asked) =>
      asked.kind === "suit"
        ? (countValue(scene, asked) as number) -
          playsOf(scene.record).filter(
            (p) => p.seat === ME && suitOf(p.card) === asked.suit,
          ).length
        : null,
  },
  {
    name: "남은 것 대신 나온 것을 답한다",
    value: (scene, asked) => {
      const out = new Set(playedCards(scene));
      switch (asked.kind) {
        case "suit":
          return inSuit([...out], asked.suit).length;
        case "points":
          return pointsOut(scene);
        case "kept":
          return (scene.record.passed ?? []).filter((c) => out.has(c));
        case "higher":
          return higherThan(asked.card).filter((c) => out.has(c));
        case "lower":
          return lowerThan(asked.card).filter((c) => out.has(c));
        default:
          return null;
      }
    },
  },
  {
    name: "나온 카드를 보지 않고 내 손만 본다",
    value: ({ record }, asked) =>
      asked.kind === "higher" || asked.kind === "lower"
        ? notIn(
            (asked.kind === "higher" ? higherThan : lowerThan)(asked.card),
            new Set(record.hand),
          )
        : null,
  },
  {
    name: "그 무늬로 시작한 턴이 있었으니 이미 나왔다고 본다",
    value: ({ record }, asked) =>
      asked.kind === "where" &&
      record.tricks.some((t) => t.leadSuit === suitOf(asked.card))
        ? { at: "out" }
        : null,
  },
  {
    name: "왼쪽과 오른쪽을 거꾸로 안다",
    value: (scene, asked) => {
      const receiver = receiverOf(scene);
      return (asked.kind === "where" || asked.kind === "receiver") &&
        receiver !== null &&
        scene.record.passed?.includes(asked.card)
        ? { at: (SEAT_NAMES.length - receiver) % SEAT_NAMES.length }
        : null;
    },
  },
  {
    name: "지난 판에 넘긴 방향으로 안다",
    value: (scene, asked) => turnedReceiver(scene, asked, -1),
  },
  {
    name: "다음 판에 넘길 방향으로 안다",
    value: (scene, asked) => turnedReceiver(scene, asked, 1),
  },
  {
    name: "먹은 사람이 그 카드를 손에 쥔다고 안다",
    value: ({ record }, asked) => {
      if (asked.kind !== "where") return null;
      const trick = record.tricks.find((t) =>
        t.plays.some((p) => p.card === asked.card),
      );
      return trick && trick.winner !== null ? { at: trick.winner } : null;
    },
  },
  {
    name: "남은 카드를 보지 않고, 10 이상이면 먹고 아니면 피한다고 본다",
    value: (_scene, asked) =>
      asked.kind !== "lead"
        ? null
        : rankPower(asked.card) >= rankPower("S10")
          ? "take"
          : "duck",
  },
  {
    name: "먹는 때와 피하는 때를 거꾸로 안다",
    value: (scene, asked) => {
      if (asked.kind !== "lead") return null;
      const taking = countValue(scene, asked);
      return taking === "take" ? "duck" : taking === "duck" ? "take" : null;
    },
  },
];

export function countOptions(
  scene: HeartsScene,
  asked: CountAsked,
): { options: string[]; answer: number; ordered: boolean } {
  return valueOptions<CountValue>(
    countValue(scene, asked),
    [
      ...COUNT_CONCEPTS.map((c) => countValue(scene, asked, without(c))),
      ...COUNT_WRONG.map((w) => w.value(scene, asked)),
    ],
    (value) => countOption(asked, value),
  );
}
