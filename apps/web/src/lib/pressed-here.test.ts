// @vitest-environment jsdom
/** 누른 자리 기록은 떼는 처리를 받는 쪽이 읽을 때까지 남고, 그 뒤에는 비워진다 */
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { pressedHere } from "./pressed-here";

let card: HTMLButtonElement;
/** 떼는 처리를 받은 순간에 읽은 값 */
let read: boolean[];

beforeEach(() => {
  vi.useFakeTimers();
  read = [];
  card = document.createElement("button");
  card.addEventListener("pointerup", (e) => {
    e.stopPropagation();
    read.push(pressedHere({ pointerId: e.pointerId, currentTarget: card }));
  });
  document.body.append(card);
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  card.remove();
});

const kept = (pointerId: number) =>
  pressedHere({ pointerId, currentTarget: card });

it("카드가 뗀 것을 읽은 뒤에 비워진다(안쪽에서 stopPropagation을 불러도)", () => {
  fireEvent.pointerDown(card, { pointerId: 7, button: 0 });
  fireEvent.pointerUp(card, { pointerId: 7, button: 0 });
  expect(read).toEqual([true]);
  vi.runAllTimers();
  expect(kept(7)).toBe(false);
});

it("취소된 누름도 비워진다", () => {
  fireEvent.pointerDown(card, { pointerId: 7, button: 0 });
  fireEvent.pointerCancel(card, { pointerId: 7 });
  vi.runAllTimers();
  expect(kept(7)).toBe(false);
});

it("한 손가락을 떼도 누르고 있는 다른 포인터는 남는다", () => {
  fireEvent.pointerDown(card, { pointerId: 1, button: 0 });
  fireEvent.pointerDown(card, { pointerId: 7, button: 0 });
  fireEvent.pointerUp(card, { pointerId: 7, button: 0 });
  vi.runAllTimers();
  expect(kept(1)).toBe(true);
});

it("비우기 전에 같은 번호로 다시 누르면 새 누름은 남는다", () => {
  fireEvent.pointerDown(card, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(card, { pointerId: 1, button: 0 });
  fireEvent.pointerDown(card, { pointerId: 1, button: 0 });
  vi.runAllTimers();
  expect(kept(1)).toBe(true);
});
