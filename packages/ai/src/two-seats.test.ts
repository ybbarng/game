import {
  type Action,
  type Card,
  createMatch,
  createRng,
  type MatchState,
  presetRules,
  step,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { estimatePoints } from "./hand";
import { heuristicBot } from "./heuristic-bot";
import { analyzeElection, searchBot } from "./search-bot";

const two = presetRules("standard2");

function act(state: MatchState, action: Action): MatchState {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

/** 두 사람이 앞면만 골라 13장씩 쥔, 처음 부르는 사람의 공약 차례 */
function firstBid(seed: number): MatchState {
  let { state } = createMatch({ rules: two, seed });
  while (state.round.phase === "pick")
    state = act(state, { type: "pick", index: 0 });
  return state;
}

const mean = (xs: readonly number[]) =>
  xs.reduce((a, b) => a + b, 0) / xs.length;

describe("둘이 하는 판의 공약", () => {
  // ◆ 여섯 장(A 포함)과 ♥A
  const hand: Card[] = [
    ...(["DA", "D10", "D8", "D7", "D6", "D4"] as const),
    ...(["HA", "H9", "S7", "S5", "C10", "C4", "C2"] as const),
  ];

  it("같은 패를 둘이면 이길 턴 수로, 다섯이면 점수 카드 장수로 어림한다", () => {
    expect(estimatePoints(two, hand, "D")).toBeCloseTo(7.75);
    expect(estimatePoints(presetRules("standard5"), hand, "D")).toBeCloseTo(
      13.75,
    );
  });

  // 어림 7.75에 2를 더해 9까지
  it.each([
    [8, { type: "bid", goal: { kiruda: "D", score: 9 } }],
    [9, { type: "pass" }],
  ])(
    "상대가 %i턴을 부르면 어림보다 2턴 위 안에서만 올린다",
    (raise, answer) => {
      let state = firstBid(1);
      const me = state.round.turn as number;
      expect([...(state.round.hands[me] as Card[])].sort()).toEqual(
        [...hand].sort(),
      );
      state = act(state, { type: "bid", goal: { kiruda: "D", score: 7 } });
      state = act(state, { type: "bid", goal: { kiruda: "S", score: raise } });
      expect(heuristicBot.decide(viewOf(state, me), createRng(1))).toEqual(
        answer,
      );
    },
  );
});

describe("둘이 하는 판의 고수", () => {
  it("판을 둬 보고 나은 기루다로 공약한다(어림으로는 ♥, 둬 보면 노기루다)", () => {
    const state = firstBid(2);
    const view = viewOf(state, state.round.turn as number);
    expect(heuristicBot.decide(view, createRng(1))).toEqual({
      type: "bid",
      goal: { kiruda: "H", score: 7 },
    });
    expect(searchBot.decide(view, createRng(1))).toEqual({
      type: "bid",
      goal: { kiruda: "NT", score: 7 },
    });
  });

  it("둬 볼 때 아무도 받지 않은 카드까지 바닥 카드로 받지 않는다", () => {
    const state = firstBid(5);
    const view = viewOf(state, state.round.turn as number);
    if (view.decision?.kind !== "election")
      throw new Error("공약 차례가 아니다");
    const { bid } = analyzeElection(view, view.decision, 24, createRng(1));
    // 남은 27장을 모두 받아 두면 거의 모든 턴을 이겨 6 넘게 번다
    expect(mean(bid?.samples ?? [])).toBeLessThan(2);
  });
});
