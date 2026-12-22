import { applyMoves, type CubeMove, parseMoves } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { ll1AlgCases } from "./algs-1lll";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { COLL_CASES } from "./algs-coll";
import { OLL_CASES } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import { ZBLL_CASES } from "./algs-zbll";
import { goalMet } from "./judge";
import { LL_GROUPS, llGroup, llGroupSetup, llGroupsOf } from "./ll-groups";
import {
  lessonStepIsRandom,
  lessonStepStart,
  stateForCases,
} from "./step-start";
import { parseTrainTarget, targetLabel } from "./train-target";
import type { Lesson, LessonStep } from "./types";

const n = 3;
const TURNS = ["", "U", "U2", "U'"];
const ALL = [...OLL_CASES, ...PLL_CASES];
const WITH_COLL = [...ALL, ...COLL_CASES, ...ZBLL_CASES, ...ll1AlgCases()];

type Goal = "oll" | "ll" | "yellow-corners";

const FIRST_ALG = new Map(WITH_COLL.map((c) => [c.id, c.algs[0]]));
/** 경우 공식의 수(경우마다 한 번만 읽는다) */
const movesOf = new Map<string, CubeMove[]>();
function algMoves(id: string): CubeMove[] {
  let m = movesOf.get(id);
  if (!m) {
    const alg = FIRST_ALG.get(id);
    if (alg === undefined) throw new Error(`공식이 없는 경우: ${id}`);
    m = parseMoves(n, alg);
    movesOf.set(id, m);
  }
  return m;
}

/** 이 상태를 경우 공식 하나(앞 윗면 돌리기 포함)가 끝내나 */
function solves(state: PuzzleState, goal: Goal) {
  const turned = TURNS.map((t) => applyMoves(n, state, parseMoves(n, t)));
  return (id: string) =>
    turned.some((s) => goalMet(n, applyMoves(n, s, algMoves(id)), goal));
}

/** 이 상태를 그 묶음의 어느 경우 공식이 끝내나. 끝내는 경우 id들 */
const solvedBy = (state: PuzzleState, ids: readonly string[], goal: Goal) =>
  ids.filter(solves(state, goal));

describe("전체 OLL·PLL 묶음", () => {
  it("묶음을 합치면 OLL 57·PLL 21이 빠짐없이 한 번씩", () => {
    const ids = LL_GROUPS.filter(
      (g) => g.set === "oll" || g.set === "pll",
    ).flatMap((g) => g.caseIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ALL.map((c) => c.id).sort());
    expect(llGroupsOf("pll")).toHaveLength(5);
    expect(llGroupsOf("oll")).toHaveLength(8);
  });

  it("이름표는 사이트 모양 묶음 이름을 잇는다(강 제목은 쓰지 않는다)", () => {
    expect(llGroup("pll-corners")?.label).toBe("코너 블럭만 바꿈");
    expect(llGroup("oll-tscw")?.label).toBe("T 모양 · 네모 · C 모양 · W 모양");
    expect(llGroup("oll-bolt")?.label).toBe("작은 번개 · 큰 번개");
    for (const g of LL_GROUPS) expect(g.label, g.key).not.toBe("");
  });
});

describe("2단계 OLL·PLL 걸음 묶음", () => {
  it("네 걸음을 합치면 2단계 OLL 10·PLL 6이 빠짐없이 한 번씩이고, 걸음마다 자료의 모양 묶음과 같다", () => {
    const oll = llGroupsOf("2look-oll");
    const pll = llGroupsOf("2look-pll");
    expect(oll.map((g) => g.key)).toEqual([
      "2look-oll-edges",
      "2look-oll-corners",
    ]);
    expect(pll.map((g) => g.key)).toEqual([
      "2look-pll-corners",
      "2look-pll-edges",
    ]);
    for (const [groups, data] of [
      [oll, TWO_LOOK_OLL],
      [pll, TWO_LOOK_PLL],
    ] as const) {
      const ids = groups.flatMap((g) => g.caseIds);
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual(data.map((c) => c.id).sort());
      for (const g of groups)
        for (const id of g.caseIds)
          expect(`${g.set}-${data.find((c) => c.id === id)?.group}`, id).toBe(
            g.key,
          );
    }
  });

  it("이름표는 해법 카드 띠 칸 이름이고, 훈련 주소 group이 그 걸음 경우만 고른다", () => {
    expect(
      [
        "2look-oll-edges",
        "2look-oll-corners",
        "2look-pll-corners",
        "2look-pll-edges",
      ].map((k) => llGroup(k)?.label),
    ).toEqual(["노란 십자", "노란 면", "코너 자리", "엣지 자리"]);
    const t = parseTrainTarget(
      "?set=2look-pll&group=2look-pll-corners&mode=check",
      TWO_LOOK_PLL,
      "2look-pll",
    );
    expect(t).toEqual({
      cases: ["2look-pll-headlights", "2look-pll-diagonal"],
      groups: ["2look-pll-corners"],
      check: true,
    });
    expect(targetLabel(t, TWO_LOOK_PLL, "2look-pll")).toBe("코너 자리");
  });
});

