import { describe, expect, test } from "vitest";

import {
  beforeCourses,
  beforeLessons,
  COURSES,
  courseById,
  findLesson,
} from "./courses";
import type { Course, Lesson } from "./types";

const ids = (id: string) =>
  beforeCourses(courseById(id) as Course).map((c) => c.id);

describe("먼저 배우면 좋아요(깊은 주소로 바로 온 사람의 길, 2026-12-05)", () => {
  test("3×3 처음 맞추기는 그 강의로 이어지는 큐브의 기초를 먼저 가리킨다", () => {
    expect(ids("333-beginner")).toEqual(["cube-basics"]);
  });

  test("큰 큐브·2×2도 그 크기의 기초를 가리키고, 먼저 배울 강의가 있으면 함께", () => {
    expect(ids("222-beginner")).toEqual(["cube-basics-222"]);
    expect(ids("444-reduction")).toEqual(["cube-basics-444", "333-beginner"]);
  });

  test("CFOP는 2단계 OLL·PLL(수네 모양 등을 처음 가르치는 강의)을 가리킨다", () => {
    expect(ids("cfop")).toEqual(["333-2look"]);
  });

  test("큐브의 기초는 먼저 볼 강의가 없다", () => {
    expect(ids("cube-basics")).toEqual([]);
  });
});

const lessonIds = (id: string) =>
  beforeLessons(findLesson(id)?.lesson as Lesson).map((l) => l.id);

describe("강 하나가 먼저 볼 강(1LLL·ZBLL 묶음 강, docs/47 16-81)", () => {
  test("1LLL OLL 강은 「1LLL 소개」와 그 OLL을 쥐는 법을 배우는 CFOP OLL 강을 가리킨다", () => {
    expect(lessonIds("cfop-1lll-o33")).toEqual([
      "cfop-1lll-intro",
      "cfop-oll-tscw",
    ]);
    expect(lessonIds("cfop-1lll-o1")).toEqual([
      "cfop-1lll-intro",
      "cfop-oll-dot",
    ]);
  });

  test("「1LLL 소개」는 전체 OLL·PLL 강을, 알아보기 강은 소개와 OLL 알아보기 강을 가리킨다", () => {
    expect(lessonIds("cfop-1lll-intro")).toEqual(["cfop-full"]);
    expect(lessonIds("cfop-1lll-recognize")).toEqual([
      "cfop-1lll-intro",
      "cfop-oll-recognize",
    ]);
  });

  test("ZBLL 묶음 강은 「ZBLL 소개」와 그 묶음의 COLL 강을 가리킨다", () => {
    expect(lessonIds("zz-zbll-t2")).toEqual(["zz-zbll-intro", "zz-coll-t"]);
    expect(lessonIds("zz-zbll-recognize")).toEqual(["zz-zbll-intro"]);
  });

  test("먼저 볼 강으로 적은 id는 모두 있는 강이다", () => {
    const missing = COURSES.flatMap((c) =>
      c.lessons.flatMap((l) =>
        (l.before ?? [])
          .filter((id) => !findLesson(id))
          .map((id) => `${l.id} → ${id}`),
      ),
    );
    expect(missing).toEqual([]);
  });
});
