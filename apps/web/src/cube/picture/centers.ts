import {
  CUBE_ROTATIONS,
  isSolved,
  rotatedSolved,
  type SolveProgress,
} from "@game/cube-engine";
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

/**
 * 방향이 맞은 센터 블럭 수(0~6, 3×3). 센터 여섯의 자리로 큐브를 쥔 방향을 정하고(센터 자리는 큐브 전체 돌리기 하나로만
 * 정해진다), 그 방향의 맞춘 모습과 돌아간 정도가 같은 센터를 센다. 조각이 맞지 않아도 센다(진행 막대의 「센터 방향」 걸음)
 */
export function centersOriented(state: PuzzleState): number {
  const slots = [0, 1, 2, 3, 4, 5].map(CENTER_SLOT);
  for (const g of CUBE_ROTATIONS) {
    const ref = rotatedSolved(3, g);
    if (!slots.every((i) => ref.perm[i] === state.perm[i])) continue;
    return slots.filter((i) => ref.twist[i] === state.twist[i]).length;
  }
  return 0;
}

/**
 * 그림 큐브 진행 막대: 조각 점수에 「센터 방향」 걸음(방향이 맞은 센터 블럭 하나에 1점, 여섯)을 더한다. 조각이 다 맞아도
 * 센터가 돌아 있으면 끝까지 차지 않고, 센터까지 다 맞을 때만 가득 찬다
 */
export function withCenterStep(
  progress: SolveProgress,
  state: PuzzleState,
): SolveProgress {
  const extra = CENTER_COUNT;
  const score = progress.pieces.score + centersOriented(state);
  const max = progress.pieces.max + extra;
  return {
    ...progress,
    value: score / max,
    pieces: { ...progress.pieces, score, max },
  };
}

const CENTER_COUNT = 6;

/** 그림 큐브로 다 맞았나(센터 방향까지) */
export const pictureSolved = (state: PuzzleState) =>
  isSolved(3, state, { orientCenters: true });
