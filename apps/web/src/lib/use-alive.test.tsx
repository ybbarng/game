// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, it } from "vitest";
import { useAlive } from "./use-alive";

it("화면이 떼였다 다시 붙는 개발 모드에서도, 화면이 있으면 참이고 떠나면 거짓이다", () => {
  const { result, unmount } = renderHook(() => useAlive(), {
    wrapper: StrictMode,
  });
  expect(result.current.current).toBe(true);
  unmount();
  expect(result.current.current).toBe(false);
});
