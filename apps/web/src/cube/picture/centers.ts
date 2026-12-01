import { CUBE_ROTATIONS, isSolved, rotatedSolved } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

/** 3×3 면 f(U R F D L B)의 센터 스티커 자리 */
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

/** 그림 큐브로 다 맞았나(센터 방향까지) */
export const pictureSolved = (state: PuzzleState) =>
  isSolved(3, state, { orientCenters: true });
