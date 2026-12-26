/** 하트: 방장 화면이 말하는 내가 넘긴 카드가 맞으면 받는 사람에게 여는 값을 건넨다 */
import { expect, it } from "vitest";

import { judgePass, type PassNotes } from "./pass-check";

const FIRST = [0, 5, 7];
const SECOND = [1, 5, 9];

type Options = Partial<Omit<Parameters<typeof judgePass>[0], "notes">> & {
  notes?: Partial<PassNotes>;
};

const told = ({ notes, ...options }: Options) =>
  judgePass({
    told: FIRST,
    count: 3,
    dealtToMe: (slot) => slot < 13,
    to: 2,
    notes: {
      picked: [FIRST],
      given: null,
      givenTo: null,
      restored: false,
      opened: true,
      ...notes,
    },
    saveLost: false,
    ...options,
  });

it.each<[string, Options]>([
  ["고른 것이다", {}],
  ["차례만 다르다", { told: [7, 0, 5] }],
  [
    "답을 못 듣고 다시 골랐는데 방장은 앞의 것을 받았다",
    { notes: { picked: [FIRST, SECOND] } },
  ],
  [
    "이미 건넨 것을 새로고침 뒤 다시 건넨다",
    { notes: { given: FIRST, givenTo: 2, restored: true } },
  ],
  [
    "건넨 기기를 적지 않던 화면에서 새로고침했다",
    { notes: { given: FIRST, restored: true } },
  ],
  [
    "고른 것을 적지 않던 화면에서 새로고침했다",
    { notes: { picked: null, restored: true } },
  ],
  [
    "다시 고른 것을 남기지 못한 채 새로고침했다",
    { told: SECOND, notes: { restored: true }, saveLost: true },
  ],
])("%s: 건넨다", (_name, options) => {
  expect(told(options)).toBe("give");
});

it.each<[string, Options]>([
  ["판이 끝나 모두 열린 화면이라 자리가 없다", { told: [null, null, null] }],
  [
    "건넨 것을 다 남기지 못한 채 새로고침했는데 자리가 다르다",
    {
      told: SECOND,
      notes: { given: FIRST, restored: true },
      saveLost: true,
    },
  ],
  [
    "남긴 것이 사라진 채 새로고침해 받은 카드를 열 수 없다",
    { notes: { picked: [], opened: false } },
  ],
])("%s: 건네지도 짚지도 않는다", (_name, options) => {
  expect(told(options)).toBe("keep");
});
