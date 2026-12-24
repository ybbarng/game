/*
 * 시험 도우미: 「둘이 하는 판」 문제의 답을 주어진 규칙으로 엔진에 물어 구한다. 카드가 어디 있는지는 두 장 가운데 고르기를 엔진으로 끝까지 해 본다.
 */
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  createScenario,
  isValidBid,
  type MatchState,
  playableCards,
  type RuleSet,
  type ScoreResult,
  scoreRound,
  step,
} from "@game/mighty-engine";

import type { Playable, TwoProblem, Where } from "./two-lessons";

export const act = (state: MatchState, seat: number, action: Action) => {
  const result = step(state, seat, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** 스물여섯 번을 모두 고른 판. 0번이 본 카드와, 0번이 보고도 고르지 않은 카드를 함께 준다 */
export function picked(rules: RuleSet, seed: number) {
  let { state } = createMatch({ rules, seed, firstBeginner: 0 });
  const seen: Card[] = [];
  const left: Card[] = [];
  for (let i = 0; state.round.phase === "pick"; i++) {
    const [faceUp] = state.round.pickOffer as [Card, Card];
    // 두 번에 한 번은 안 보이는 카드를 고른다
    const index = i % 4 < 2 ? 0 : 1;
    if (state.round.turn === 0) {
      seen.push(faceUp);
      if (index === 1) left.push(faceUp);
    }
    state = act(state, state.round.turn as number, { type: "pick", index });
  }
  return { state, seen, left };
}

const placeOf = ({ round }: MatchState, card: Card) =>
  round.hands[1]?.includes(card)
    ? "opponent"
    : round.deck.includes(card)
      ? "kitty"
      : "gone";

/** 여러 판에서 그 카드가 있던 곳. 한 곳뿐이면 그곳, 아니면 알 수 없다 */
function where(
  p: Extract<TwoProblem, { ask: "where" }>,
  rules: RuleSet,
): Where {
  const places = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const { state, seen, left } = picked(rules, seed);
    if (state.round.hands[0]?.includes(p.card)) continue;
    if (p.seen ? left.includes(p.card) : !seen.includes(p.card))
      places.add(placeOf(state, p.card));
  }
  if (!places.size) throw new Error("그런 판이 없다");
  return places.size === 1 ? ([...places][0] as Where) : "unknown";
}

/** 주공(0번)이 이긴 턴들을 엔진으로 두어 늘어난 득점 */
function tricksWon(
  p: Extract<TwoProblem, { ask: "tricks" }>,
  rules: RuleSet,
): number {
  let state = createScenario({
    rules,
    phase: "play",
    declarer: 0,
    goal: { kiruda: "H", score: 8 },
    // 마지막 한 장은 판이 끝나지 않게 남긴다
    hands: [
      [...p.won.map(([mine]) => mine), "H5"],
      [...p.won.map(([, theirs]) => theirs), "H4"],
    ],
  });
  for (const [mine, theirs] of p.won) {
    state = act(state, 0, { type: "play", card: mine });
    state = act(state, 1, { type: "play", card: theirs });
  }
  return state.round.history.scored[0] as number;
}

/** 0번이 주공인 두 명 판의 셈 */
export function settledTwo(
  rules: RuleSet,
  goal: number,
  won: number,
  buried: Card | null = null,
  kiruda: "H" | "NT" = "H",
): { result: ScoreResult; gain: number } {
  const result = scoreRound({
    rules,
    goal: { kiruda, score: goal },
    players: [0, 1],
    declarer: 0,
    friend: null,
    noFriendDeclared: false,
    scoredBySeat: [won, 13 - won],
    discardedPoints: buried ? countPoints([buried]) : 0,
    money: [100, 100],
  });
  return { result, gain: (result.money[0] as number) - 100 };
}

/** 낼 수 있는 카드를 보기의 셋 가운데 하나로. 셋 어디에도 들지 않으면 `null` */
export function playable(
  p: Extract<TwoProblem, { ask: "play" }>,
  rules: RuleSet,
): Playable | null {
  const cards = playableCards(
    { rules, kiruda: p.kiruda, trickIndex: p.turn - 1 },
    p.hand,
    { cards: [p.lead], jokerSuit: null, jokerCalled: false },
  );
  const joker = cards.includes("JK");
  const others = cards.filter((c) => c !== "JK");
  // 조커가 아니면 선 무늬 한 장뿐이어야 보기의 글과 맞는다
  if (others.length > 1 || others.some((c) => c[0] !== p.lead[0])) return null;
  return joker ? (others.length ? "both" : "joker") : "suit";
}

export function twoAnswer(p: TwoProblem, rules: RuleSet): unknown {
  switch (p.ask) {
    case "where":
      return where(p, rules);
    case "tricks":
      return tricksWon(p, rules);
    case "lowest": {
      const before = p.before
        ? ({ kiruda: "H", score: p.before } as const)
        : null;
      return Array.from({ length: 25 }, (_, i) => i + 1).find((score) =>
        isValidBid(rules, before, { kiruda: "S", score }),
      );
    }
    case "end": {
      const { result } = settledTwo(rules, p.goal, 13 - p.lost, p.buried);
      const over = result.rulingPoints - p.goal;
      if (result.rulingWon !== over >= 0) throw new Error("승패가 어긋난다");
      return over;
    }
    case "base":
      return settledTwo(rules, p.goal, p.won).result.base;
    case "share": {
      const { result, gain } = settledTwo(rules, 9, 10);
      return (gain / result.moved) * p.each;
    }
    case "gain":
      return settledTwo(rules, p.goal, p.won).gain;
    case "play":
      return playable(p, rules);
  }
}
