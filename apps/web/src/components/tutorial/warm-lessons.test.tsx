// @vitest-environment jsdom
// 미뤄 둔 단원을 쉬는 시간에 하나씩 미리 만든다(tutorial/warm-lessons.ts). 단원 목록과 단원 화면이 이것을 거는지도 본다.
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { lessonQuizOrders } from "@/tutorial/answer-slots";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import { createTutorialProgress } from "@/tutorial/progress";
import type { Lesson as AnyLesson } from "@/tutorial/types";
import { warmLessons } from "@/tutorial/warm-lessons";

import type { TutorialKit } from "./kit";
import { LessonPlayer } from "./LessonPlayer";
import { TutorialHome } from "./TutorialHome";

type Lesson = AnyLesson<unknown, unknown, unknown, unknown>;

const IDS = ["goal", "count", "void-read"];

/** 설명 한 쪽과 퀴즈 한 쪽인 단원 셋. `built`에 쪽을 만든 차례를 남긴다 */
function lazyLessons() {
  const built: string[] = [];
  const lessons = IDS.map((id) =>
    lazyLesson<Lesson>({ id, title: id, summary: "요약" }, () => {
      built.push(id);
      return [
        { kind: "explain", title: "설명", body: ["글이에요."] },
        {
          kind: "quiz",
          question: "몇 장일까요?",
          options: ["1장", "2장", "3장", "4장"],
          answer: 0,
          explain: "한 장이에요.",
        },
      ];
    }),
  );
  return { built, lessons };
}

describe("쉬는 시간에 미리 만들기", () => {
  /** 시험이 부를 때만 쉬는 시간이 온다 */
  function manualIdle() {
    let work: (() => void) | null = null;
    return {
      idle: (w: () => void) => {
        work = w;
        return () => {
          work = null;
        };
      },
      rest: () => {
        const w = work;
        work = null;
        w?.();
      },
      waiting: () => work !== null,
    };
  }

  it("쉴 때마다 단원을 하나씩 만들고, 끝에 정한 보기 차례는 미리 만들지 않았을 때와 같다", () => {
    const { built, lessons } = lazyLessons();
    const clock = manualIdle();
    warmLessons(lessons, clock.idle);
    expect(built).toEqual([]);
    for (let i = 1; i <= IDS.length; i++) {
      clock.rest();
      expect(built).toEqual(IDS.slice(0, i));
    }
    clock.rest();
    expect(clock.waiting()).toBe(false);
    expect(lessonQuizOrders(lessons)).toEqual(
      lessonQuizOrders(lazyLessons().lessons),
    );
  });

  it("마지막 쉬는 시간에 보기 차례까지 정해 두어, 첫 퀴즈는 단원을 다시 읽지 않는다", () => {
    const reads = vi.fn();
    const lessons = lazyLessons().lessons.map((l) => ({
      id: l.id,
      get steps() {
        reads();
        return l.steps;
      },
    }));
    const clock = manualIdle();
    warmLessons(lessons, clock.idle);
    while (clock.waiting()) clock.rest();
    reads.mockClear();
    lessonQuizOrders(lessons);
    expect(reads).not.toHaveBeenCalled();
  });

  it("그만두면 남은 단원은 만들지 않는다", () => {
    const { built, lessons } = lazyLessons();
    const clock = manualIdle();
    const stop = warmLessons(lessons, clock.idle);
    clock.rest();
    stop();
    clock.rest();
    expect(built).toEqual(["goal"]);
  });
});

describe("화면이 미리 만들기를 건다", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
  });

  const kit = (name: string, lessons: readonly Lesson[]) =>
    ({
      title: "배우기",
      background: "",
      lessons,
      progress: createTutorialProgress(`warm-${name}-tutorial`),
      glossary: false,
      startMission: () => {},
      subscribe: () => () => {},
      Table: () => null,
    }) as unknown as TutorialKit<unknown, unknown, unknown, unknown>;

  it("단원 목록이 보이는 동안 모든 단원을 만든다", () => {
    const { built, lessons } = lazyLessons();
    render(
      <TutorialHome
        tutorial={kit("home", lessons)}
        onOpen={() => {}}
        onBack={() => {}}
      />,
    );
    expect(built).toEqual([]);
    vi.runAllTimers();
    expect(built).toEqual(IDS);
  });

  it("단원의 설명 쪽이 보이는 동안 나머지 단원을 만든다", () => {
    const { built, lessons } = lazyLessons();
    render(
      <LessonPlayer
        tutorial={kit("player", lessons)}
        lessonId="count"
        onExit={() => {}}
      />,
    );
    expect(built).toEqual(["count"]);
    vi.runAllTimers();
    expect(built).toEqual(["count", "goal", "void-read"]);
  });
});
