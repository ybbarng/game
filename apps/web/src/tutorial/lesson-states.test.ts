// 배우기 단원 목록의 단원 상태(고정 규칙 1절: 단원은 잠그지 않는다, 2026-12-06).
import { describe, expect, it } from "vitest";

import { lessonStates } from "./progress";

const LESSONS = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

describe("lessonStates: 배우기 단원은 잠그지 않는다", () => {
  it("처음 온 사람은 첫 단원이 다음에 할 단원이고, 나머지 단원도 모두 열려 있다", () => {
    expect(lessonStates(LESSONS, [])).toEqual(["next", "open", "open", "open"]);
  });

  it("뒤 단원만 먼저 마쳐도 앞의 안 마친 단원 하나가 다음에 할 단원이다", () => {
    expect(lessonStates(LESSONS, ["c"])).toEqual([
      "next",
      "open",
      "done",
      "open",
    ]);
  });

  it("앞 단원을 마치면 그다음 안 마친 단원이 다음에 할 단원이다", () => {
    expect(lessonStates(LESSONS, ["a", "b"])).toEqual([
      "done",
      "done",
      "next",
      "open",
    ]);
  });

  it("모두 마치면 다음에 할 단원이 없다", () => {
    expect(lessonStates(LESSONS, ["a", "b", "c", "d"])).toEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
  });
});
