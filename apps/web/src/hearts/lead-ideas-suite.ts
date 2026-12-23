// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「선을 잡을 때」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 풀이마다 판을 보는 눈 하나만 틀리고, 그 눈으로 판 끝까지 읽는다(`@game/hearts-ai` `HeartsEndReader`). 두 카드의 점수가 같으면
// 어느 것을 낼지 고를 수 없는 것으로 친다.
import {
  type HeartsEnd,
  type HeartsEndEyes,
  HeartsEndReader,
  heartsEndMoves,
  playHeartsEnd,
} from "@game/hearts-ai";
import {
  isHeart,
  isPenaltyCard,
  leadSuit,
  QUEEN_OF_SPADES,
  type Trick,
  trickWinner,
} from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import { leastCards, turnPoints } from "./endgame-ideas-suite";
import { ME } from "./hearts-record";
import type { LeadIdea } from "./lead-scenes";

const hasQueen = (trick: Trick) =>
  trick.plays.some((p) => p.card === QUEEN_OF_SPADES);
/** 내가 ♠로 시작한 턴 */
const mySpades = (trick: Trick) =>
  trick.leader === ME && leadSuit(trick) === "S";
const isHigh = (card: Card | undefined) => card === "SA" || card === "SK";

type Play = Trick["plays"][number];
const SEVEN = rankPower("S7");

/** 그 개념만 모르는 풀이가 판을 보는 눈 */
const BLIND: Record<Exclude<LeadIdea, "keep">, Partial<HeartsEndEyes>> = {
  // 낮은지는 남에게 남은 그 무늬와 견줘야 하는 줄 모른다: 숫자만 보고 7까지면 남이, 8부터면 내가 먹는다고 본다
  low: {
    winnerOf: (trick) => {
      if (trick.leader !== ME) return trickWinner(trick);
      const [first, ...rest] = trick.plays as [Play, Play, ...Play[]];
      if (rankPower(first.card) > SEVEN) return ME;
      const followed = rest.filter((p) => suitOf(p.card) === leadSuit(trick));
      return followed.reduce(
        (top, p) => (rankPower(p.card) > rankPower(top.card) ? p : top),
        followed[0] ?? (rest[0] as Play),
      ).seat;
    },
  },
  // 그 무늬가 없는 사람이 점수 카드를 버리는 줄 모른다: 버려진 점수 카드를 세지 않는다
  void: {
    counted: (cards) =>
      cards.filter(
        (c) => !isPenaltyCard(c) || suitOf(c) === suitOf(cards[0] as Card),
      ),
  },
  // 하트로 시작하면 따라 낸 하트가 모두 점수인 줄 모른다: 하트로 시작한 턴의 하트를 세지 않는다
  hearts: {
    counted: (cards) =>
      isHeart(cards[0] as Card) ? cards.filter((c) => !isHeart(c)) : cards,
  },
  // 낮은 ♠로 시작하면 ♠Q를 쥔 사람이 내게 되는 줄 모른다: 내가 ♠로 시작해 ♠Q가 나오면 늘 내가 먹는다고 본다
  hunt: {
    winnerOf: (trick) =>
      mySpades(trick) && hasQueen(trick) ? ME : trickWinner(trick),
  },
  // ♠A·♠K로 시작하면 ♠Q를 먹는 줄 모른다: 그 턴에 나온 ♠Q를 세지 않는다
  high: {
    counted: (cards) =>
      isHigh(cards[0]) ? cards.filter((c) => c !== QUEEN_OF_SPADES) : cards,
  },
};

export const LEAD_IDEAS: LeadIdea[] = [
  "low",
  "void",
  "hearts",
  "hunt",
  "keep",
  "high",
];

