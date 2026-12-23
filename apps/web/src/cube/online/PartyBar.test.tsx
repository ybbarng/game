// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PartyBar } from "./PartyBar";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("깎인 직후 체력이 다시 차도 「−20」은 제때 사라진다", () => {
  const bar = (hp: number) => <PartyBar id="me" hp={hp} out={false} />;
  const { container, rerender } = render(bar(100));
  const hit = () => container.querySelector("[data-cube-hp-hit]")?.textContent;
  rerender(bar(80));
  expect(hit()).toBe("−20");
  act(() => vi.advanceTimersByTime(500));
  rerender(bar(100));
  act(() => vi.advanceTimersByTime(400));
  expect(hit()).toBeUndefined();
});