describe("묶음 섞기(해 보기 쪽의 cases)", () => {
  it("묶음 섞기 해 보기는 무작위 상황으로 치고, 쪽 시작 상황이 그 섞기다", () => {
    const step = {
      kind: "try",
      goal: "ll",
      cases: llGroupSetup("pll-g"),
    } as unknown as LessonStep;
    const lesson = { id: "x", size: 3, steps: [step] } as unknown as Lesson;
    expect(lessonStepIsRandom(step)).toBe(true);
    expect(Array.from(lessonStepStart(lesson, step, 9).perm)).toEqual(
      Array.from(stateForCases("pll", llGroupSetup("pll-g").ids, 9).perm),
    );
    // 공식으로 만든 쪽은 그대로 무작위가 아니다
    expect(
      lessonStepIsRandom({ kind: "try", setup: { alg: "R" } } as LessonStep),
    ).toBe(false);
  });

  it("모든 묶음: F2L이 맞고, 그 묶음 경우 공식으로 끝나며, 아직 끝난 상태는 아니다", () => {
    // 2단계 걸음 강은 묶음 섞기 대신 앞 걸음까지 맞춘 섞기(규칙 setup)로 해 본다
    for (const g of LL_GROUPS.filter((x) => !x.set.startsWith("2look"))) {
      const goal =
        g.set === "pll" || g.set === "zbll" || g.set === "1lll"
          ? "ll"
          : g.set === "coll"
            ? "yellow-corners"
            : "oll";
      // ZBLL 묶음은 40개, 1LLL 묶음은 50개라 씨앗을 줄인다(묶음마다 경우가 고루 나오는지는 아래 씨앗 시험이 PLL로 본다)
      const seeds = g.set === "zbll" || g.set === "1lll" ? 2 : 12;
      for (let seed = 1; seed <= seeds; seed++) {
        const s = stateForCases(g.set, g.caseIds, seed);
        expect(goalMet(n, s, "f2l"), `${g.key} ${seed}`).toBe(true);
        expect(goalMet(n, s, goal), `${g.key} ${seed}`).toBe(false);
        // 끝내는 공식이 하나라도 있으면 된다(찾으면 나머지 공식은 쳐 보지 않는다)
        expect(g.caseIds.some(solves(s, goal)), `${g.key} ${seed}`).toBe(true);
      }
    }
  });

  it("같은 씨앗이면 같은 상황이고, 씨앗을 바꾸면 묶음의 경우가 고루 나온다", () => {
    const g = llGroup("pll-adjacent");
    if (!g) throw new Error("묶음 없음");
    const a = stateForCases("pll", g.caseIds, 42);
    const b = stateForCases("pll", g.caseIds, 42);
    expect(Array.from(a.perm)).toEqual(Array.from(b.perm));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++)
      for (const id of solvedBy(
        stateForCases("pll", g.caseIds, seed),
        g.caseIds,
        "ll",
      ))
        seen.add(id);
    expect([...seen].sort()).toEqual([...g.caseIds].sort());
  });

  it("묶음 밖 경우는 나오지 않는다(코너만 바꾸는 묶음을 엣지만 바꾸는 공식으로는 끝낼 수 없다)", () => {
    const corners = llGroup("pll-corners")?.caseIds ?? [];
    const edges = llGroup("pll-edges")?.caseIds ?? [];
    for (let seed = 1; seed <= 20; seed++)
      expect(
        solvedBy(stateForCases("pll", corners, seed), edges, "ll"),
      ).toEqual([]);
  });

  it("경우가 없는 묶음 섞기는 알린다", () => {
    expect(() => stateForCases("pll", ["oll-21"], 1)).toThrow();
  });
});
