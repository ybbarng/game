import { describe, expect, it } from "vitest";
import { ALL_ALG_CASES, COURSES } from "../index";
import { isMethodGoal } from "../judge-methods";
import { invertAlg } from "../notation";
import { GOALS, MASKS, SCRAMBLE_RULES } from "../types";
import { goalMet } from "./goals";
import { apply, invert, parseMove, solved, tokens } from "./sim";

const steps = COURSES.flatMap((c) =>
  c.lessons.flatMap((l) =>
    l.steps.map((s) => ({ course: c, lesson: l, step: s })),
  ),
);

describe("배우기 과정", () => {
  it("단원 id가 겹치지 않고, 단원 크기가 과정이 보이는 크기 가운데 하나다", () => {
    const ids = COURSES.flatMap((c) => c.lessons.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COURSES) {
      // 두 크기에 보이는 과정(6×6·7×7로 넓히기)은 대표 크기(size)도 그 가운데 하나다
      const sizes = c.sizes ?? [c.size];
      expect(sizes, c.id).toContain(c.size);
      for (const l of c.lessons) expect(sizes, l.id).toContain(l.size);
    }
  });

  it("단계 모양: 시연은 공식, 해보기는 상황과 목표가 있다", () => {
    for (const { lesson, step } of steps) {
      const where = `${lesson.id}: ${step.body.slice(0, 20)}`;
      expect(step.body.length, where).toBeGreaterThan(0);
      if (step.kind === "demo") expect(step.alg, where).toBeDefined();
      if (step.kind === "try") {
        // 시작 상황: 공식·섞기 규칙(`setup`)이나 묶음 섞기(`cases`, 전체 OLL·PLL 묶음 강) 가운데 하나
        expect(step.setup ?? step.cases, where).toBeDefined();
        expect(step.goal, where).toBeDefined();
      }
      if (step.goal !== undefined) expect(step.goal in GOALS, where).toBe(true);
      if (step.mask !== undefined) expect(step.mask in MASKS, where).toBe(true);
      if (step.setup !== undefined && "rule" in step.setup)
        expect(step.setup.rule in SCRAMBLE_RULES, where).toBe(true);
    }
  });

  it("모든 공식이 그 크기 큐브에서 읽힌다", () => {
    // 읽히는지는 크기와 수 글자만으로 정해진다. 강 글의 수십만 수를 되풀이해 읽지 않고 크기마다 다른 글자만 한 번씩 읽는다
    const first = new Map<string, { size: number; t: string; where: string }>();
    for (const { lesson, step } of steps) {
      const algs = [
        step.alg,
        step.setup !== undefined && "alg" in step.setup
          ? step.setup.alg
          : undefined,
      ];
      for (const a of algs) {
        if (a === undefined) continue;
        for (const t of tokens(a)) {
          const key = `${lesson.size} ${t}`;
          if (!first.has(key))
            first.set(key, { size: lesson.size, t, where: lesson.id });
        }
      }
    }
    expect(first.size).toBeGreaterThan(0);
    for (const { size, t, where } of first.values())
      expect(() => parseMove(t, size), `${where}: ${t}`).not.toThrow();
  });

  // 2×2·3×3 해보기: 상황에서는 목표가 아직 안 됐고, 모범 답을 하면 된다
  const checkable = steps.filter(
    ({ lesson, step }) =>
      step.kind === "try" &&
      (lesson.size === 2 || lesson.size === 3) &&
      // 다른 해법 목표(루·ZZ 등)는 엔진 판정 시험(judge.test.ts)이 본다
      !isMethodGoal(step.goal ?? "") &&
      // 그림 큐브 목표는 이 시뮬레이터가 센터 방향을 보지 않아 엔진 판정으로 본다(picture-lessons.test.ts)
      step.goal !== "picture-solved" &&
      step.setup !== undefined &&
      "alg" in step.setup &&
      step.alg !== undefined,
  );

  it("2×2·3×3 해보기가 서른 개 넘게 있다", () => {
    expect(checkable.length).toBeGreaterThan(30);
  });

  it.each(
    checkable.map(({ lesson, step }) => ({
      id: lesson.id,
      size: lesson.size as 2 | 3,
      step,
    })),
  )("$id 해보기: 상황 → 모범 답 → 목표", ({ size, step }) => {
    const setup = (step.setup as { alg: string }).alg;
    const goal = step.goal as keyof typeof GOALS;
    const start = apply(solved(3), setup);
    expect(goalMet(goal, start, size), `처음부터 목표: ${step.body}`).toBe(
      false,
    );
    expect(
      goalMet(goal, apply(start, step.alg as string), size),
      step.body,
    ).toBe(true);
  });
});

describe("공식 문자열", () => {
  it("자료의 invertAlg는 시뮬레이터의 거꾸로와 같다", () => {
    for (const c of ALL_ALG_CASES)
      for (const a of c.algs) expect(invertAlg(a)).toBe(invert(a));
  });

  it("상황 id가 겹치지 않는다", () => {
    const ids = ALL_ALG_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
