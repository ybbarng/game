// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play";
import { renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useLater } from "./use-later";

describe("화면이 거는 타이머", () => {
  it("화면이 있는 동안은 제때 울리고, 울린 것은 남지 않는다", () => {
    const clock = new ManualClock();
    const fn = vi.fn();
    const { result } = renderHook(() => useLater(clock));
    result.current(500, fn);
    clock.advance(499);
    expect(fn).not.toHaveBeenCalled();
    clock.advance(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(clock.pending()).toBe(0);
  });

  it("돌려준 함수는 그 타이머 하나만 끈다", () => {
    const clock = new ManualClock();
    const [first, second] = [vi.fn(), vi.fn()];
    const { result } = renderHook(() => useLater(clock));
    const stop = result.current(500, first);
    result.current(500, second);
    stop();
    clock.advance(500);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("화면이 사라지면 걸어 둔 타이머를 모두 끄고, 그 뒤에는 새로 걸지 않는다", () => {
    const clock = new ManualClock();
    const fn = vi.fn();
    const { result, unmount } = renderHook(() => useLater(clock));
    result.current(500, fn);
    result.current(900, fn);
    unmount();
    expect(clock.pending()).toBe(0);
    result.current(100, fn);
    expect(clock.pending()).toBe(0);
  });

  it("개발 모드가 효과를 한 번 껐다 켜도(StrictMode) 타이머를 걸 수 있다", () => {
    const clock = new ManualClock();
    const { result } = renderHook(() => useLater(clock), {
      wrapper: StrictMode,
    });
    result.current(500, () => {});
    expect(clock.pending()).toBe(1);
  });
});
