/** 하트: 방장 화면이 말하는 내가 넘긴 카드가 맞으면 받는 사람에게 여는 값을 건넨다 */
import { expect, it } from "vitest";

import { judgePass } from "./pass-check";

const FIRST = [0, 5, 7];
const SECOND = [1, 5, 9];

const told = (options: Partial<Parameters<typeof judgePass>[0]>) =>
  judgePass({
    told: FIRST,
    count: 3,
    dealtToMe: (slot) => slot < 13,
    notes: { picked: [FIRST], given: null, sinceStart: true },
    saveLost: false,
    ...options,
  });

it.each([
  ["고른 것이다", {}],
  ["차례만 다르다", { told: [7, 0, 5] }],
  [
    "답을 못 듣고 다시 골랐는데 방장은 앞의 것을 받았다",
    { notes: { picked: [FIRST, SECOND], given: null, sinceStart: true } },
  ],
  [
    "이미 건넨 것을 새로고침 뒤 다시 건넨다",
    { notes: { picked: [FIRST], given: FIRST, sinceStart: false } },
  ],
  [
    "고른 것을 적지 않던 화면에서 새로고침했다",
    { notes: { picked: null, given: null, sinceStart: false } },
  ],
  [
    "다시 고른 것을 남기지 못한 채 새로고침했다",
    {
      told: SECOND,
      notes: { picked: [FIRST], given: null, sinceStart: false },
      saveLost: true,
    },
  ],
] as const)("%s: 건넨다", (_name, options) => {
  expect(told(options)).toBe("give");
});

it("판이 끝나 모두 열린 화면에는 자리가 없으니 아무것도 하지 않는다", () => {
  expect(told({ told: [null, null, null] })).toBe("keep");
});

it("건넨 것을 다 남기지 못한 채 새로고침했으면, 다른 자리는 건네지도 짚지도 않는다", () => {
  expect(
    told({
      told: SECOND,
      notes: { picked: [FIRST], given: FIRST, sinceStart: false },
      saveLost: true,
    }),
  ).toBe("keep");
});
