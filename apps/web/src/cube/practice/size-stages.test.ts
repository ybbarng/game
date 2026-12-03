import { applyMoves, parseMoves } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { notationKeymap, twoHandKeymap } from "../input/keymaps";
import { keysForMove } from "../keys/move-keys";
import { runStage222, stepMoves222 } from "../learn/beginner-path-222";
import { goalMet } from "../learn/judge";
import { algTokens } from "../learn/notation";
import { MORE_STAGES } from "./method-stages";
import { choicesOf } from "./pick-alg";
import { alignPrefix, caseStart, SHAPE_TURNS } from "./problem";
import { CUBIE_STAGES, SIZE_STAGES, stagesForSize } from "./size-stages";
import { PRACTICE_STAGES } from "./stages";
import { stageSize } from "./types";

describe("Cubie 공식 연습: 크기마다 단계", () => {
  it("크기마다 그 크기 강의 단계만 보인다", () => {
    const ids = (n: number) => stagesForSize(n).map((s) => s.id);
    expect(ids(2)).toEqual([
      "222-top-face",
      "222-top-layer",
      "222-from333-place",
      "222-from333-twist",
      "ortega-oll",
      "ortega-pbl",
    ]);
    // 사이트 공식 연습 단계와 다른 해법 단계를 해법 카드 차례로 잇는다
    expect(ids(3)).toEqual([
      ...PRACTICE_STAGES.filter((s) => s.method === "beginner").map(
        (s) => s.id,
      ),
      ...MORE_STAGES.filter(
        (s) => s.method === "twist-first" || s.method === "one-alg",
      ).map((s) => s.id),
      ...PRACTICE_STAGES.filter((s) => s.method === "cfop").map((s) => s.id),
      ...MORE_STAGES.filter((s) => s.method === "roux").map((s) => s.id),
      "zz-eo",
      "zz-pair",
      "zzc-coll",
      "pt-222",
      "pt-223",
      "pt-eo",
      "pt-f2l",
      "cf-corners",
      "cf-edges",
    ]);
    expect(ids(4)).toEqual([
      "444-edge-pairs",
      "parity-4x4",
      "yau-cross3",
      "yau-side",
      "yau-last",
    ]);
    expect(ids(5)).toEqual(["555-edge-pairs", "edges-5x5"]);
    expect(ids(6)).toEqual(["6-edge-pairs", "6-rabbits"]);
    expect(ids(7)).toEqual(["7-edge-pairs", "7-rabbits"]);
  });

  it("크기를 바꾸면 연습 내용(단계와 상황)이 바뀐다", () => {
    const cases = (n: number) =>
      stagesForSize(n).flatMap((s) => s.cases.map((c) => c.id));
    const sizes = [2, 3, 4, 5, 6, 7];
    for (const a of sizes)
      for (const b of sizes)
        if (a !== b)
          expect(
            cases(a).filter((id) => cases(b).includes(id)),
            `${a}×${a} · ${b}×${b}`,
          ).toEqual([]);
  });

  it("상황 수: 2×2 윗면 5·위 층 자리 2·3×3을 아는 사람 코너 자리 4·코너 방향 1·오르테가 OLL 7·PBL 5, 4×4 엣지 짝 2·패리티 2, 5×5 엣지 짝 2·마지막 두 엣지 2, 6×6 2·1, 7×7 2·2", () => {
    expect(SIZE_STAGES.map((s) => [s.id, s.cases.length])).toEqual([
      ["222-top-face", 5],
      ["222-top-layer", 2],
      ["222-from333-place", 4],
      ["222-from333-twist", 1],
      ["ortega-oll", 7],
      ["ortega-pbl", 5],
      ["444-edge-pairs", 2],
      ["parity-4x4", 2],
      ["yau-cross3", 6],
      ["yau-side", 4],
      ["yau-last", 9],
      ["555-edge-pairs", 2],
      ["edges-5x5", 2],
      ["6-edge-pairs", 2],
      ["6-rabbits", 1],
      ["7-edge-pairs", 2],
      ["7-rabbits", 2],
    ]);
  });

  it("단계 id와 상황 id가 겹치지 않는다", () => {
    const stages = CUBIE_STAGES.map((s) => s.id);
    expect(new Set(stages).size).toBe(stages.length);
    const cases = CUBIE_STAGES.flatMap((s) => s.cases.map((c) => c.id));
    expect(new Set(cases).size).toBe(cases.length);
  });

  // 시작 모양은 상황 자체, 공식은 사람마다 다르게 고르므로 고를 수 있는 모든 공식이 그 크기 큐브에서 같은 모양을 풀어야 한다
  it("모든 크기·단계·상황·후보·윗면 돌리기에서, 맞춤을 붙인 공식이 그 크기 큐브의 시작 모양을 목표까지 푼다", () => {
    const fails: string[] = [];
    let checked = 0;
    for (const stage of SIZE_STAGES) {
      const n = stageSize(stage);
      for (const c of stage.cases)
        for (const alg of choicesOf(c))
          for (const turn of stage.auf ? SHAPE_TURNS : [""]) {
            checked++;
            const start = caseStart(stage, c, turn);
            const pre = alignPrefix(stage, c, start, alg);
            if (pre === null) {
              fails.push(`${stage.id} ${c.id} [${turn}] ${alg}`);
              continue;
            }
            const end = applyMoves(n, start, parseMoves(n, `${pre} ${alg}`));
            if (!goalMet(n, end, stage.goal(c)))
              fails.push(`${stage.id} ${c.id} [${turn}] ${pre} ${alg}`);
          }
    }
    expect(fails).toEqual([]);
    expect(checked).toBeGreaterThan(70);
  });

  // 2×2 처음 맞추기: 시작 큐브에서 강의 경우별 정해진 길(beginner-path-222.ts)이 내는 수 = 보이는 공식
  for (const [stageId, path] of [
    ["222-top-face", "top-face"],
    ["222-top-layer", "top-layer"],
  ] as const) {
    const stage = SIZE_STAGES.find((s) => s.id === stageId);
    for (const c of stage?.cases ?? [])
      it(`2×2 ${stage?.title} · ${c.id}: 강의 정해진 길과 같은 공식`, () => {
        if (!stage) throw new Error(stageId);
        const moves = runStage222(path, caseStart(stage, c))
          .steps.map(stepMoves222)
          .join(" ");
        expect(moves).toBe(c.algs[0]);
      });
  }

  it("4×4·5×5 엣지 짝 공식은 센터를 지키고 엣지만 묶는다(시작 모양은 센터가 맞고 엣지가 풀림)", () => {
    for (const id of [
      "444-edge-pairs",
      "555-edge-pairs",
      "6-edge-pairs",
      "7-edge-pairs",
    ]) {
      const stage = SIZE_STAGES.find((s) => s.id === id);
      if (!stage) throw new Error(id);
      for (const c of stage.cases) {
        const start = caseStart(stage, c);
        expect(goalMet(stageSize(stage), start, "centers"), c.id).toBe(true);
        expect(goalMet(stageSize(stage), start, "edges-paired"), c.id).toBe(
          false,
        );
      }
    }
  });

  it("모든 공식의 수마다 그 크기의 두 손·표기 배치에 키가 있다(따라 치기로 칠 수 있다)", () => {
    const missing: string[] = [];
    for (const km of [twoHandKeymap(), notationKeymap()])
      for (const stage of SIZE_STAGES)
        for (const c of stage.cases)
          for (const alg of choicesOf(c))
            for (const t of algTokens(alg))
              if (!keysForMove(km, stageSize(stage), t)?.length)
                missing.push(`${km.preset} ${stage.id} ${t}`);
    expect(missing).toEqual([]);
  });

  it("시작 모양에는 아직 목표가 이뤄져 있지 않다", () => {
    for (const stage of SIZE_STAGES)
      for (const c of stage.cases)
        for (const turn of stage.auf ? SHAPE_TURNS : [""])
          expect(
            goalMet(stageSize(stage), caseStart(stage, c, turn), stage.goal(c)),
            `${stage.id} ${c.id} [${turn}]`,
          ).toBe(false);
  });
});
