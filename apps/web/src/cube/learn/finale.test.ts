// 강의 끝 「처음부터 끝까지」 강(finale.ts, docs/47 16-47·16-48·16-49): 모든 강의의 차례 고르기가 해법 지도 걸음
// 이름 그대로, 섞인 큐브는 그 해법이 쥐는 방향대로, 해 보기 쪽 글에 쥐는 법이 있다.
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { courseById, findLesson, METHOD_COURSES } from "./courses";
import { stepStart } from "./judge";
import { courseOwner } from "./method-lessons";
import { edgeById, type MapEdge } from "./solve-map";
import type { Course, Lesson } from "./types";

/** 지도 걸음 이름이 길 꼬리표인 강의(차례 고르기는 걸음이 가리키는 강 제목과 맞춘다) */
const ONE_ALG_TAGGED = new Set(["333-one-alg"]);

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

  it("「처음부터 끝까지」가 붙은 모든 강의: 차례 고르기 답은 해법 지도 걸음 이름을 차례대로 이은 것", () => {
    const withFinale = METHOD_COURSES.filter((c) => finaleOf(c));
    expect(withFinale.length).toBeGreaterThanOrEqual(12);
    const differ = withFinale.flatMap((c) => {
      const titles = courseOwner(c.id)?.edges.map((e) => {
        const edge = edgeById(e) as MapEdge;
        // 공식 하나로 맞추기의 지도 걸음 이름은 단계 이름이 아니라 길 꼬리표(「트위스트 1~5번」, 쓰는 법, docs/56 3-1)라
        // 그 걸음이 가리키는 강 제목(사용자가 정한 단계 이름 「첫 층 코너」 등)과 맞춘다(docs/47 16-49)
        if (ONE_ALG_TAGGED.has(c.id))
          return findLesson(edge.lessons[0] as string)?.lesson.title;
        return edge.title;
      });
      const map = titles?.join(" → ") ?? "(해법 지도 주인 카드 없음)";
      const q = quizOf(finaleOf(c) as Lesson)?.quiz;
      const said = q?.choices[q.answer];
      return said === map ? [] : [`${c.id}: ${said} ≠ 지도 ${map}`];
    });
    expect(differ).toEqual([]);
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
