import {
  type Card,
  createScenario,
  type MatchState,
  presetRules,
  step,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { revealed } from "./reveal-pairs-suite";

/**
 * 프렌드(1번)가 첫 턴에 ♥Q로 이겨 점수 카드를 앞에 쌓았고, 둘째 턴의 선이다. 프렌드 카드는 마이티 ♠A이고 아직 손에 있다.
 * 프렌드가 점수를 따면 드러나는 규칙(`onScore`)이면 첫 턴이 끝나며 드러난다
 */
function secondTurn(onScore: boolean): MatchState {
  let state = createScenario({
    rules: { ...presetRules("standard5"), revealFriendOnScore: onScore },
    phase: "play",
    declarer: 0,
    goal: { kiruda: "D", score: 13 },
    friend: { kind: "card", card: "SA" },
    leader: 0,
    trickIndex: 0,
    hands: [
      ["H3", "DA", "DK", "DQ", "DJ", "D10", "S3", "S4", "C2", "C4"],
      ["HQ", "SA", "S5", "S6", "C5", "C6", "C7", "D2", "D3", "H2"],
      ["H4", "HK", "S7", "S8", "S9", "C8", "C9", "D4", "D5", "S2"],
      ["H5", "H6", "SJ", "S10", "SQ", "C10", "CJ", "D6", "D7", "D8"],
      ["H7", "H8", "H9", "HJ", "SK", "CQ", "CK", "CA", "D9", "JK"],
    ],
    discarded: ["H10", "HA", "C3"],
  });
  for (const card of ["H3", "HQ", "H4", "H5", "H7"] as const)
    state = play(state, card);
  return state;
}

function play(state: MatchState, card: Card): MatchState {
  const result = step(state, state.round.turn as number, {
    type: "play",
    card,
  });
  if (!result.ok) throw new Error(`${card}: ${result.error}`);
  return result.state;
}

describe("프렌드의 정체만 알린 상태", () => {
  it("엔진이 점수를 딴 프렌드를 드러낸 상태와 같다(규칙 이름표만 빼고)", () => {
    const hidden = secondTurn(false);
    // 치울 점수 카드가 있는 판이어야 더미까지 견준 것이 된다
    expect(hidden.round.pointPiles[1]).toEqual(["HQ"]);
    const byEngine = secondTurn(true);
    expect(byEngine.round.friendRevealed).toBe(true);
    expect({ ...revealed(hidden), rules: null }).toEqual({
      ...byEngine,
      rules: null,
    });
  });

  it("그 뒤 프렌드 카드를 내면, 알리지 않은 판에서 낸 것과 같은 상태가 된다", () => {
    const hidden = secondTurn(false);
    expect(play(revealed(hidden), "SA")).toEqual(play(hidden, "SA"));
  });

  it("다른 사람들은 프렌드가 누구인지만 더 알고, 원래 상태는 그대로다", () => {
    const hidden = secondTurn(false);
    const before = viewOf(hidden, 2);
    const after = viewOf(revealed(hidden), 2);
    expect({ friend: before.friend, shown: before.friendRevealed }).toEqual({
      friend: null,
      shown: false,
    });
    expect({ friend: after.friend, shown: after.friendRevealed }).toEqual({
      friend: 1,
      shown: true,
    });
    expect(after.hand).toEqual(before.hand);
    expect(hidden.round.friendRevealed).toBe(false);
  });

  it("이미 드러났으면 멈춘다", () => {
    expect(() => revealed(secondTurn(true))).toThrow("숨은 프렌드가 없다");
  });
});
