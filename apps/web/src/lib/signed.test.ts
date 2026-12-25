import { expect, it } from "vitest";

import { signed } from "./signed";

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
