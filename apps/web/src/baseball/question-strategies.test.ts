// docs/60-curriculum-baseball.md 1절 「물을 수 고르는 법에 따른 물음 수」 표의 세 자리 두 규칙 값을 다시 잰다.
// 모든 비밀 수를 고르는 법대로 풀어(엔진 답 묶음 `partitionOf`를 따라 나무로) 평균과 가장 많이 걸린 횟수를 본다.
// 값이 달라지면 문서 표도 고친다.
import { describe, expect, it } from "vitest";

import { solveAll } from "./question-quality";

const THREE_1_9 = { digits: 3, zero: false } as const;
const THREE_0_9 = { digits: 3, zero: true } as const;

describe("1절 표: 세 자리·1~9(504개)", () => {
  it.each([
    [1, "4.86", 8],
    [2, "4.77", 7],
    [3, "4.74", 6],
    [4, "4.69", 6],
  ] as const)(
    "고르는 법 %i은 평균 %s번, 가장 많이 %i번",
    (strategy, mean, max) => {
      expect(solveAll(strategy, THREE_1_9)).toEqual({ mean, max });
    },
  );
});

describe("1절 표: 세 자리·0~9(720개)", () => {
  it.each([
    [1, "5.27", 9],
    [2, "5.15", 8],
    [3, "5.07", 6],
    [4, "5.02", 7],
  ] as const)(
    "고르는 법 %i은 평균 %s번, 가장 많이 %i번",
    (strategy, mean, max) => {
      expect(solveAll(strategy, THREE_0_9)).toEqual({ mean, max });
    },
  );
});
