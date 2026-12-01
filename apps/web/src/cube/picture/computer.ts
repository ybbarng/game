import { type HumanSolve, type SolveMethod, solveHuman } from "@game/cube-ai";
import { applyMoves, parseMoves } from "@game/cube-engine";
import { centerTwistAlgorithm, simplifyFaceTurns } from "@game/cube-scramble";
import type { PuzzleState } from "@game/puzzle-core";

import { centerTurnsToFix } from "./centers";

export { centerTurnsToFix, pictureSolved } from "./centers";

/**
 * 그림 큐브 컴퓨터 해법(docs/55 3절 7번): 일반 해법으로 조각을 다 맞춘 뒤 마지막에 「센터 방향」 단계를 붙인다.
 * 센터 공식은 섞기와 같은 `centerTwistAlgorithm`(Jaap 공식, 조각은 제자리이고 센터만 돈다)이다.
 */

/** 조각이 다 맞은 그림 3×3의 센터를 맞추는 공식(이미 맞으면 빈 글) */
export function centerFixAlgorithm(state: PuzzleState): string {
  const turns = centerTurnsToFix(state);
  if (!turns) throw new Error("조각이 다 맞지 않았다");
  if (turns.every((t) => t === 0)) return "";
  return simplifyFaceTurns(centerTwistAlgorithm(turns));
}

/** 컴퓨터 해법(`solveHuman`) + 마지막 「센터 방향」 단계. 3×3만 */
export function solvePictureHuman(
  method: SolveMethod,
  state: PuzzleState,
): HumanSolve {
  const base = solveHuman(method, 3, state);
  const after = applyMoves(3, state, parseMoves(3, base.moves.join(" ")));
  const fix = centerFixAlgorithm(after);
  const extra = fix ? fix.split(" ") : [];
  const start = base.moves.length;
  return {
    moves: [...base.moves, ...extra],
    stages: [
      ...base.stages,
      { name: "center-orient", start, end: start + extra.length },
    ],
    looks: base.looks,
  };
}
