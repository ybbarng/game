import { describe, expect, it } from "vitest";

import { lessonProgress } from "./lesson-progress";

describe("lessonProgress: 단원 막대는 지금 몇 번째 쪽인지만큼 찬다", () => {
  it("11쪽 단원(화투 열두 달)의 첫 쪽은 1/11만큼 차 있다(비어 있지 않다)", () => {
    expect(lessonProgress(0, 11, false)).toBeCloseTo(1 / 11);
  });

  it("둘째 쪽은 2/11, 마지막 쪽은 막대가 꽉 찬다", () => {
    expect(lessonProgress(1, 11, false)).toBeCloseTo(2 / 11);
    expect(lessonProgress(10, 11, false)).toBe(1);
  });

  it("단원을 마치면 꽉 찬다", () => {
    expect(lessonProgress(4, 5, true)).toBe(1);
  });

  it("쪽이 없는 단원은 0이다", () => {
    expect(lessonProgress(0, 0, false)).toBe(0);
  });
});
