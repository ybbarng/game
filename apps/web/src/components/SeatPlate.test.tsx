// @vitest-environment jsdom
import type { Card } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SeatPlate } from "./SeatPlate";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const CARDS: Card[] = ["SA", "SK", "SQ", "HJ", "CA"];

/** jsdom은 폭을 재지 않으므로 점수 카드 줄 폭(`room`)과 카드 한 장 폭(22px)을 넣어 준다 */
function pointsIn(room: number, cards: Card[], countsTricks = false) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(room);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(
    cards.length * 22,
  );
  render(
    <SeatPlate
      rect={{ x: 0, y: 0, w: 154, h: 64 }}
      name="지호"
      handCount={7}
      active={false}
      points={cards}
      pointCount={cards.length}
      countsTricks={countsTricks}
      money={100}
    />,
  );
}

it("딴 점수 카드가 줄에 다 들어가면 카드를 보인다", () => {
  pointsIn(120, CARDS);
  expect(screen.queryByText("점수 5장")).toBeNull();
  expect(document.querySelectorAll('[aria-hidden="false"]')).toHaveLength(5);
});

it("다 들어가지 않으면 뒤를 자르지 않고 몇 장인지 보인다", () => {
  pointsIn(100, CARDS);
  expect(screen.getByText("점수 5장")).toBeTruthy();
});

it("둘이 하는 마이티는 받은 카드가 줄을 넘으면 몇 턴을 이겼는지 보인다", () => {
  pointsIn(100, CARDS, true);
  expect(screen.getByText("5턴 이김")).toBeTruthy();
  expect(screen.queryByText("점수 5장")).toBeNull();
});

/** 낮은 자리 판(높이 44)의 줄마다 적힌 글 */
function lowPlateRows(
  w: number,
  over: { pointCount?: number; declarer?: boolean; friend?: boolean },
) {
  const { container } = render(
    <SeatPlate
      rect={{ x: 0, y: 0, w, h: 44 }}
      name="지호"
      handCount={2}
      active={false}
      points={[]}
      money={100}
      {...over}
    />,
  );
  return [...(container.firstElementChild?.children ?? [])].map(
    (row) => row.textContent,
  );
}

it.each([
  ["아무것도 없을 때", 120, {}, ["지호", "2장1000", ""]],
  ["점수", 120, { pointCount: 2 }, ["지호", "2장1000", "점수 2장"]],
  ["넓은 판의 주공", 120, { declarer: true }, ["지호주공", "2장1000", ""]],
  ["좁은 판의 주공", 77, { declarer: true }, ["지호", "2장1000", "주공"]],
  ["좁은 판의 프렌드", 77, { friend: true }, ["지호", "2장1000", "프렌드"]],
  ["좁은 판의 점수", 77, { pointCount: 2 }, ["지호", "2장1000", "점수 2장"]],
])("낮은 자리 판은 붙은 것과 상관없이 늘 석 줄이다: %s", (_, w, over, rows) => {
  expect(lowPlateRows(w, over)).toEqual(rows);
});

/** 폭 320 무대의 `x`에 있는 이름표에 폭 140 말풍선을 띄웠을 때 말풍선의 왼쪽·오른쪽 끝 */
function bubbleAt(x: number): [number, number] {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(140);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(320);
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockReturnValue(
    document.body,
  );
  render(
    <SeatPlate
      rect={{ x, y: 100, w: 76, h: 64 }}
      name="지호"
      handCount={7}
      active={false}
      bubble="포기"
    />,
  );
  const bubble = screen.getByText("포기");
  const middle = x + 38 + Number.parseFloat(bubble.style.marginLeft);
  return [middle - 70, middle + 70];
}

it.each([
  ["왼쪽 끝", 8, [4, 144]],
  ["가운데", 122, [90, 230]],
  ["오른쪽 끝", 236, [176, 316]],
])("말풍선은 %s 자리에서도 화면 안에 든다", (_, x, ends) => {
  expect(bubbleAt(x)).toEqual(ends);
});

it.each([
  ["일반방", {}, "연결 끊김 · 컴퓨터가 대신", "컴퓨터가 대신"],
  ["암호화방", { waiting: true }, "연결 끊김 · 기다리는 중", "연결 끊김"],
  ["끝난 게임", { ended: true }, "연결 끊김", "연결 끊김"],
])("끊긴 자리의 표: %s의 긴 글과 짧은 글", (_, over, full, short) => {
  const tag = (shortTag: boolean) => {
    const { container, unmount } = render(
      <SeatPlate
        rect={{ x: 0, y: 40, w: 76, h: 44 }}
        name="지호"
        handCount={2}
        active={false}
        offline
        shortTag={shortTag}
        {...over}
      />,
    );
    const text = container.querySelector("[data-plate-tag]")?.textContent;
    unmount();
    return text;
  };
  expect([tag(false), tag(true)]).toEqual([full, short]);
});
