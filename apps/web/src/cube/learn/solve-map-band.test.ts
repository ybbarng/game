// 3×3 지도 「마지막 층」 띠가 묶는 지점(docs/47 16-40).
import { describe, expect, it } from "vitest";
import { LAST_LAYER_NODES, MAP_METHODS, methodNodes } from "./solve-map";

describe("「마지막 층」 띠의 지점", () => {
  it("루를 뺀 3×3 해법이 「아래 두 층」부터 「다 맞음」까지 지나는 지점을 묶는다", () => {
    expect([...LAST_LAYER_NODES].sort()).toEqual(
      [
        "f2l",
        "ll-corners-oriented",
        "ll-corners-placed",
        "oll",
        "pll-corners",
        "solved",
        "yellow-cross",
        "yellow-edges",
      ].sort(),
    );
  });

  it("「아래 두 층」 앞 지점과 루 노선 지점(다 맞음 말고)은 띠 밖이다", () => {
    const roux = MAP_METHODS.find((m) => m.id === "roux");
    const rouxOwn = methodNodes(roux as (typeof MAP_METHODS)[number]).filter(
      (id) => id !== "solved",
    );
    expect(rouxOwn.filter((id) => LAST_LAYER_NODES.has(id))).toEqual([]);
    for (const id of ["scrambled", "cross", "first-layer"] as const)
      expect(LAST_LAYER_NODES.has(id)).toBe(false);
  });
});
