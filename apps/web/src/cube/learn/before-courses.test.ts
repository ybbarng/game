import { describe, expect, test } from "vitest";

import { beforeCourses, courseById } from "./courses";
import type { Course } from "./types";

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
