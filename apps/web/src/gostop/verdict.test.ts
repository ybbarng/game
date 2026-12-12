// 고스톱 다시 보기 해설의 낼 카드 평가 경계(verdict.ts): 경계 값과 같으면 위 평가, 넘으면 아래 평가, 고수보다 어림 값이 커도 괜찮은 수.
import { describe, expect, it } from "vitest";

import { playVerdictOf, VERDICT_STEPS } from "./verdict";

describe("낼 카드 평가 경계", () => {
  it.each([
    [-2, "fine"],
    [0, "fine"],
    [VERDICT_STEPS.fine, "fine"],
    [VERDICT_STEPS.fine + 0.01, "slip"],
    [VERDICT_STEPS.slip, "slip"],
    [VERDICT_STEPS.slip + 0.01, "bad"],
  ] as const)("차이 %s점은 %s", (loss, want) => {
    expect(playVerdictOf(loss)).toBe(want);
  });

  it("경계는 괜찮은 수 0.3점, 아쉬운 수 1.2점이다", () => {
    expect(VERDICT_STEPS).toEqual({ fine: 0.3, slip: 1.2 });
  });
});
