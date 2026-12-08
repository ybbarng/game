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
import { caseStart as trainCaseStart } from "./problem";
import { PRACTICE_STAGES } from "./stages";
import { setupTurnBack } from "./turn-back";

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

  it("공식 모음 그림(센터가 있는 크기, 2×2는 가운데 칸이 없어 뺀다)은 모든 상황에서 가운데 칸이 쥔 방향이다", () => {
    const bad: string[] = [];
    let checked = 0;
    for (const set of ALG_SETS) {
      if (set.size < 3) continue;
      for (const c of set.cases) {
        checked += 1;
        if (!centersHeld(set.size, algCaseStart(c), caseHold(c)))
          bad.push(c.id);
      }
    }
    // 3×3 이상 4,078상황(2026-12-08)
    expect(checked).toBeGreaterThanOrEqual(4078);
    expect(bad).toEqual([]);
  });

  it("사이트 공식 연습(/cube/train) 시작 모양은 모든 상황에서 가운데 칸이 쥐기 방향이다(루·코너 먼저 단계가 없어 예외도 없다)", () => {
    const bad: string[] = [];
    let checked = 0;
    for (const stage of PRACTICE_STAGES)
      for (const c of stage.cases) {
        checked += 1;
        if (!centersHeld(3, trainCaseStart(stage, c), stage.hold))
          bad.push(`${stage.id}/${c.id}`);
      }
    // 178상황(2026-12-08)
    expect(checked).toBeGreaterThanOrEqual(178);
    expect(bad).toEqual([]);
  });
});
