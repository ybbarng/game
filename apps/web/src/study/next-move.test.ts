import { describe, expect, it } from "vitest";

import { nextAccepted, type Verdict } from "./next-move";

const verdicts: Record<string, Verdict> = {
  a: "wrong",
  b: "next",
  c: "solved",
  d: "next",
};
const judge = (m: string) => verdicts[m] ?? "wrong";

describe("nextAccepted", () => {
  it("바로 끝내는 수가 있으면 차례가 뒤라도 그 수를 고른다", () => {
    expect(nextAccepted(["a", "b", "c", "d"], judge, () => true)).toBe("c");
  });

  it("끝내는 수를 거르기가 빼면 판정이 맞다고 하는 첫 수를 고른다", () => {
    expect(nextAccepted(["a", "b", "c", "d"], judge, (m) => m !== "c")).toBe(
      "b",
    );
  });

  it("맞는 수가 없으면 null이다", () => {
    expect(nextAccepted(["a", "x"], judge, () => true)).toBeNull();
  });
});
