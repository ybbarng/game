/*
 * 시험 도우미: 점수 문제에 적은 「먹은 카드」와 「지난 판까지의 점수」가 실제 게임에서 나오는지, 엔진으로 게임을 처음부터 두어 보인다.
 * 네 사람은 씨앗으로 정한 아무 카드나 낸다. 문 슛에 가까운 판은 아무렇게나 두어서는 드물어, 한 사람에게 센 패를 주고
 * 그 사람만 높은 카드부터 내게 한다(`grab`)
 */
import { createRng, nextInt, type RngState } from "@game/core/rng";
import {
  createHeartsScenario,
  createMatch,
  decisionFor,
  type HeartsRules,
  heartsDeck,
  isHeart,
  type MatchState,
  QUEEN_OF_SPADES,
  step,
} from "@game/hearts-engine";
import { type Card, rankPower } from "@game/mighty-engine";

import type { Taken } from "./score-quiz";

export const SEAT_NUMBERS = [0, 1, 2, 3] as const;

const STRONG: readonly Card[] = [
  "HA",
  "HK",
  "HQ",
  "HJ",
  "H10",
  "H9",
  "SA",
  "SK",
  "CA",
  "CK",
  "DA",
  "DK",
  "D2",
];

/** 문제에 적은 판이 나온 곳: 씨앗, 앞서 끝난 판 수, 이번 판에서 둔 턴 수(없으면 판 끝까지) */
export interface Origin {
  seed: number;
  before: number;
  tricks?: number;
  /** 이번 판에 센 패를 받아 높은 카드부터 내는 자리. 넘기지 않는 판(앞서 끝난 판이 3·7·11)에만 쓴다 */
  grab?: number;
}

function strongDeal(rng: RngState, grab: number): Card[][] {
  const rest = heartsDeck().filter((c) => !STRONG.includes(c));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [rest[i], rest[j]] = [rest[j] as Card, rest[i] as Card];
  }
  return SEAT_NUMBERS.map((s) =>
    s === grab ? [...STRONG] : rest.splice(0, 13),
  );
}

/** 먹은 카드를 문제에 적는 꼴로 */
export const takenOf = (cards: readonly Card[]): Taken => ({
  hearts: cards.filter(isHeart).length,
  queen: cards.includes(QUEEN_OF_SPADES),
});

export interface Reached {
  /** 이번 판을 시작할 때 자리마다 점수 */
  before: number[];
  taken: Card[][];
  state: MatchState;
  /** 게임이 끝났으면 엔진이 알린 이긴 자리 */
  winners: number[] | null;
}

/** 먹은 카드가 이만큼인 판을 마지막 턴까지 두어 엔진이 센 점수. 마지막 턴에는 점수 카드가 없다 */
export function settle(rules: HeartsRules, taken: readonly Taken[]) {
  const hearts = heartsDeck().filter(isHeart);
  const state = createHeartsScenario({
    rules,
    phase: "play",
    leader: 1,
    trick: ["C10", "C3", "C4"],
    hands: [["C5"], [], [], []],
    heartsBroken: true,
  });
  state.round.taken = taken.map((t) => [
    ...hearts.splice(0, t.hearts),
    ...(t.queen ? [QUEEN_OF_SPADES] : []),
  ]);
  const result = step(state, 0, { type: "play", card: "C5" });
  if (!result.ok) throw new Error(result.error);
  const { roundPoints, moonShooter } = result.state.round;
  return { points: roundPoints as number[], moonShooter };
}

/** 씨앗대로 게임을 두어 그 판의 그 턴까지 간다. 그 전에 게임이 끝나면 null */
export function reach(rules: HeartsRules, origin: Origin): Reached | null {
  const rng = createRng(origin.seed);
  let { state } = createMatch({ rules, seed: origin.seed });
  const act = (seat: number, action: Parameters<typeof step>[2]) => {
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    for (const e of result.events)
      if (e.type === "gameOver") winners = e.winners;
  };
  let winners: number[] | null = null;
  const any = (cards: readonly Card[]) =>
    cards[nextInt(rng, cards.length)] as Card;
  let before = [0, 0, 0, 0];
  for (;;) {
    const { round, history } = state;
    const current = history.length === origin.before;
    if (current && origin.tricks !== undefined && round.phase === "play")
      if (round.tricks.length === origin.tricks)
        return { before, taken: round.taken, state, winners };
    if (round.phase === "roundEnd" || round.phase === "gameOver") {
      if (history.length === origin.before + 1)
        return { before, taken: round.taken, state, winners };
      if (round.phase === "gameOver") return null;
      before = [...state.scores];
      if (history.length === origin.before && origin.grab !== undefined)
        state.presetHands = strongDeal(rng, origin.grab);
      for (const s of SEAT_NUMBERS) act(s, { type: "continue" });
      continue;
    }
    const seat = SEAT_NUMBERS.find((s) => decisionFor(state, s) !== null);
    if (seat === undefined) throw new Error("둘 사람이 없다");
    const decision = decisionFor(state, seat);
    if (decision?.kind === "pass") {
      const hand = [...(round.hands[seat] as Card[])];
      const cards = Array.from({ length: decision.count }, () => {
        const card = any(hand);
        hand.splice(hand.indexOf(card), 1);
        return card;
      });
      act(seat, { type: "pass", cards });
    } else if (decision?.kind === "play") {
      const high = current && seat === origin.grab;
      const card = high
        ? ([...decision.cards].sort(
            (a, b) => rankPower(b) - rankPower(a),
          )[0] as Card)
        : any(decision.cards);
      act(seat, { type: "play", card });
    }
  }
}
