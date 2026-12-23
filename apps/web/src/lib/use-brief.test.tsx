// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useBrief } from "./use-brief";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const NONE: [number, string][] = [];

/** 걸음마다 띄울 것을 넘기고 지금 떠 있는 것을 읽는다. 표시는 1.5초 머문다 */
function table() {
  let step = 0;
  const { result, rerender } = renderHook(
    (p: { next: [number, string][]; step: number }) =>
      useBrief(new Map(p.next), p.step, 1_500),
    { initialProps: { next: NONE, step } },
  );
  return {
    move: (next = NONE) => rerender({ next, step: ++step }),
    wait: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    shown: () => [...result.current],
  };
}

it("떠 있는 동안 다른 사람이 움직여도 정해진 시간에 사라진다", () => {
  const t = table();
  t.move([[1, "헛외침!"]]);
  t.wait(1_000);
  t.move();
  expect(t.shown()).toEqual([[1, "헛외침!"]]);
  t.wait(500);
  expect(t.shown()).toEqual([]);
});

it("같은 자리에 같은 표시가 다시 뜨면 처음부터 다시 잰다", () => {
  const t = table();
  t.move([[1, "원카드!"]]);
  t.wait(1_000);
  t.move([[1, "원카드!"]]);
  t.wait(1_000);
  expect(t.shown()).toEqual([[1, "원카드!"]]);
  t.wait(500);
  expect(t.shown()).toEqual([]);
});
