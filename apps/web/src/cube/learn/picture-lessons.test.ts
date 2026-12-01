import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { centerTurnsToFix } from "../picture/centers";
import { courseById, findLesson } from "./courses";
import { goalMet } from "./judge";
import { ruleAnswer } from "./lessons-picture";
import { CENTER_LOOP, PICTURE_LESSON } from "./solve-map";

const lesson = findLesson(PICTURE_LESSON)?.lesson;
const at = (alg: string) => applyMoves(3, solvedCube(3), parseMoves(3, alg));

describe("「센터 방향 맞추기」 강(docs/55 3절 6번)", () => {
  it("그림 큐브 강이고 지도 「센터 방향」 고리가 이 강을 연다", () => {
    expect(lesson?.title).toBe("센터 방향 맞추기");
    expect(lesson?.picture).toBe(true);
    expect(CENTER_LOOP.lesson).toBe(PICTURE_LESSON);
    expect(courseById("333-picture")?.lessons.map((l) => l.id)).toEqual([
      PICTURE_LESSON,
    ]);
  });

  const tries = (lesson?.steps ?? []).filter((s) => s.kind === "try");

  it("해 보기 둘은 센터 방향까지 맞춰야 통과한다", () => {
    expect(tries.map((s) => s.goal)).toEqual([
      "picture-solved",
      "picture-solved",
    ]);
  });

  it.each(tries.map((s, i) => [i, s] as const))(
    "해 보기 %i: 상황은 조각만 맞고, 모범 답(강 규칙이 친 수)을 치면 센터까지 맞는다",
    (_, s) => {
      const setup = (s.setup as { alg: string }).alg;
      const start = at(setup);
      expect(goalMet(3, start, "solved")).toBe(true);
      expect(goalMet(3, start, "picture-solved")).toBe(false);
      expect(s.alg).toBe(ruleAnswer(setup));
      const end = applyMoves(3, start, parseMoves(3, s.alg as string));
      expect(goalMet(3, end, "picture-solved")).toBe(true);
    },
  );

  it("시연·한 수 해 보기는 상황에서 공식을 치면 센터까지 맞는다", () => {
    for (const s of lesson?.steps ?? []) {
      if ((s.kind !== "demo" && s.kind !== "turn") || !s.setup) continue;
      const start = at((s.setup as { alg: string }).alg);
      const end = applyMoves(3, start, parseMoves(3, s.alg as string));
      expect(goalMet(3, end, "picture-solved"), s.body).toBe(true);
    }
  });

  it("고르기 그림 셋은 모두 조각이 맞고 정답(첫째)만 센터까지 맞으며, 둘째는 초록 면 센터만 반 바퀴 돌았다", () => {
    const quiz = lesson?.steps.find((s) => s.quiz?.pictures)?.quiz;
    const states = (quiz?.pictures ?? []).map((p) => at(p.alg));
    expect(states.map((s) => goalMet(3, s, "solved"))).toEqual([
      true,
      true,
      true,
    ]);
    expect(states.map((s) => goalMet(3, s, "picture-solved"))).toEqual([
      true,
      false,
      false,
    ]);
    expect(quiz?.answer).toBe(0);
    expect(centerTurnsToFix(states[1] as PuzzleState)).toEqual([
      0, 0, 2, 0, 0, 0,
    ]);
  });

  it("공식 덩어리를 이으면 공식과 같다", () => {
    for (const s of lesson?.steps ?? [])
      if (s.chunks) expect(s.chunks.map((c) => c.moves).join(" ")).toBe(s.alg);
  });
});
