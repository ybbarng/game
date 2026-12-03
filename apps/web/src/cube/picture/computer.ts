import {
  type HumanSolve,
  type SolveMethod,
  solveHuman,
  withCenterFix,
} from "@game/cube-ai";
import { centerTwistAlgorithm, simplifyFaceTurns } from "@game/cube-scramble";
import type { PuzzleState } from "@game/puzzle-core";

import { centerTurnsToFix } from "./centers";

export { centerTurnsToFix, pictureSolved } from "./centers";

/**
 * 그림 큐브 컴퓨터 해법(docs/55 3절 7번): 일반 해법으로 조각을 다 맞춘 뒤 마지막에 「센터 방향」 단계를 붙인다.
 * 센터 공식은 섞기와 같은 `centerTwistAlgorithm`(Jaap 공식, 조각은 제자리이고 센터만 돈다)이다.
 * 대결 컴퓨터(`botPlan`의 `centerFix`)도 같은 `centerFixAlgorithm`·`withCenterFix`를 쓴다(docs/47 16-66).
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
  return withCenterFix(solveHuman, centerFixAlgorithm)(method, 3, state);
}
