// 고스톱·민화투 화면이 싣는 화투패 익히기 코드는 나이롱뽕 엔진을 부르지 않고, 단원 글·퀴즈 정답은 불러오는 순간이 아니라
// 처음 쓸 때 만든다.
import { describe, expect, it } from "vitest";

import { hwatuCardLessons, STEP_FACTS } from "./card-lessons";

/** 고스톱·민화투 배우기가 부르는 화투패 익히기 파일(나이롱뽕 단원·판정 파일은 빼고) */
const SHARED = import.meta.glob(
  [
    "./card-lessons.ts",
    "./card-quiz.ts",
    "./kit.tsx",
    "./ids.ts",
    "../progress-group.ts",
    "../../gostop/components/gostop-tutorial.tsx",
    "../../minhwatu/components/minhwatu-tutorial.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

describe("화투패 익히기 나누기", () => {
  it("불러오기만 하면 단원 글을 만들지 않고(퀴즈 정답 셈 없음), 처음 쓸 때 만든다", () => {
    expect(STEP_FACTS.size).toBe(0);
    const lessons = hwatuCardLessons();
    expect(STEP_FACTS.size).toBeGreaterThan(0);
    expect(hwatuCardLessons()).toBe(lessons);
  });

  it("고스톱·민화투가 싣는 파일은 나이롱뽕 엔진과 나이롱뽕 단원·판정 파일을 부르지 않는다", () => {
    expect(Object.keys(SHARED)).toHaveLength(7);
    // import 줄만 본다(주석이 파일 이름을 말하는 것은 괜찮다)
    const forbidden =
      /from\s+"[^"]*(nyrongppong-engine|hand-lessons|hand-quiz)"/;
    for (const [path, source] of Object.entries(SHARED))
      expect(source, path).not.toMatch(forbidden);
    // 판정이 제 일을 하는지: 나이롱뽕 배우기 파일은 걸린다
    expect('import { x } from "@/hwatu/learn/hand-lessons";').toMatch(
      forbidden,
    );
  });
});
