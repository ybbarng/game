// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「낮은 카드와 긴 무늬·빈 무늬」 단원의 규칙만 쓰는 풀이와, 거기서 개념 하나만
// 모르는 풀이. 뒤 턴을 읽어 견주는 법은 뒤 단원 「판 끝 읽기」가 가르치므로 여기서는 읽지 않는다. 그래서 문제마다 규칙만으로 답이
// 하나로 정해지는지, 그 개념을 빼면 정해지지 않는지 볼 수 있다.
import { type HeartsEnd, heartsEndMoves } from "@game/hearts-ai";
import { isHeart } from "@game/hearts-engine";
import { type Card, rankPower, type Suit, suitOf } from "@game/mighty-engine";

import { ME } from "./hearts-record";
import {
  countIn,
  highest,
  LEAD_THUMBS,
  lowest,
  othersOf,
  pickMost,
} from "./lead-ideas-suite";
import type { ShapeIdea } from "./shape-scenes";

export const SHAPE_IDEAS: ShapeIdea[] = [
  "low",
  "heart",
  "empty",
  "lead",
  "mixed",
];

const handOf = (state: HeartsEnd): readonly Card[] => state.hands[ME] ?? [];
const sameSuit = (cards: readonly Card[], card: Card) =>
  cards.filter((c) => suitOf(c) === suitOf(card));

/** 단원이 말하는 낮은 카드: 남에게 그 무늬가 있고, 남은 것이 모두 더 높다 */
export function isLow(state: HeartsEnd, card: Card): boolean {
  const theirs = sameSuit(othersOf(state), card);
  return (
    theirs.length > 0 && theirs.every((c) => rankPower(c) > rankPower(card))
  );
}

/** 무늬마다 가장 높은 카드만 */
const tops = (cards: readonly Card[]) =>
  cards.filter((c) => highest(sameSuit(cards, c)).includes(c));

/**
 * 버릴 카드. `without`이면 그 개념 하나만 모른다.
 * 1. 낮은 카드는 남긴다(`low`를 모르면 하트가 아닌 낮은 카드도 버릴 것으로 치고, `heart`를 모르면 하트가 모두 낮아도 점수 카드라고
 *    하트부터 버린다)
 * 2. 높은 카드 가운데 그 무늬가 한 장뿐인 것부터 버린다(`empty`)
 * 3. 없으면 버렸을 때 그 무늬에 낮은 카드만 남는 것을 버린다(`mixed`)
 */
function ruleDiscards(state: HeartsEnd, without?: ShapeIdea): Card[] {
  const hand = handOf(state);
  const hearts = hand.filter(isHeart);
  if (without === "heart" && hearts.every((c) => isLow(state, c)))
    if (hearts.length > 0) return highest(hearts);

  const drop = hand.filter(
    (c) => !isLow(state, c) || (without === "low" && !isHeart(c)),
  );
  if (drop.length === 0) return [...hand];
  const rest = (card: Card) => sameSuit(hand, card).filter((c) => c !== card);
  const alone = drop.filter((c) => rest(c).length === 0);
  if (without !== "empty" && alone.length > 0) return alone;
  const leavesLow = drop.filter(
    (c) => rest(c).length > 0 && rest(c).every((x) => isLow(state, x)),
  );
  if (without !== "mixed" && leavesLow.length > 0) return leavesLow;
  return tops(drop);
}

/**
 * 시작할 카드. 남이 먹을 낮은 카드로 시작하고 하트는 뒤로 미루는 것은 앞 단원 「선을 잡을 때」가 가르쳤고, 그런 카드가 여러 무늬에
 * 있으면 한 장뿐인 무늬로 시작한다(`lead`)
 */
function ruleStarts(state: HeartsEnd, without?: ShapeIdea): Card[] {
  const open = heartsEndMoves(state);
  const low = open.filter((c) => isLow(state, c));
  if (low.length === 0) return open;
  const plain = low.filter((c) => !isHeart(c));
  const from = plain.length > 0 ? plain : low;
  const alone = from.filter((c) => countIn(handOf(state), c) === 1);
  return without !== "lead" && alone.length > 0 ? alone : from;
}

/** 단원의 규칙만으로 고르는 카드들. `without`이면 그 개념 하나만 모르고 고른다 */
export const ruleShapes = (state: HeartsEnd, without?: ShapeIdea): Card[] =>
  state.trick.plays.length === 0
    ? ruleStarts(state, without)
    : ruleDiscards(state, without);

/* ---------- 요령 ---------- */

