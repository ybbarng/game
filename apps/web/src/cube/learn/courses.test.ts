// 「먼저 배우면 좋아요」 표(courses.ts REQUIRES): 3×3 큰 길 차례(docs/standing-rules.md 1절, docs/60 3절)와 순환 없음.
import { describe, expect, it } from "vitest";

import { COURSES, courseById, REQUIRES } from "./courses";

/** 이 강의에서 「먼저 배우면 좋아요」를 거슬러 올라간 사슬(가까운 것부터 처음 하나씩) */
function chainOf(id: string): string[] {
  const out: string[] = [];
  let at = REQUIRES[id]?.[0];
  while (at && !out.includes(at)) {
    out.push(at);
    at = REQUIRES[at]?.[0];
  }
  return out;
}

describe("먼저 배우면 좋아요 표", () => {
  it("3×3 큰 길: CFOP ← 2단계 OLL·PLL ← 3×3 십자와 F2L ← 3×3 처음 맞추기", () => {
    expect(chainOf("cfop")).toEqual([
      "333-2look",
      "333-cross-f2l",
      "333-beginner",
    ]);
  });

  it("가리키는 강의는 모두 있는 강의다", () => {
    const missing = Object.entries(REQUIRES).flatMap(([id, xs]) =>
      [id, ...xs].filter((x) => !courseById(x)),
    );
    expect(missing).toEqual([]);
  });

  it("어느 강의에서 거슬러 올라가도 제자리로 돌아오지 않는다(순환 없음)", () => {
    const cyclic: string[] = [];
    const walk = (id: string, path: string[]) => {
      for (const next of REQUIRES[id] ?? []) {
        if (path.includes(next)) cyclic.push([...path, next].join(" → "));
        else walk(next, [...path, next]);
      }
    };
    for (const c of COURSES) walk(c.id, [c.id]);
    expect(cyclic).toEqual([]);
  });

  it("2단계 OLL·PLL은 3×3 십자와 F2L 강의 바로 다음이다", () => {
    expect(REQUIRES["333-2look"]).toEqual(["333-cross-f2l"]);
    expect(REQUIRES["333-cross-f2l"]).toEqual(["333-beginner"]);
  });
});
