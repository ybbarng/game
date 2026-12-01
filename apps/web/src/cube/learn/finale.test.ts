// 강의 끝 「처음부터 끝까지」 강(finale.ts, docs/47 16-47·16-48): 루·ZZ·야우·페트루스는 차례 고르기가 해법 지도 걸음
// 이름 그대로, 섞인 큐브는 그 해법이 쥐는 방향대로, 해 보기 쪽 글에 쥐는 법이 있다.
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { courseById, METHOD_COURSES } from "./courses";
import { stepStart } from "./judge";
import { courseOwner } from "./method-lessons";
import { edgeById, type MapEdge } from "./solve-map";
import type { Course, Lesson } from "./types";

const finaleOf = (c: Course): Lesson | undefined =>
  c.lessons.find((l) => l.id === `${c.id}-finale`);
const quizOf = (l: Lesson) => l.steps.find((s) => s.kind === "quiz");
const tryOf = (l: Lesson) => l.steps.find((s) => s.kind === "try");

/** 면(U R F D L B) 가운데 칸의 색(엔진 색 번호: 0 흰 2 초록 3 노랑) */
const centerOf = (s: PuzzleState, face: number) =>
  faceColors(3, s)[face * 9 + 4] as number;

describe("「처음부터 끝까지」 강", () => {
  it("루·ZZ·야우에 새로 붙고, 5×5는 마지막 강이 끝까지 해 보기를 가져 붙이지 않는다", () => {
    for (const id of ["roux", "zz", "444-yau", "petrus"]) {
      const c = courseById(id) as Course;
      expect(c.lessons.at(-1)?.id, id).toBe(`${id}-finale`);
    }
    const five = courseById("555-reduction") as Course;
    expect(finaleOf(five)).toBeUndefined();
    const last = five.lessons.at(-1);
    expect(last?.id).toBe("555-as-333");
    expect(
      last?.steps.some(
        (s) =>
          s.kind === "try" &&
          s.goal === "solved" &&
          s.setup !== undefined &&
          "rule" in s.setup &&
          s.setup.rule === "5x5-random",
      ),
    ).toBe(true);
  });

  it("루·ZZ·야우·페트루스: 차례 고르기 답은 해법 지도 걸음 이름을 차례대로 이은 것", () => {
    for (const id of ["roux", "zz", "444-yau", "petrus"]) {
      const c = courseById(id) as Course;
      const owner = courseOwner(id);
      const titles = owner?.edges.map((e) => (edgeById(e) as MapEdge).title);
      const q = quizOf(finaleOf(c) as Lesson)?.quiz;
      expect(q?.choices[q.answer], id).toBe(titles?.join(" → "));
    }
  });

  it("섞기 규칙은 그 해법이 쥐는 방향대로: 루·ZZ는 흰 면 아래·초록 앞, 페트루스는 노란 면 위·초록 앞", () => {
    for (const id of ["roux", "zz", "petrus"]) {
      const l = finaleOf(courseById(id) as Course) as Lesson;
      const t = tryOf(l);
      for (const seed of [1, 2, 3]) {
        const s = stepStart(l, t as NonNullable<typeof t>, seed);
        expect([centerOf(s, 0), centerOf(s, 3), centerOf(s, 2)], id).toEqual([
          3, 0, 2,
        ]);
      }
    }
    const yau = finaleOf(courseById("444-yau") as Course) as Lesson;
    expect(tryOf(yau)?.setup).toEqual({ rule: "4x4-random" });
  });

  it("해 보기 쪽 글에 차례와 쥐는 법이 있고, 이 강의에 없는 단계는 어디서 보는지도 있다", () => {
    for (const c of METHOD_COURSES) {
      const l = finaleOf(c);
      if (!l) continue;
      const q = quizOf(l)?.quiz;
      const body = tryOf(l)?.body ?? "";
      const order = q?.choices[q.answer] ?? "";
      expect(body, c.id).toContain(`(${order})`);
      // 쥐는 법 한 문장: 무엇을 위·아래로 두는지, 무엇부터 하는지
      expect(body, c.id).toMatch(/(위|윗면|아래)/);
      const why = q?.why ?? "";
      const elsewhere = /[^.]*강의에 있어요\./.exec(why)?.[0]?.trim();
      if (elsewhere) expect(body, c.id).toContain(elsewhere);
    }
  });
});