type Rule = (cards: Card[], state: HeartsEnd) => Card[];
const SUITS: [Suit, string][] = [
  ["S", "♠"],
  ["D", "◆"],
  ["H", "♥"],
  ["C", "♣"],
];
const nth = (cards: readonly Card[], n: number) =>
  [...cards].sort((a, b) => rankPower(b) - rankPower(a)).slice(n - 1, n);
const theirCount = (s: HeartsEnd, c: Card) => countIn(othersOf(s), c);

/** 「선을 잡을 때」의 요령에 무늬마다의 요령과 순위·남의 장수로 고르는 요령을 더한다 */
const THUMB: Record<string, Rule> = {
  "둘째로 높은 카드": (cs) => nth(cs, 2),
  "셋째로 높은 카드": (cs) => nth(cs, 3),
  "둘째로 낮은 카드": (cs) => nth(cs, cs.length - 1),
  ...Object.fromEntries(
    SUITS.flatMap(([suit, symbol]): [string, Rule][] => {
      const of = (cs: Card[]) => cs.filter((c) => suitOf(c) === suit);
      const not = (cs: Card[]) => cs.filter((c) => suitOf(c) !== suit);
      return [
        [`늘 ${symbol}`, of],
        [`가장 높은 ${symbol}`, (cs) => highest(of(cs))],
        [`가장 낮은 ${symbol}`, (cs) => lowest(of(cs))],
        [`${symbol}가 아닌 카드`, not],
        [`${symbol}가 아닌 가장 높은 카드`, (cs) => highest(not(cs))],
        [`${symbol}가 아닌 가장 낮은 카드`, (cs) => lowest(not(cs))],
      ];
    }),
  ),
  "남이 많이 든 무늬의 높은 카드": (cs, s) =>
    highest(pickMost(cs, (c) => theirCount(s, c))),
  "남이 많이 든 무늬의 낮은 카드": (cs, s) =>
    lowest(pickMost(cs, (c) => theirCount(s, c))),
  "남이 적게 든 무늬의 높은 카드": (cs, s) =>
    highest(pickMost(cs, (c) => -theirCount(s, c))),
  "남이 적게 든 무늬의 낮은 카드": (cs, s) =>
    lowest(pickMost(cs, (c) => -theirCount(s, c))),
  "내가 적게 든 하트 아닌 무늬의 높은 카드": (cs) => {
    const plain = cs.filter((c) => !isHeart(c));
    return highest(pickMost(plain, (c) => -countIn(cs, c)));
  },
};

export const SHAPE_THUMBS: Record<string, (state: HeartsEnd) => Card[]> = {
  ...LEAD_THUMBS,
  ...Object.fromEntries(
    Object.entries(THUMB).map(([name, rule]) => [
      name,
      (s: HeartsEnd) => rule(heartsEndMoves(s), s),
    ]),
  ),
};

/** 틀린 보기마다 붙는 이름: 그 카드를 고르게 하는 틀린 생각 */
export const SHAPE_WRONGS: Record<string, (state: HeartsEnd) => Card[]> = {
  "낮은 카드를 남길 줄 모른다": (s) => ruleShapes(s, "low"),
  "낮은 하트도 점수 카드라고 먼저 버린다": (s) => ruleShapes(s, "heart"),
  "빈 무늬를 만들 줄 모른다": (s) => ruleShapes(s, "empty"),
  "선일 때 무늬를 비울 줄 모른다": (s) => ruleShapes(s, "lead"),
  "섞인 무늬를 가려 보지 않는다": (s) => ruleShapes(s, "mixed"),
  "가장 높은 카드부터 버린다": (s) => highest(heartsEndMoves(s)),
  "가장 낮은 카드부터 버린다": (s) => lowest(heartsEndMoves(s)),
  "높은 하트부터 버린다": (s) => highest(heartsEndMoves(s).filter(isHeart)),
  "낮은 하트부터 버린다": (s) => lowest(heartsEndMoves(s).filter(isHeart)),
  "많이 든 무늬의 높은 카드부터 줄인다": (s) =>
    highest(pickMost(heartsEndMoves(s), (c) => countIn(handOf(s), c))),
  "많이 든 무늬의 낮은 카드부터 줄인다": (s) =>
    lowest(pickMost(heartsEndMoves(s), (c) => countIn(handOf(s), c))),
  "하트가 아닌 가장 낮은 카드를 버린다": (s) =>
    lowest(heartsEndMoves(s).filter((c) => !isHeart(c))),
};
