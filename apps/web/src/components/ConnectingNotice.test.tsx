// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ConnectingNotice } from "./ConnectingNotice";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const REFUSED =
  "이미 시작했거나 자리가 다 찬 방일 수도 있어요. 방장에게 물어보세요.";

/** 15초 동안 방장과 이어지지 않은 뒤의 안내 */
function hintsAfterWaiting(mayRefuse: boolean) {
  render(<ConnectingNotice isHost={false} mayRefuse={mayRefuse} />);
  act(() => vi.advanceTimersByTime(14_999));
  expect(screen.queryByRole("status")).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  return screen.getAllByRole("listitem").map((item) => item.textContent);
}

it("오래 기다리면 이미 시작했거나 자리가 다 찬 방일 수 있다고 알린다", () => {
  expect(hintsAfterWaiting(true)).toContain(REFUSED);
});

it("시작한 뒤에도 들어갈 수 있는 방에서는 그렇게 알리지 않는다", () => {
  expect(hintsAfterWaiting(false)).not.toContain(REFUSED);
});
