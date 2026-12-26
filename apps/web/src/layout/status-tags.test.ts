import { expect, it } from "vitest";

import { computeLayout } from "./compute-layout";
import { playedCardRects, statusTags } from "./status-tags";

/** 마이티·하트 판에서 고른 표의 자리. 나(0번)는 뺀다 */
function tagsAt(
  [width, height]: [number, number],
  playerCount: number,
  handCount: number,
) {
  const layout = computeLayout({ width, height, playerCount, handCount });
  const { full, places } = statusTags(layout, playedCardRects(layout));
  return { full, places: places.slice(1) };
}

it("표는 자리 판 위에 둔다", () => {
  expect(tagsAt([1920, 1080], 5, 10)).toEqual({
    full: true,
    places: ["above", "above", "above", "above"],
  });
});

it("위쪽 막대에 붙은 자리는 판 아래에 둔다", () => {
  expect(tagsAt([1280, 800], 4, 13)).toEqual({
    full: true,
    places: ["above", "below", "above"],
  });
});

it("판 바로 아래에 낸 카드가 놓이면 판 옆에 둔다", () => {
  expect(tagsAt([844, 390], 4, 13)).toEqual({
    full: true,
    places: ["above", "right", "above"],
  });
});

it("다른 사람의 표와 겹치는 쪽에는 두지 않는다", () => {
  expect(tagsAt([390, 664], 4, 13)).toEqual({
    full: true,
    places: ["above", "right", "above"],
  });
});

it("긴 글이 들지 않는 자리가 있으면 모두 짧은 글로 쓴다", () => {
  expect(tagsAt([568, 320], 5, 10)).toEqual({
    full: false,
    places: ["above", "below", "below", "above"],
  });
});

it("「컴퓨터가 대신」이 들 폭이 없는 틈에는 두지 않는다", () => {
  expect(tagsAt([390, 664], 7, 10)).toEqual({
    full: false,
    places: ["right", "right", "inside", "inside", "left", "inside"],
  });
});

it("둘레에 빈 곳이 없으면 제 판에 얹는다", () => {
  expect(tagsAt([320, 568], 5, 10)).toEqual({
    full: false,
    places: ["below", "inside", "inside", "below"],
  });
});
