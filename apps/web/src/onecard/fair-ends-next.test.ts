import { createRng, nextInt } from "@game/core";
import {
  type Action,
  activeSeats,
  createFairMatch,
  legalActions,
  type OnecardRules,
  type OnecardState,
  reshuffleRequest,
  STANDARD_ONECARD_RULES,
  shuffledOnecardDeck,
  shuffleOnecards,
  step,
  viewOf,
  withRefill,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { onecardFair } from "./fair";

/**
 * 원카드 암호화방에서 열쇠를 모두 내도 되는 때(`onecardFair.endsNext`). 실제로 게임이 끝난 걸음 앞 화면에서는 반드시
 * 참이어야 정직한 방장이 거절당하지 않는다. 진짜 카드로 엔진만 돌려 본다
 */
const start = (rules: OnecardRules, seed: number): OnecardState => {
  const deck = shuffledOnecardDeck(seed);
  const take = (n: number) => deck.splice(0, n);
  return createFairMatch(rules, {
    hands: Array.from({ length: rules.players }, () => take(rules.handSize)),
    open: take(1),
    deck,
  }).state;
};

/** 게임이 끝나는 걸음 바로 앞 상태. 마구 먹고 마구 외쳐 파산으로도 끝난다 */
function beforeEnd(rules: OnecardRules, seed: number): OnecardState {
  const rng = createRng(seed);
  let state = start(rules, seed);
  for (let turn = 1; ; turn++) {
    if (turn > 5_000) throw new Error(`${seed}번 판이 끝나지 않는다`);
    const go = (seat: number, action: Action, from = state) => {
      const next = step(from, seat, action);
      if (!next.ok) throw new Error(next.error);
      return next.state;
    };
    let after: OnecardState;
    const wanted = reshuffleRequest(state);
    // 마구 외치는 동안은 벌칙이 손패를 채운다. 그사이 파산하지 않은 판은 그 뒤로 다 내서 끝난다
    if (turn < 200 && nextInt(rng, 4) === 0) {
      const shouts = activeSeats(state).flatMap((seat) =>
        Array.from({ length: nextInt(rng, 5) }, (_, i) => ({
          seat,
          seen: state.turnNo,
          id: `${seat}-${i}`,
        })),
      );
      after = go(0, { type: "claims", batch: turn, shouts });
    } else if (wanted)
      after = go(
        0,
        { type: "reshuffle", order: [] },
        withRefill(state, shuffleOnecards(wanted, nextInt(rng, 1_000_000))),
      );
    else {
      // 낼 수 있으면 대체로 낸다(아무 수나 고르면 네 명 판이 끝없이 길어진다). 7의 무늬는 손에 있는 것만 고른다
      // (파산한 손패는 판에서 빠지니, 남지 않은 무늬를 고르면 아무도 내지 못한다)
      const all = legalActions(state, state.turn);
      const hand = state.hands[state.turn] ?? [];
      const plays = all.filter(
        (a) =>
          a.type === "play" &&
          (!a.suit ||
            hand.length === 1 ||
            hand.some((c) => c !== a.card && c.startsWith(a.suit ?? ""))),
      );
      const moves = plays.length > 0 && nextInt(rng, 5) > 0 ? plays : all;
      after = go(state.turn, moves[nextInt(rng, moves.length)] as Action);
    }
    if (after.phase === "over") return state;
    state = after;
  }
}

const { endsNext } = onecardFair;
const seenBy = (state: OnecardState) =>
  state.hands.map((_, seat) => endsNext(viewOf(state, seat)));

describe("원카드 암호화방: 다음 걸음에 게임이 끝날 수 있나", () => {
  it.each<[string, Partial<OnecardRules>]>([
    ["기본 규칙", {}],
    ["한 사람이 다 내면 끝", { endOnFirst: true }],
    ["둘이서 15장 파산", { players: 2, bankruptAt: 15 }],
    [
      "보상과 두 장 벌칙",
      {
        players: 3,
        bankruptAt: 15,
        shoutReward: true,
        falseShoutPenalty: 2,
        catchPenalty: 2,
      },
    ],
    ["옛 외침 규칙", { players: 3, race: false, falseShoutPenalty: 2 }],
  ])("%s: 실제로 끝난 걸음 앞에서는 늘 그렇다고 본다", (_name, over) => {
    const rules = { ...STANDARD_ONECARD_RULES, ...over };
    for (let seed = 1; seed <= 40; seed++) {
      const last = beforeEnd(rules, seed);
      expect([seed, ...seenBy(last)]).toEqual([
        seed,
        ...last.hands.map(() => true),
      ]);
    }
  });

  it("막 나눠 받은 판과 손패가 넉넉한 판은 끝날 수 없다고 본다", () => {
    const first = start(STANDARD_ONECARD_RULES, 1);
    expect(seenBy(first)).toEqual(Array(4).fill(false));
  });
});
