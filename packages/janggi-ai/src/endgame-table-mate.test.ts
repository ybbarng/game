import { pointAt } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { referenceValue } from "./endgame-check";
import { place } from "./endgame-place";
import { endgameDistance, fastestMoves } from "./endgame-table";

describe("장기 끝내기 승패표: 외통", () => {
  it("외통된 판은 0수, 한 수 외통이 있는 판은 1수다", () => {
    // 수 배우기 「한 수 외통」 첫 문제: 차 48을 44로 옮기면 차 15와 함께 한 궁 24를 외통한다
    const before = place({ "15": "cR", "24": "hK", "48": "cR", "96": "cK" });
    const mated = place({ "15": "cR", "24": "hK", "44": "cR", "96": "cK" });
    expect(referenceValue(mated, "h", "score")).toBe(1);
    expect(endgameDistance(mated, "h", "score")).toBe(0);
    expect(endgameDistance(before, "c", "score")).toBe(1);
    expect(fastestMoves(before, "score")).toEqual([
      { from: pointAt("48"), to: pointAt("44") },
    ]);
  });
});
