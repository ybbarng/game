import { expect, it } from "vitest";

import { grouped, minusOnly, signed, signedGrouped } from "./signed";

it("벌점 평균은 음수에만 부호를 붙이고, 반올림해 0이면 붙이지 않는다", () => {
  expect([3.25, -0.44, -0.04, 0].map((n) => minusOnly(n))).toEqual([
    "3.3",
    "−0.4",
    "0.0",
    "0.0",
  ]);
});

it("큰 수는 천 단위로 끊고 빼기 기호를 쓴다", () => {
  expect([1200, -1200, 0].map(grouped)).toEqual(["1,200", "−1,200", "0"]);
  expect([1200, -1200, 0].map(signedGrouped)).toEqual([
    "+1,200",
    "−1,200",
    "0",
  ]);
});

it("보이는 자릿수로 반올림한 수에 부호를 붙인다", () => {
  expect(signed(1.24)).toBe("+1.2");
  expect(signed(-0.44)).toBe("−0.4");
  expect(signed(12.6, 0)).toBe("+13");
  expect(signed(-0.6, 0)).toBe("−1");
});

it("반올림해 0으로 보이면 부호를 붙이지 않는다", () => {
  expect(signed(-0.4, 0)).toBe("0");
  expect(signed(0.4, 0)).toBe("0");
  expect(signed(-0.04)).toBe("0.0");
  expect(signed(0)).toBe("0.0");
});
