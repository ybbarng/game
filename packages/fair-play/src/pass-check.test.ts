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
      kept: null,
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
    "고른 칸을 적지 않던 자리에서 이어받았다",
    { told: SECOND, notes: { restored: true }, saveLost: true },
  ],
  [
    "먼저 고른 것을 줄여 적었지만 남은 것에 있다",
    { notes: { restored: true, kept: "cut" } },
  ],
])("%s: 건넨다", (_name, options) => {
  expect(told(options)).toBe("give");
});

it.each<[string, Options]>([
  ["판이 끝나 모두 열린 화면이라 자리가 없다", { told: [null, null, null] }],
  [
    "받는 기기가 건넨 기기와 다르다",
    { to: 3, notes: { given: FIRST, givenTo: 2 } },
  ],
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
  [
    "먼저 고른 것을 줄여 적은 채 새로고침했는데 남은 것과 다르다",
    { told: SECOND, notes: { restored: true, kept: "cut" } },
  ],
  [
    "남긴 기록을 되살리지 못했다",
    { notes: { restored: true, kept: "lost" }, saveLost: true },
  ],
])("%s: 건네지도 짚지도 않는다", (_name, options) => {
  expect(told(options)).toBe("keep");
});

it.each<[string, Options]>([
  ["장수가 많다", { told: [0, 5, 7, 8] }],
  ["장수가 적다", { told: [0, 5] }],
  ["같은 자리가 겹친다", { told: [0, 5, 5] }],
  ["내가 받은 자리가 아니다", { told: [0, 5, 20] }],
  ["자리와 진짜 카드가 섞였다", { told: [0, 5, null] }],
  ["고른 것과 다르다", { told: SECOND }],
  ["고른 적이 없다", { notes: { picked: [] } }],
  [
    "새로고침한 판에서 고른 적이 없다",
    { notes: { picked: [], restored: true } },
  ],
  [
    "건넨 것과 다르다",
    { told: SECOND, notes: { picked: [FIRST, SECOND], given: FIRST } },
  ],
  ["다 남기지 못했어도 장수가 많다", { told: [0, 5, 7, 8], saveLost: true }],
  [
    "다 남기지 못했어도 같은 자리가 겹친다",
    { told: [0, 5, 5], saveLost: true },
  ],
  [
    "다 남기지 못했어도 내가 받은 자리가 아니다",
    { told: [0, 5, 20], saveLost: true },
  ],
  [
    "다 남기지 못했어도 자리와 진짜 카드가 섞였다",
    { told: [0, 5, null], saveLost: true },
  ],
  [
    "다 남기지 못한 뒤 새로 시작한 판에서 고른 것과 다르다",
    { told: SECOND, saveLost: true },
  ],
  [
    "다 남기지 못했어도 이어받은 기록이 온전한데 고른 적이 없다",
    {
      notes: { picked: [], restored: true, kept: "whole" },
      saveLost: true,
    },
  ],
  [
    "다 남기지 못했어도 이어받은 기록이 온전한데 건넨 것과 다르다",
    {
      told: SECOND,
      notes: { given: FIRST, restored: true, kept: "whole" },
      saveLost: true,
    },
  ],
])("%s: 방장을 짚는다", (_name, options) => {
  expect(told(options)).toBe("blame");
});
