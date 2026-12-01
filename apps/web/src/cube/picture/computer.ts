import { type HumanSolve, type SolveMethod, solveHuman } from "@game/cube-ai";
import {
  applyMoves,
  CUBE_ROTATIONS,
  isSolved,
  parseMoves,
  rotatedSolved,
} from "@game/cube-engine";
import { centerTwistAlgorithm, simplifyFaceTurns } from "@game/cube-scramble";
import type { PuzzleState } from "@game/puzzle-core";

/**
 * 그림 큐브 컴퓨터 해법(docs/55 3절 7번): 일반 해법으로 조각을 다 맞춘 뒤 마지막에 「센터 방향」 단계를 붙인다.
 * 센터 공식은 섞기와 같은 `centerTwistAlgorithm`(Jaap 공식, 조각은 제자리이고 센터만 돈다)이다.
 */

const CENTER_SLOT = (face: number) => face * 9 + 4;

/**
 * 조각이 다 맞은 3×3에서 센터마다 시계 방향으로 더 돌려야 할 90° 횟수(면 차례 U R F D L B, 지금 쥔 방향의 면).
 * 큐브를 통째로 돌려 쥔 채 맞췄으면 그 방향의 맞춘 모습과 견준다. 조각이 다 맞지 않았으면 null
 */
export function centerTurnsToFix(state: PuzzleState): number[] | null {
  for (const g of CUBE_ROTATIONS) {
    const ref = rotatedSolved(3, g);
    if (!ref.perm.every((p, i) => p === state.perm[i])) continue;
    return [0, 1, 2, 3, 4, 5].map((f) => {
      const i = CENTER_SLOT(f);
      // twist는 시계 반대 90° 횟수라, 맞춘 모습보다 더 돈 만큼 시계 방향으로 돌리면 돌아온다
      return ((state.twist[i] as number) - (ref.twist[i] as number) + 4) % 4;
    });
  }
  return null;
}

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

/** 그림 큐브로 다 맞았나 */
export const pictureSolved = (state: PuzzleState) =>
  isSolved(3, state, { orientCenters: true });
