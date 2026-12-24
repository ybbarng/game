/*
 * 시험 도우미: 「인원이 다른 판」 문제의 답을 주어진 규칙으로 엔진에 물어 구한다. 여섯 명·일곱 명 판의 지목은 판을 실제로 나누고 공약을 부른 뒤
 * 엔진에 지목해 본다.
 */
import {
  type Action,
  type Card,
  createMatch,
  createScenario,
  decisionFor,
  deckFor,
  isValidBid,
  type MatchState,
  type RuleSet,
  scoreRound,
  step,
} from "@game/mighty-engine";

import type { CallResult, SeatProblem } from "./seat-lessons";

const act = (state: MatchState, seat: number, action: Action) => {
  const result = step(state, seat, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** 0번이 가장 낮은 공약으로 주공이 된 판. 여섯 명·일곱 명이면 카드를 지목할 차례다 */
export function elected(rules: RuleSet): MatchState {
  let { state } = createMatch({ rules, seed: 1, firstBeginner: 0 });
  state = act(state, 0, {
    type: "bid",
    goal: { kiruda: "H", score: rules.minGoal },
  });
  for (let seat = 1; seat < rules.playerCount; seat++)
    state = act(state, seat, { type: "pass" });
  return state;
}

const callCard = (state: MatchState, card: Card) =>
  act(state, 0, { type: "kill", card });

/** 주공 아닌 `seat`번의 손에서 한 장을 지목해 그 사람을 뺀다 */
export const sendOut = (state: MatchState, seat: number) =>
  callCard(state, state.round.hands[seat]?.[0] as Card);

function callResult(
  p: Extract<SeatProblem, { ask: "call" }>,
  rules: RuleSet,
): CallResult {
  let state = elected(rules);
  const first = state.round.hands[1]?.[0];
  for (let i = 0; i < p.gone; i++) state = sendOut(state, i + 1);
  const { round } = state;
  const card = {
    kitty: round.deck[0],
    hand: round.hands[p.gone + 1]?.[0],
    gone: first,
  }[p.where];
  const after = callCard(state, card as Card).round;
  if (!after.players.includes(0)) return "leave";
  const lost = round.players.length - after.players.length;
  if (after.phase === "kill") return lost ? "next" : "again";
  return lost ? "begin" : "start";
}

/** 다섯 명이 남을 때까지 한 사람씩 뺀 판. 다섯 명까지는 그대로다 */
export function settled(rules: RuleSet): MatchState {
  let state = elected(rules);
  for (let seat = 1; state.round.phase === "kill"; seat++)
    state = sendOut(state, seat);
  return state;
}

/** 0번이 주공이고 이긴 판의 셈 */
function scored(
  rules: RuleSet,
  { goal = 16, points = 17, friend = false } = {},
) {
  const { players } = settled(rules).round;
  const all = Array.from({ length: rules.playerCount }, (_, seat) => seat);
  const last = players.at(-1);
  const result = scoreRound({
    rules,
    goal: { kiruda: "H", score: goal },
    players,
    declarer: 0,
    friend: friend ? (players[1] as number) : null,
    noFriendDeclared: false,
    scoredBySeat: all.map((s) =>
      s === 0 ? points : s === last ? 20 - points : 0,
    ),
    discardedPoints: 0,
    money: all.map(() => 100),
  });
  return { players, result };
}

export function seatAnswer(p: SeatProblem, rules: RuleSet): unknown {
  switch (p.ask) {
    case "missing":
      return p.choices.filter((c) => !deckFor(rules).includes(c));
    case "lowest": {
      const before = p.before
        ? ({ kiruda: "H", score: p.before } as const)
        : null;
      return Array.from({ length: 25 }, (_, i) => i + 1).find((score) =>
        isValidBid(rules, before, { kiruda: "S", score }),
      );
    }
    case "friend": {
      const rest = deckFor(rules).filter((c) => !p.hand.includes(c));
      const discarded = rest.filter((c) => !p.choices.includes(c)).slice(0, 3);
      const others = rest.filter((c) => !discarded.includes(c));
      const state = createScenario({
        rules,
        phase: "friend",
        declarer: 0,
        goal: { kiruda: "H", score: rules.minGoal },
        hands: Array.from({ length: rules.playerCount }, (_, seat) =>
          seat === 0 ? [...p.hand] : others.splice(0, 10),
        ),
        discarded,
      });
      const decision = decisionFor(state, 0);
      if (decision?.kind !== "friend") throw new Error("프렌드 차례가 아니다");
      const cards = decision.options.flatMap((o) =>
        o.kind === "card" ? [o.card] : [],
      );
      return p.choices.filter((c) => cards.includes(c));
    }
    case "base":
      return scored(rules, { goal: p.goal, points: p.points }).result.base;
    case "share": {
      const { result } = scored(rules, { friend: p.friend });
      return (((result.money[0] as number) - 100) / result.moved) * p.each;
    }
    case "call":
      return callResult(p, rules);
    case "cards":
      return settled(rules).round.hands[rules.playerCount - 1]?.length;
    case "out": {
      const { players, result } = scored(rules, { friend: true });
      const out = result.money.findIndex((_, seat) => !players.includes(seat));
      if (out < 0) throw new Error("빠진 사람이 없다");
      const money = result.money[out];
      if (money === 100) return "same";
      return money === result.money[players[1] as number]
        ? "friend"
        : "opposition";
    }
  }
}