/** ♠Q를 쥔 사람이 다른 ♠를 내고 버틸 수 있는 줄 모른다: ♠Q보다 낮은 ♠로 시작하면 ♠Q가 늘 나와 없어진다고 본다 */
function alwaysHunted(state: HeartsEnd): Card[] {
  const real = new HeartsEndReader(ME);
  const gone = new HeartsEndReader(ME, {
    counted: (cards) => cards.filter((c) => c !== QUEEN_OF_SPADES),
  });
  const seen = heartsEndMoves(state).map((card) => {
    const lure =
      suitOf(card) === "S" && rankPower(card) < rankPower(QUEEN_OF_SPADES);
    const held = othersOf(state).includes(QUEEN_OF_SPADES);
    const reader = lure && held ? gone : real;
    return { card, value: reader.value(playHeartsEnd(state, card)) };
  });
  const least = Math.min(...seen.map((v) => v.value));
  return seen.filter((v) => v.value === least).map((v) => v.card);
}

/** 그 개념만 모르는 풀이가 고르는 카드들. 이번에 시작하는 턴만 틀리게 보고, 그 뒤 턴은 바르게 읽는다 */
export function blindLeads(idea: LeadIdea, state: HeartsEnd): Card[] {
  if (idea === "keep") return alwaysHunted(state);
  const { winnerOf, counted } = BLIND[idea];
  const now = state.trickIndex;
  return leastCards(state, {
    ...(winnerOf && {
      winnerOf: (trick, turn) =>
        turn === now ? winnerOf(trick, turn) : trickWinner(trick),
    }),
    ...(counted && {
      counted: (cards, turn) => (turn === now ? counted(cards, turn) : cards),
    }),
  });
}

/* ---------- 단원이 가르친 규칙만 쓰는 풀이 ---------- */

const suited = (hand: readonly Card[], card: Card) =>
  hand.filter((c) => suitOf(c) === suitOf(card));
/** ♠Q를 쥔 남의 손. 없으면 빈 손 */
const holderOf = ({ hands }: HeartsEnd): readonly Card[] =>
  hands.find((hand, seat) => seat !== ME && hand.includes(QUEEN_OF_SPADES)) ??
  [];
/** ♠Q를 쥔 사람이 다른 ♠를 내고 버틸 수 있는가 */
const stallsIn = (state: HeartsEnd) =>
  suited(holderOf(state), QUEEN_OF_SPADES).length > 1;

/**
 * 남이 먹을 카드: 그 무늬가 있는 남 가운데 한 명이라도 더 높은 카드만 있다. ♠Q를 쥔 사람이 버틸 수 있을 때의 ♠는 뺀다(그때 ♠로
 * 시작할지는 `queenHunts`가 정한다)
 */
export const passedLeads = (state: HeartsEnd): Card[] =>
  heartsEndMoves(state).filter(
    (card) =>
      !(stallsIn(state) && suitOf(card) === "S") &&
      state.hands.some((hand, seat) => {
        const follow = suited(hand, card);
        return (
          seat !== ME &&
          follow.length > 0 &&
          follow.every((c) => rankPower(c) > rankPower(card))
        );
      }),
  );

/**
 * 퀸 사냥을 먼저 할 때 시작할 낮은 ♠. 아니면 빈 목록. ♠Q를 쥔 사람의 ♠가 ♠Q뿐이면 언제나 먼저이고, 버틸 수 있으면 남이 먹을 다른
 * 카드가 있고 내 낮은 ♠가 한 장뿐일 때만 먼저다(docs/60 초급 4 「잰 값」)
 */
export function queenHunts(state: HeartsEnd): Card[] {
  const lures = spades(heartsEndMoves(state));
  if (holderOf(state).length === 0 || lures.some(isHigh)) return [];
  if (!stallsIn(state)) return lures;
  return lures.length === 1 && passedLeads(state).length > 0 ? lures : [];
}

