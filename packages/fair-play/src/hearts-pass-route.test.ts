/** 하트에서 카드를 넘기는 기기와 받는 기기는 처음 나눈 자리와 그 판의 넘기는 방향으로 정해진다 */
import { HAND_SIZE, WINDOWS_RULES } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { heartsPassRoute } from "./hearts-table";

/** 자리마다 처음 받은 카드의 첫 자리 */
const firstSlots = [0, 1, 2, 3].map((seat) => seat * HAND_SIZE);
const route = (deal: number, deviceOf: (seat: number) => number) => {
  const passedTo = heartsPassRoute(WINDOWS_RULES, deviceOf);
  return firstSlots.map((slot) => passedTo(deal, slot));
};

describe("네 사람이 저마다 제 기기로 둘 때", () => {
  it.each([
    { deal: 1, direction: "왼쪽", to: [1, 2, 3, 0] },
    { deal: 2, direction: "오른쪽", to: [3, 0, 1, 2] },
    { deal: 3, direction: "맞은편", to: [2, 3, 0, 1] },
    { deal: 5, direction: "다시 왼쪽", to: [1, 2, 3, 0] },
  ])("$deal 번째 판은 $direction 사람에게 넘긴다", ({ deal, to }) => {
    expect(route(deal, (seat) => seat)).toEqual(
      to.map((device, from) => ({ from, to: device })),
    );
  });

  it("넘기지 않는 네 번째 판에는 받는 사람이 없다", () => {
    expect(route(4, (seat) => seat)).toEqual([null, null, null, null]);
  });
});

it("방장 기기가 맡은 컴퓨터 자리가 주고받는 카드는 방장 기기의 것으로 본다", () => {
  // 1번과 3번 자리는 컴퓨터다
  expect(route(1, (seat) => (seat === 2 ? 2 : 0))).toEqual([
    { from: 0, to: 0 },
    { from: 0, to: 2 },
    { from: 2, to: 0 },
    { from: 0, to: 0 },
  ]);
});

it("한 사람의 마지막 자리까지 같은 사람에게 넘기고, 없는 자리는 아무도 넘기지 않는다", () => {
  const passedTo = heartsPassRoute(WINDOWS_RULES, (seat) => seat);
  expect(passedTo(1, HAND_SIZE - 1)).toEqual({ from: 0, to: 1 });
  expect(passedTo(1, HAND_SIZE * 4)).toBeNull();
});
