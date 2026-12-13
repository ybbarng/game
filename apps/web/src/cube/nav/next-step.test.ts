import { describe, expect, it } from "vitest";

import { COURSES, courseById } from "../learn";
import type { LearnProgress } from "../learn/progress";
import { firstSolveLessons, type NextInput, nextStep } from "./next-step";

const beginner = courseById("333-beginner");
const crossF2l = courseById("333-cross-f2l");
const bridge = courseById("333-2look");
const cfop = courseById("cfop");
if (!beginner || !crossF2l || !bridge || !cfop) throw new Error("과정이 없다");

/** 과정 단원을 모두 끝낸 진도 */
const doneAll = (...ids: string[]): LearnProgress["lessons"] =>
  Object.fromEntries(
    ids.flatMap(
      (id) =>
        courseById(id)?.lessons.map((l) => [
          l.id,
          { passed: [], done: true },
        ]) ?? [],
    ),
  );

const input = (over: Partial<NextInput> = {}): NextInput => ({
  keysDone: 0,
  learn: { lessons: {} },
  solo3: 0,
  anySolo: false,
  ...over,
});

describe("다음에 할 것", () => {
  it("처음 온 사람은 사이트 쓰는 법", () => {
    expect(nextStep(input(), COURSES)).toMatchObject({
      kind: "intro",
      href: "/cube/intro",
    });
  });

  it("키보드가 없는 기기(휴대폰)에서 처음 온 사람은 사이트 쓰는 법 대신 처음 맞추기 1강(2026-12-05 점검)", () => {
    expect(nextStep(input({ touch: true }), COURSES)).toMatchObject({
      kind: "first-solve",
      title: "처음 맞추기",
      href: "/cube/learn/333-start",
    });
  });

  it("키 익히기를 했으면 처음 맞추기 첫 단원(큐브의 기초 「큐브와 만나기」)", () => {
    expect(nextStep(input({ keysDone: 3 }), COURSES)).toMatchObject({
      kind: "first-solve",
      title: "처음 맞추기",
      href: "/cube/learn/333-start",
    });
  });

  it("처음 맞추기는 기초 단원 셋 다음에 초보자 과정 단원 차례", () => {
    expect(firstSolveLessons(COURSES).map((l) => l.id)).toEqual([
      "333-start",
      "333-piece-moves",
      "333-notation",
      ...beginner.lessons.map((l) => l.id),
    ]);
    // 기초를 다 끝냈으면 초보자 과정 첫 단원으로 이어진다
    expect(
      nextStep(input({ learn: { lessons: doneAll("cube-basics") } }), COURSES),
    ).toMatchObject({
      kind: "first-solve",
      title: `처음 맞추기 이어서: ${beginner.lessons[0]?.title}`,
      href: `/cube/learn/${beginner.lessons[0]?.id}`,
    });
  });

  it("처음 맞추기를 보던 중이면 그 단원부터 이어서", () => {
    const l = beginner.lessons[4];
    if (!l) throw new Error("단원이 없다");
    const step = nextStep(
      input({
        learn: {
          lessons: { [l.id]: { passed: [], done: false } },
          last: l.id,
        },
      }),
      COURSES,
    );
    expect(step).toMatchObject({
      kind: "first-solve",
      title: `처음 맞추기 이어서: ${l.title}`,
      href: `/cube/learn/${l.id}`,
    });
  });

  it("처음 맞추기를 끝냈고 혼자 완성 기록이 없으면 처음 맞추기 해법 연습", () => {
    expect(
      nextStep(
        input({ learn: { lessons: doneAll("cube-basics", "333-beginner") } }),
        COURSES,
      ),
    ).toMatchObject({
      kind: "beginner-practice",
      title: "처음 맞추기 해법 연습",
      href: "/cube/train?set=beginner-cross",
    });
  });

  it("맞출 줄 아는 사람(혼자 맞추기 기록이 있음)은 안내를 건너뛰고 기록 재기", () => {
    expect(nextStep(input({ anySolo: true, solo3: 2 }), COURSES)).toMatchObject(
      { kind: "solo", href: "/cube/solo" },
    );
  });

  it("5번 평균이 나오면 3×3 큰 길의 다음 강의(3×3 십자와 F2L) 첫 강, 해법이 아니라 강의 이름으로", () => {
    expect(
      nextStep(
        input({
          anySolo: true,
          solo3: 5,
          learn: { lessons: doneAll("cube-basics", "333-beginner") },
        }),
        COURSES,
      ),
    ).toMatchObject({
      kind: "method",
      title: "다음 강의: 3×3 십자와 F2L",
      href: `/cube/learn/${crossF2l.lessons[0]?.id}`,
    });
  });

  it("십자와 F2L을 끝냈으면 다리 과정(2단계 OLL·PLL) 첫 단원", () => {
    expect(
      nextStep(
        input({
          anySolo: true,
          solo3: 5,
          learn: {
            lessons: doneAll("cube-basics", "333-beginner", "333-cross-f2l"),
          },
        }),
        COURSES,
      ),
    ).toMatchObject({
      kind: "method",
      // 해법 카드 이름(강의 이름과 같다)
      title: "다음 해법: 2단계 OLL·PLL",
      href: `/cube/learn/${bridge.lessons[0]?.id}`,
    });
  });

  it("다리 과정을 끝냈으면 CFOP 첫 단원", () => {
    expect(
      nextStep(
        input({
          anySolo: true,
          solo3: 5,
          learn: {
            lessons: doneAll(
              "cube-basics",
              "333-beginner",
              "333-cross-f2l",
              "333-2look",
            ),
          },
        }),
        COURSES,
      ),
    ).toMatchObject({
      kind: "method",
      title: "다음 해법: CFOP",
      href: `/cube/learn/${cfop.lessons[0]?.id}`,
    });
  });

  it("권하는 해법을 다 끝냈으면 기록 재기", () => {
    expect(
      nextStep(
        input({
          anySolo: true,
          solo3: 12,
          learn: {
            lessons: doneAll(
              "cube-basics",
              "333-beginner",
              "333-cross-f2l",
              "333-2look",
              "cfop",
              "roux",
              "zz",
              "petrus",
            ),
          },
        }),
        COURSES,
      ),
    ).toMatchObject({ kind: "solo" });
  });
});
