// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { useScreenHistory } from "@/game/screen-history";

import { takeLessonFromUrl, useLessonFromUrl } from "./url-lesson";

const LESSONS = [{ id: "goal" }, { id: "hearts-review" }];

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("주소의 단원(takeLessonFromUrl)", () => {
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

type Screen = { kind: string; lessonId?: string };

/** 게임 화면(`HeartsApp`·`MinhwatuApp`)이 주소의 단원을 여는 차례 */
function Game() {
  const [screen, setScreen] = useScreenHistory<Screen>(
    { kind: "start" },
    { restorable: ["tutorial"] },
  );
  const lessonFromUrl = useLessonFromUrl();
  useEffect(() => {
    const lessonId = lessonFromUrl(LESSONS);
    if (lessonId) setScreen({ kind: "lesson", lessonId });
  }, [setScreen, lessonFromUrl]);
  return <p>{`${screen.kind} ${screen.lessonId ?? ""}`}</p>;
}

describe("게임 화면이 뜰 때(useLessonFromUrl)", () => {
  it("엄격 모드가 처음 effect를 두 번 돌려도 배우기 목록이 아니라 그 단원을 연다", () => {
    window.history.replaceState(null, "", "/hearts?lesson=goal");
    const { container } = render(
      <StrictMode>
        <Game />
      </StrictMode>,
    );
    expect(container.textContent).toBe("lesson goal");
    expect(window.location.href).toMatch(/\/hearts#learn$/);
  });
});