/**
 * 뒤 턴을 읽지 않고 단원의 규칙만으로 고르는 카드들. 뒤 턴을 읽어 견주는 법은 뒤 단원 「판 끝 읽기」가 가르치므로, 이 풀이로 답이
 * 하나로 정해지지 않는 판은 문제로 쓰지 않는다.
 * 1. 퀸 사냥을 먼저 할 때면 낮은 ♠로 시작한다
 * 2. 남이 먹을 카드로 시작한다. 하트에도 다른 무늬에도 있으면, 하트가 여러 장일 때는 다른 무늬로, 한 장뿐일 때는 그 하트로 시작한다
 *    (docs/60 초급 4 「잰 값」)
 * 3. 없으면, ♠Q를 쥔 사람이 버틸 수 있을 때 그 사람에게 있는 다른 무늬로 시작한다
 * 4. 어느 것도 아니면 이번 턴에 가장 적게 먹는 카드를 고른다
 */
export function ruleLeads(state: HeartsEnd): Card[] {
  const hunts = queenHunts(state);
  if (hunts.length > 0) return hunts;
  const passed = passedLeads(state);
  if (passed.length > 0) {
    const loneHeart = heartsEndMoves(state).filter(isHeart).length === 1;
    const first = loneHeart ? passed.filter(isHeart) : plain(passed);
    return first.length > 0 ? first : passed;
  }
  const holder = holderOf(state);
  const tied = stallsIn(state)
    ? heartsEndMoves(state).filter(
        (c) => suitOf(c) !== "S" && suited(holder, c).length > 0,
      )
    : [];
  return pickMost(
    tied.length > 0 ? tied : heartsEndMoves(state),
    (c) => -turnPoints(state, c),
  );
}

/* ---------- 요령 ---------- */

export const pickMost = (
  cards: readonly Card[],
  score: (c: Card) => number,
) => {
  if (cards.length === 0) return [];
  const top = Math.max(...cards.map(score));
  return cards.filter((c) => score(c) === top);
};
export const lowest = (cards: readonly Card[]) =>
  pickMost(cards, (c) => -rankPower(c));
export const highest = (cards: readonly Card[]) => pickMost(cards, rankPower);
export const countIn = (cards: readonly Card[], card: Card) =>
  cards.filter((c) => suitOf(c) === suitOf(card)).length;
const spades = (cards: readonly Card[]) =>
  cards.filter((c) => suitOf(c) === "S");
const plain = (cards: readonly Card[]) => cards.filter((c) => !isHeart(c));
export const othersOf = ({ hands }: HeartsEnd) =>
  hands.flatMap((hand, seat) => (seat === ME ? [] : hand));
const queenOut = (s: HeartsEnd) => s.taken.flat().includes(QUEEN_OF_SPADES);

type Rule = (cards: Card[], state: HeartsEnd) => Card[];

