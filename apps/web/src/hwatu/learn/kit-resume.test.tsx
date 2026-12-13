// @vitest-environment jsdom
// 화투패 익히기는 세 게임이 함께 본다. 중간 쪽은 단원을 연 게임의 진행 기록에 남고, 어느 게임에서든 마친 단원은
// 처음부터 연다(HwatuLessonPlayer → LessonPlayer `finishedAnywhere`).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { createTutorialProgress } from "@/tutorial/progress";

import type { CardLesson } from "./card-lessons";
import { cardTutorial, HwatuLessonPlayer } from "./kit";

const MONTHS = "hwatu-months";

/** 설명 쪽만 다섯인 열두 달 단원(쪽 번호만 보면 되어 글은 짧게 둔다) */
const LESSON: CardLesson = {
  id: MONTHS,
  title: "화투 열두 달",
  summary: "달마다 넉 장",
  steps: [1, 2, 3, 4, 5].map((n) => ({
    kind: "explain" as const,
    title: `${n}쪽`,
    body: [`${n}쪽 글이에요.`],
  })),
};

let made = 0;
/** 시험마다 다른 저장 이름의 고스톱·민화투 진행 기록(시험끼리 저장값을 나누지 않게) */
function freshStores() {
  made += 1;
  return {
    gostop: createTutorialProgress(`kit-resume-gostop-${made}-tutorial`),
    minhwatu: createTutorialProgress(`kit-resume-minhwatu-${made}-tutorial`),
  };
}

/** 고스톱 배우기에서 연 화투 열두 달 단원(진도는 고스톱·민화투를 함께 본다) */
function openInGostop(stores: ReturnType<typeof freshStores>) {
  const cards = cardTutorial(
    { progress: stores.gostop, background: "" },
    {
      ids: [MONTHS],
      lessons: () => [LESSON],
      shared: [stores.gostop, stores.minhwatu],
    },
  );
  render(
    <HwatuLessonPlayer
      tutorial={cards}
      cards={cards}
      lessonId={MONTHS}
      onExit={() => {}}
    />,
  );
}

const pageNow = () =>
  screen
    .getByRole("progressbar", { name: "단원 쪽" })
    .getAttribute("aria-valuenow");

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("화투패 익히기 중간 진도", () => {
  it("고스톱에 남긴 쪽이 있으면 고스톱에서 그 쪽부터 연다", () => {
    const stores = freshStores();
    stores.gostop.getState().saveStep(MONTHS, 3);
    openInGostop(stores);
    expect(pageNow()).toBe("4");
  });

  it("민화투에서 마친 단원은 고스톱에 남긴 쪽이 있어도 1쪽부터 연다", () => {
    const stores = freshStores();
    stores.gostop.getState().saveStep(MONTHS, 3);
    stores.minhwatu.getState().complete(MONTHS);
    openInGostop(stores);
    expect(pageNow()).toBe("1");
    expect(screen.queryByRole("button", { name: "처음부터" })).toBeNull();
  });
});
