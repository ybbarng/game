import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, test } from "vitest";

import { COURSES, findLesson } from "./courses";
import { realSetup } from "./real-setup";
import { lessonStepStart } from "./step-start";
import type { Lesson } from "./types";

const same = (a: PuzzleState, b: PuzzleState) =>
  a.perm.every((v, i) => v === b.perm[i]) &&
  a.twist.every((v, i) => v === b.twist[i]);

/** 말 한 줄 → 수(move-words.ts의 거꾸로). 화면에 보이는 말만으로 실물 큐브를 돌렸을 때를 흉내 낸다 */
const FACE: Record<string, string> = {
  윗면을: "U",
  아랫면을: "D",
  "오른쪽 면을": "R",
  "왼쪽 면을": "L",
  앞면을: "F",
  뒷면을: "B",
};
/** 작은따옴표 수일 때 그 면의 줄이 가는 쪽 */
const PRIME_SIDE: Record<string, string> = {
  U: "오른쪽",
  D: "왼쪽",
  R: "아래",
  L: "위",
  F: "왼쪽",
  B: "오른쪽",
};
function lineToMove(line: string): string {
  const half = /^(.+) 반 바퀴 돌려요\.$/.exec(line);
  if (half) return `${FACE[half[1] as string]}2`;
  const m = /^.+줄이 (\S+?)(?:으로|로) 가게 (.+) 한 번 돌려요\.$/.exec(line);
  if (!m) throw new Error(`말을 읽지 못했다: ${line}`);
  const face = FACE[m[2] as string] as string;
  return PRIME_SIDE[face] === m[1] ? `${face}'` : face;
}

const steps = COURSES.flatMap((c) =>
  c.lessons.flatMap((l) =>
    l.steps.map((s, i) => ({
      lesson: l,
      step: s,
      where: `${l.id} ${i + 1}쪽`,
    })),
  ),
);
const lesson = (id: string) => findLesson(id)?.lesson as Lesson;

describe("내 큐브로 같은 상황 만들기(2026-12-05 처음 온 사람 점검)", () => {
  test("보이는 수를 맞춘 큐브에 치면 화면의 시작 상황과 같다(모든 강의 시연·해 보기·따라 하기, 엔진으로)", () => {
    let checked = 0;
    for (const { lesson, step, where } of steps) {
      const r = realSetup(lesson, step);
      if (!r || r.kind === "random") continue;
      const n = lesson.size;
      const alg =
        r.kind === "solved"
          ? ""
          : r.kind === "moves"
            ? r.alg
            : r.lines.map(lineToMove).join(" ");
      const made = applyMoves(n, solvedCube(n), parseMoves(n, alg));
      expect(same(made, lessonStepStart(lesson, step, 1)), where).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(300);
  });

  test("표기를 배우기 전 강(2강)은 수마다 말로, 표기 읽기(3강)부터는 공식으로", () => {
    const pieces = lesson("333-piece-moves");
    const tries = pieces.steps.filter((s) => s.kind === "try");
    expect(tries.map((s) => realSetup(pieces, s))).toEqual([
      expect.objectContaining({
        kind: "words",
        lines: ["앞면 윗줄이 왼쪽으로 가게 윗면을 한 번 돌려요."],
      }),
      expect.objectContaining({ kind: "words" }),
      expect.objectContaining({ kind: "words" }),
    ]);
    const notation = lesson("333-notation");
    const t = notation.steps.find((s) => s.kind === "try");
    expect(t && realSetup(notation, t)).toMatchObject({
      kind: "moves",
      alg: "R",
    });
  });

  test("무작위로 섞는 쪽은 손으로 섞으라고(모두 섞음과 앞 단계까지 맞춘 상황을 갈라), 보기만 하는 쪽은 안내가 없다", () => {
    const finale = lesson("333-beginner-finale");
    const t = finale.steps.find((s) => s.kind === "try");
    expect(t && realSetup(finale, t)).toMatchObject({
      kind: "random",
      lead: expect.stringContaining("고루 섞은 뒤"),
    });
    const partly = steps.find(
      (s) =>
        s.step.kind === "try" &&
        s.step.setup &&
        "rule" in s.step.setup &&
        !s.step.setup.rule.includes("random"),
    );
    expect(partly && realSetup(partly.lesson, partly.step)).toMatchObject({
      kind: "random",
      lead: expect.stringContaining("앞 단계까지 맞추고"),
    });
    const quiz = steps.find((s) => s.step.kind === "quiz");
    expect(quiz && realSetup(quiz.lesson, quiz.step)).toBeNull();
  });
});
