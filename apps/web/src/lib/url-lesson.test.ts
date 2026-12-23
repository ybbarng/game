// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { takeLessonFromUrl } from "./url-lesson";

const LESSONS = [{ id: "goal" }, { id: "hearts-review" }];

describe("주소의 단원(takeLessonFromUrl)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("단원을 읽고 주소에서 지워, 새로고침하면 다시 열지 않는다", () => {
    window.history.replaceState(null, "", "/hearts?seed=3&lesson=goal#home");
    expect(takeLessonFromUrl(LESSONS)).toBe("goal");
    expect(window.location.href).toMatch(/\/hearts\?seed=3#home$/);
    expect(takeLessonFromUrl(LESSONS)).toBeNull();
  });

  it("그 게임에 없는 단원은 열지 않는다", () => {
    window.history.replaceState(null, "", "/hearts?lesson=nothing");
    expect(takeLessonFromUrl(LESSONS)).toBeNull();
  });

  it("화면 이동이 남긴 기록 값은 그대로 둔다", () => {
    window.history.replaceState({ screen: "home" }, "", "/hearts?lesson=goal");
    takeLessonFromUrl(LESSONS);
    expect(window.history.state).toEqual({ screen: "home" });
  });
});