/** 판을 끝까지 읽지 않고 고르는 한 줄짜리 요령. 고를 것이 여럿이면 그 가운데 아무거나 낸다 */
const THUMB: Record<string, Rule> = {
  "가장 낮은 카드": lowest,
  "가장 높은 카드": highest,
  "가운데 카드": (cs) =>
    cs.filter((c) => !lowest(cs).includes(c) && !highest(cs).includes(c)),
  "가장 낮은 카드만 빼고": (cs) => cs.filter((c) => !lowest(cs).includes(c)),
  "가장 높은 카드만 빼고": (cs) => cs.filter((c) => !highest(cs).includes(c)),
  "늘 ♠": spades,
  "가장 낮은 ♠": (cs) => lowest(spades(cs)),
  "가장 높은 ♠": (cs) => highest(spades(cs)),
  "♠가 아닌 카드": (cs) => cs.filter((c) => suitOf(c) !== "S"),
  "♠가 아닌 가장 낮은 카드": (cs) =>
    lowest(cs.filter((c) => suitOf(c) !== "S")),
  "♠가 아닌 가장 높은 카드": (cs) =>
    highest(cs.filter((c) => suitOf(c) !== "S")),
  "늘 하트": (cs) => cs.filter(isHeart),
  "하트가 아닌 카드": plain,
  "하트가 아닌 가장 낮은 카드": (cs) => lowest(plain(cs)),
  "하트가 아닌 가장 높은 카드": (cs) => highest(plain(cs)),
  "♣나 ◆": (cs) => cs.filter((c) => "CD".includes(suitOf(c) as string)),
  "내가 많이 든 무늬": (cs) => pickMost(cs, (c) => countIn(cs, c)),
  "내가 많이 든 무늬의 낮은 카드": (cs) =>
    lowest(pickMost(cs, (c) => countIn(cs, c))),
  "내가 많이 든 무늬의 높은 카드": (cs) =>
    highest(pickMost(cs, (c) => countIn(cs, c))),
  "내가 적게 든 무늬": (cs) => pickMost(cs, (c) => -countIn(cs, c)),
  "내가 적게 든 무늬의 낮은 카드": (cs) =>
    lowest(pickMost(cs, (c) => -countIn(cs, c))),
  "내가 적게 든 무늬의 높은 카드": (cs) =>
    highest(pickMost(cs, (c) => -countIn(cs, c))),
  "남이 많이 든 무늬": (cs, s) => pickMost(cs, (c) => countIn(othersOf(s), c)),
  "남이 적게 든 무늬": (cs, s) => pickMost(cs, (c) => -countIn(othersOf(s), c)),
  // 3단원이 가르친 요령
  "♠Q가 안 나왔으면 가장 낮은 ♠, 나왔으면 가장 낮은 카드": (cs, s) => {
    const low = lowest(spades(cs));
    return !queenOut(s) && low.length > 0 ? low : lowest(cs);
  },
  // 1단원 「무엇부터 버릴까」의 차례를 선일 때도 쓴다
  "버리는 차례대로 낸다": (cs, s) => {
    if (cs.includes(QUEEN_OF_SPADES)) return [QUEEN_OF_SPADES];
    const high = cs.filter(isHigh);
    if (!queenOut(s) && high.length > 0) return highest(high);
    const hearts = cs.filter(isHeart);
    if (hearts.length > 0) return highest(hearts);
    return highest(pickMost(cs, (c) => -countIn(cs, c)));
  },
};

export const LEAD_THUMBS: Record<string, (state: HeartsEnd) => Card[]> =
  Object.fromEntries(
    Object.entries(THUMB).map(([name, rule]) => [
      name,
      (s: HeartsEnd) => rule(heartsEndMoves(s), s),
    ]),
  );

/** 틀린 보기마다 붙는 이름: 그 카드를 고르게 하는 틀린 생각 */
export const LEAD_WRONGS: Record<string, (state: HeartsEnd) => Card[]> = {
  "숫자만 보고 낮은지 정한다": (s) => blindLeads("low", s),
  "무늬가 없는 사람이 버리는 점수 카드를 잊는다": (s) => blindLeads("void", s),
  "하트로 시작한 턴의 점수를 잊는다": (s) => blindLeads("hearts", s),
  "♠로 시작하면 늘 내가 ♠Q를 먹는다": (s) => blindLeads("hunt", s),
  "낮은 ♠로 시작하면 ♠Q가 늘 나온다": (s) => blindLeads("keep", s),
  "♠A·♠K로 시작해도 ♠Q를 먹지 않는다": (s) => blindLeads("high", s),
  "가장 낮은 숫자로 시작하면 된다": (s) => lowest(heartsEndMoves(s)),
  "가장 높은 카드부터 털어 낸다": (s) => highest(heartsEndMoves(s)),
  "하트부터 털어 낸다": (s) => heartsEndMoves(s).filter(isHeart),
  "이번 턴에 먹는 점수만 본다": (s) =>
    pickMost(heartsEndMoves(s), (c) => -turnPoints(s, c)),
  "남이 나에게 좋게 내 준다": (s) => leastCards(s, { against: false }),
};
