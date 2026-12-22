import { expect, it, vi } from "vitest";

import { optionShortcutHits } from "@/tutorial/option-shortcuts";

vi.mock("@/tutorial/option-shortcuts", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("@/tutorial/option-shortcuts")>();
  return { ...real, optionShortcutHits: vi.fn(real.optionShortcutHits) };
});

// 이 셈은 숫자야구 페이지를 열 때마다 첫 화면이 뜨기 전에 돈다. 섞기 4,000개마다 채점하던 때는 빠른 맥에서도 2.2초 멈췄다
it("「첫 질문」 퀴즈의 화면 차례를 정할 때 같은 배치를 다시 채점하지 않는다(퀴즈 둘 × 원래 차례·거꾸로 = 네 가지)", async () => {
  await import("./tutorial-first");
  const calls = vi.mocked(optionShortcutHits).mock.calls.length;
  expect(calls).toBeGreaterThan(0);
  expect(calls).toBeLessThanOrEqual(4);
});
