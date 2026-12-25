import { describe, expect, it } from "vitest";

import { viewAfterHost } from "./view-after-host";

interface View {
  phase: string;
  decision: unknown;
  totals: number[];
  retired?: boolean;
}
const kit = { id: "hearts", isOver: (view: View) => view.phase === "gameOver" };
const playing: View = {
  phase: "play",
  decision: { kind: "move" },
  totals: [3, 1],
};
const roundEnd: View = { ...playing, phase: "roundEnd" };

describe("viewAfterHost: 방장이 나간 뒤 그릴 화면", () => {
  it("방장이 있으면 받은 화면 그대로다", () => {
    expect(viewAfterHost(kit, { view: playing, hostLeft: false })).toBe(
      playing,
    );
  });

  it("하던 판은 둘 것이 없는, 중간에 끝낸 화면이 된다", () => {
    expect(viewAfterHost(kit, { view: playing, hostLeft: "left" })).toEqual({
      phase: "gameOver",
      decision: null,
      totals: [3, 1],
      retired: true,
    });
  });

  it("판이 끝난 화면은 결과를 두고 「다음 판」만 없앤다", () => {
    expect(viewAfterHost(kit, { view: roundEnd, hostLeft: "offline" })).toEqual(
      { phase: "roundEnd", decision: null, totals: [3, 1] },
    );
  });

  it("끝난 게임은 그대로 둔다", () => {
    const over = { ...playing, phase: "gameOver", decision: null };
    expect(viewAfterHost(kit, { view: over, hostLeft: "left" })).toBe(over);
  });

  it("아직 보이지 않은 장면이 있으면 다 보일 때까지 기다린다", () => {
    const queue = [{ view: roundEnd, events: [] }];
    expect(viewAfterHost(kit, { view: playing, hostLeft: "left", queue })).toBe(
      playing,
    );
  });

  it("같은 화면에는 같은 것을 돌려준다", () => {
    const shown = { view: playing, hostLeft: "left", queue: [] } as const;
    expect(viewAfterHost(kit, shown)).toBe(viewAfterHost(kit, shown));
  });
});
