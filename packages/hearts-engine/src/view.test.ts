import { describe, expect, it } from "vitest";

import { createMatch, step } from "./match";
import { WINDOWS_RULES } from "./rules";
import { quitMidway, viewOf } from "./view";

describe("quitMidway: 게임을 중간에 끝냈나", () => {
  const { state } = createMatch({ rules: WINDOWS_RULES, seed: 1 });

  it("하던 게임은 아니고, 그만두면 그렇다", () => {
    expect(quitMidway(viewOf(state, 0))).toBe(false);
    const quit = step(state, 0, { type: "retire" });
    if (!quit.ok) throw new Error(quit.error);
    expect(quitMidway(viewOf(quit.state, 0))).toBe(true);
  });

  it("판 점수가 나온 판 끝 화면에서 그만둬도 그렇다", () => {
    const quit = step(
      {
        ...state,
        scores: [3, 10, 6, 7],
        round: {
          ...state.round,
          phase: "roundEnd",
          roundPoints: [3, 10, 6, 7],
        },
      },
      0,
      { type: "retire" },
    );
    if (!quit.ok) throw new Error(quit.error);
    expect(quitMidway(viewOf(quit.state, 0))).toBe(true);
  });

  it("끝낼 점수에 닿아 끝난 게임은 아니다", () => {
    const over = {
      ...state,
      scores: [20, WINDOWS_RULES.endScore, 40, 50],
      round: { ...state.round, phase: "gameOver" as const },
    };
    expect(quitMidway(viewOf(over, 0))).toBe(false);
  });
});
