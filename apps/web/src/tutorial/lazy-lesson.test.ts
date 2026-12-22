// 쪽을 미뤄 만드는 단원(lazy-lesson.ts): 첫 화면·단원 목록이 읽는 제목은 만들지 않고 읽고, 쪽은 처음 읽을 때 한 번만 만든다.
import { expect, it, vi } from "vitest";

import { lazyLesson } from "./lazy-lesson";

it("제목을 읽을 때는 쪽을 만들지 않고, 쪽을 여러 번 읽어도 한 번만 만들어 같은 것을 돌려준다", () => {
  const build = vi.fn(() => ["1쪽", "2쪽"]);
  const lesson = lazyLesson<{ id: string; title: string; steps: string[] }>(
    { id: "void-read", title: "없는 무늬 알아내기" },
    build,
  );
  expect([lesson.id, lesson.title]).toEqual([
    "void-read",
    "없는 무늬 알아내기",
  ]);
  expect(build).not.toHaveBeenCalled();

  const first = lesson.steps;
  expect(first).toEqual(["1쪽", "2쪽"]);
  expect(lesson.steps).toBe(first);
  expect(build).toHaveBeenCalledTimes(1);
});
