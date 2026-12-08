import {
  applyMoves,
  cubeTopology,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { caseStart as algCaseStart, caseHold } from "../algs/check";
import { ALG_SETS } from "../learn/alg-sets";
import { LL_CASES } from "../learn/full-ll-picks";
import { makeTrainCase } from "../learn/judge";
import { llCase, llShownState } from "../learn/ll-sheets";
import { TWO_LOOK_GROUPS } from "../learn/two-look-sheets";
import { pictureState } from "./drill";
import { caseStart as trainCaseStart } from "./problem";
import { CUBIE_STAGES } from "./size-stages";
import { PRACTICE_STAGES } from "./stages";
import { setupTurnBack, solvedBySetup } from "./turn-back";
import { stageSize } from "./types";

/** 가운데 칸(센터 블럭 자리, 큰 큐브는 안쪽 센터 모두)이 쥔 방향 맞춘 큐브와 같은 색인가 */
function centersHeld(n: number, s: PuzzleState, hold: string): boolean {
  const held = faceColors(
    n,
    hold ? applyMoves(n, solvedCube(n), parseMoves(n, hold)) : solvedCube(n),
  );
  const have = faceColors(n, s);
  return cubeTopology(n)
    .pieces.filter((p) => p.stickers.length === 1)
    .every(
      (p) => have[p.stickers[0] as number] === held[p.stickers[0] as number],
    );
}

describe("큐브 돌리기 상쇄(docs/47 16-85)", () => {
  it("상황 만들기 수의 드러난 큐브 돌리기를 상쇄한다: 없으면 빈 글, y′ 하나면 y, 가운데 줄·넓게 돌리기만 있으면 상쇄하지 않는다", () => {
    const back = (alg: string) => setupTurnBack(3, parseMoves(3, alg));
    expect([
      back("R U R'"),
      back("R U' y' R U"),
      back("x R' U R' D2 R U' R' D2 R2 x'"),
      back("y2 R z"),
      back("M' U M Rw"),
    ]).toEqual(["", "y", "", "z' y2", ""]);
  });

  it("넓게 돌리기와 큐브 돌리기가 서로 갚아 가운데 칸이 제자리면 상쇄하지 않는다(1LLL·4×4 OLL 패리티)", () => {
    expect([
      setupTurnBack(3, parseMoves(3, "L U L' U' r' U L U' x R' U' F'")),
      setupTurnBack(
        4,
        parseMoves(
          4,
          "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'",
        ),
      ),
    ]).toEqual(["", ""]);
  });

  it("상황 시작 모양·그림을 만드는 모든 곳이 가운데 칸을 쥔 방향에 둔다: 공식 모음 그림, 훈련(가리기·보통), 마지막 층 열람 표, 2단계 표, /cube/train, 공식 연습 그림. 다른 것은 공식 연습의 정한 11상황뿐이다", () => {
    const bad: string[] = [];
    const counts: Record<string, number> = {};
    const see = (
      place: string,
      id: string,
      n: number,
      s: PuzzleState,
      hold: string,
    ) => {
      counts[place] = (counts[place] ?? 0) + 1;
      if (!centersHeld(n, s, hold)) bad.push(`${place} ${id}`);
    };
    for (const set of ALG_SETS) {
      // 2×2는 가운데 칸이 없다
      if (set.size < 3) continue;
      for (const c of set.cases) {
        see("공식 모음", c.id, set.size, algCaseStart(c), caseHold(c));
        for (const mode of ["mask", "normal"] as const)
          see(
            `훈련 ${mode}`,
            c.id,
            set.size,
            makeTrainCase(set, c, mode, 7).state,
            caseHold(c),
          );
      }
    }
    for (const c of LL_CASES)
      see("열람 표", c.id, 3, llShownState(llCase(c.id)), "z2");
    for (const g of TWO_LOOK_GROUPS)
      for (const c of g.cases)
        see(
          "2단계 표",
          c.id,
          3,
          applyMoves(3, solvedCube(3), [
            ...parseMoves(3, "z2"),
            ...solvedBySetup(3, c.alg),
          ]),
          "z2",
        );
    for (const stage of PRACTICE_STAGES)
      for (const c of stage.cases)
        see(
          "/cube/train",
          `${stage.id}/${c.id}`,
          3,
          trainCaseStart(stage, c),
          stage.hold,
        );
    for (const stage of CUBIE_STAGES) {
      const n = stageSize(stage);
      if (n % 2 === 0) continue;
      for (const c of stage.cases)
        see(
          "공식 연습",
          `${stage.id}/${c.id}`,
          n,
          pictureState(stage, c),
          stage.hold,
        );
    }
    // 곳마다 본 상황 수의 하한(2026-12-08 수). 상황이 빠지면 실패한다
    const least: Record<string, number> = {
      "공식 모음": 4078,
      "훈련 mask": 4078,
      "훈련 normal": 4078,
      "열람 표": 78,
      "2단계 표": 16,
      "/cube/train": 178,
      "공식 연습": 391,
    };
    expect(
      Object.entries(least).filter(([k, v]) => (counts[k] ?? 0) < v),
    ).toEqual([]);
    // 공식 연습의 루·코너 먼저 11상황: 가운데 줄·넓게 돌리기가 가운데 칸을 쥔 방향에서 옮긴 채 끝난다(docs/47 16-84)
    expect(bad).toEqual([
      "공식 연습 roux-sb/roux-sb-demo",
      "공식 연습 roux-sb/roux-sb-try",
      "공식 연습 roux-cmll/roux-cmll-demo",
      "공식 연습 roux-lse-eo/roux-lse-eo-demo",
      "공식 연습 roux-lse-ep/roux-lse-ep-try",
      "공식 연습 cf-edges/cf-edges-front",
      "공식 연습 cf-edges/cf-edges-back",
      "공식 연습 cf-edges/cf-edges-top",
      "공식 연습 cf-edges/cf-edges-front-left",
      "공식 연습 cf-edges/cf-edges-top-2",
      "공식 연습 cf-edges/cf-edges-centers",
    ]);
  });
});
