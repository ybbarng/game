import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { courseMethod } from "../learn/course-method";
import { COURSES } from "../learn/courses";
import { COURSE_LINES, type CourseLine } from "./course-lines";

const WRITE = process.env.CUBE_COURSE_LINES === "write";

/** 강의 자료에서 만든 목록(없는 칸은 빠진다) */
const fromCourses = (): CourseLine[] =>
  JSON.parse(
    JSON.stringify(
      COURSES.map((c) => ({
        id: c.id,
        title: c.title,
        method: courseMethod(c)?.name,
        continues: c.continues,
        lessons: c.lessons.map((l) => ({ id: l.id, title: l.title })),
      })),
    ),
  );

it("가벼운 강의 목록이 강의 자료와 모든 칸이 같다", () => {
  const want = fromCourses();
  if (WRITE) {
    writeFileSync(
      fileURLToPath(new URL("./course-lines.json", import.meta.url)),
      `${JSON.stringify(want, null, 2)}\n`,
    );
    return;
  }
  expect(
    COURSE_LINES,
    "강의를 바꿨으면 다시 쓴다: CUBE_COURSE_LINES=write pnpm exec vitest run apps/web/src/cube/nav/course-lines.test.ts",
  ).toEqual(want);
});
