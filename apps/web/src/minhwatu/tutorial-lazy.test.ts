// 민화투 배우기 화면을 불러오는 순간 판 점수 문제(엔진으로 정답을 세는 21문제)를 만들지 않는지 본다.
// 모듈은 시험 파일마다 새로 읽히므로, 이 파일에서는 단원을 처음 쓰기 전까지 판 점수 퀴즈가 하나도 없어야 한다.
import { describe, expect, it } from "vitest";

import { minhwatuLessonCount } from "./components/minhwatu-tutorial";
import { SETTLE_STEP_QUIZ } from "./learn/settle-lessons";
import { TURN_STEP_QUIZ } from "./learn/turn-lessons";
import { YAKNAME_STEP_QUIZ } from "./learn/yakname-lessons";
import { MINHWATU_LESSON_IDS, minhwatuLessons } from "./tutorial";

describe("민화투 배우기 단원은 처음 쓸 때 만든다", () => {
  it("모듈을 읽고 첫 화면 단원 수를 세도 판 점수 퀴즈는 만들어지지 않고, 단원 목록을 처음 열 때 만들어진다", () => {
    expect(minhwatuLessonCount.lessons.map((l) => l.id)).toEqual(
      MINHWATU_LESSON_IDS,
    );
    expect(SETTLE_STEP_QUIZ.size).toBe(0);
    expect(TURN_STEP_QUIZ.size).toBe(0);
    expect(YAKNAME_STEP_QUIZ.size).toBe(0);
    minhwatuLessons();
    expect(SETTLE_STEP_QUIZ.size).toBe(21);
    expect(TURN_STEP_QUIZ.size).toBe(28);
    expect(YAKNAME_STEP_QUIZ.size).toBe(20);
    // 두 번째부터는 같은 목록을 돌려준다
    expect(minhwatuLessons()).toBe(minhwatuLessons());
  });
});
