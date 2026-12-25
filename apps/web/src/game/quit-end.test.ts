import { describe, expect, it } from "vitest";
import { viewAfterHost } from "./quit-end";

const playing: { phase: string; decision: unknown; totals: number[] } = {
  phase: "play",
  decision: { kind: "move" },
  totals: [3, 1],
};

describe("viewAfterHost: 방장이 나간 뒤 그릴 화면", () => {
  it("방장이 있으면 받은 화면 그대로다", () => {
    expect(viewAfterHost(playing, false, "gameOver")).toBe(playing);
  });

  it("하던 판은 둘 것이 없는, 중간에 끝낸 화면이 된다", () => {
    expect(viewAfterHost(playing, "left", "gameOver")).toEqual({
      phase: "gameOver",
      decision: null,
      totals: [3, 1],
      retired: true,
    });
  });

  it("할 일과 따로 실린 둘 수 있는 수와 막힌 자리도 비운다", () => {
    const board = { ...playing, legal: [{ from: 52, to: 36 }], forbidden: [] };
    expect(viewAfterHost(board, "left", "gameOver")).toMatchObject({
      legal: [],
      forbidden: [],
    });
    expect(board.legal).toHaveLength(1);
  });

  it("판이 끝난 화면은 결과를 두고 「다음 판」만 없앤다", () => {
    const roundEnd = { ...playing, phase: "roundEnd" };
    expect(viewAfterHost(roundEnd, "offline", "gameOver")).toEqual({
      phase: "roundEnd",
      decision: null,
      totals: [3, 1],
    });
  });

  it("끝난 게임은 그대로 둔다", () => {
    const over = { phase: "over", decision: null };
    expect(viewAfterHost(over, "left", "over")).toBe(over);
  });

  it("같은 화면에는 같은 것을 돌려준다(연출이 다시 돌지 않는다)", () => {
    expect(viewAfterHost(playing, "left", "gameOver")).toBe(
      viewAfterHost(playing, "left", "gameOver"),
    );
  });
});
