import { type Cell, fivePoints } from "@game/omok-engine";

import { nextAccepted } from "../study/next-move";
import type { OmokPuzzle } from "./puzzles";
import { firstWins, judgeMove, meOf, solutionOf, variantOf } from "./study";

/*
 * 판정 파일(study.ts)은 bench가 남긴 증명 기록과 함께 그 파일 내용의 해시로 확인된다.
 * 판정을 쓰기만 하는 이 함수를 그 파일에 넣으면 판정이 그대로여도 기록 확인 시험이 실패해 따로 둔다.
 */

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 내 수). 첫 수는 정답 자리, 그 뒤(공격 문제)는 판정이 맞다고 하는 수 가운데
 * 다섯이 되는 수가 있으면 그 수, 없으면 첫 것. 후보는 판정이 맞다고 하는 수를 세는 `firstWins`로 좁힌다
 * (빈 자리마다 판정하면 몰아붙이기 읽기를 수백 번 되풀이한다)
 */
export function nextMove(
  puzzle: OmokPuzzle,
  board: readonly Cell[],
  step: number,
): number | null {
  if (step === 0) return solutionOf(puzzle);
  if (puzzle.kind !== "attack") return null;
  const fives = fivePoints(board, meOf(puzzle), variantOf(puzzle));
  return nextAccepted(
    firstWins(puzzle, board, puzzle.moves - step),
    (at) => judgeMove(puzzle, board, at, step),
    (at) => fives.includes(at),
  );
}
