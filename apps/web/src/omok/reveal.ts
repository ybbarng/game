import { type Cell, fivePoints } from "@game/omok-engine";

import type { OmokPuzzle } from "./puzzles";
import { firstWins, meOf, solutionOf, variantOf } from "./study";

/*
 * 정답 보기 뒤 보일 다음 수. 판정 파일(study.ts)은 bench 기록이 소스 지문으로 묶어 두어,
 * 판정을 쓰기만 하는 이 함수는 따로 둔다.
 */

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 내 수). 첫 수는 정답 자리, 그 뒤(공격 문제)는 판정이 맞다고 하는 수
 * (남은 수 안에 몰아 이기는 첫 수들) 가운데 다섯이 되는 수가 있으면 그 수, 없으면 첫 것
 */
export function nextMove(
  puzzle: OmokPuzzle,
  board: readonly Cell[],
  step: number,
): number | null {
  if (step === 0) return solutionOf(puzzle);
  if (puzzle.kind !== "attack") return null;
  const wins = firstWins(puzzle, board, puzzle.moves - step);
  const fives = fivePoints(board, meOf(puzzle), variantOf(puzzle));
  return wins.find((at) => fives.includes(at)) ?? wins[0] ?? null;
}
