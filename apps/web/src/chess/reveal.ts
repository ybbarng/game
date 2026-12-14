import {
  applyMove,
  type ChessState,
  isCheckmate,
  legalFor,
  type Move,
  PROMOTIONS,
} from "@game/chess-engine";

import { nextAccepted } from "@/study/next-move";

import type { ChessPuzzle } from "./puzzles";
import { judgeMove, solutionMove } from "./study";

/*
 * 정답 보기 뒤 보일 다음 수. 판정(study.ts)을 쓰기만 하고, 다른 게임과 같은 자리(reveal.ts)에 둔다.
 */

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 내 수). 첫 수는 문제의 정답 수, 그 뒤(메이트 문제)는 판정이 맞다고 하는 수 가운데
 * 바로 메이트하는 수가 있으면 그 수, 없으면 남은 수 안에 메이트가 되는 첫 수. 승급은 화면처럼 퀸만 본다
 */
export function nextMove(
  puzzle: ChessPuzzle,
  state: ChessState,
  step: number,
): Move | null {
  if (step === 0) return solutionMove(puzzle);
  const moves = legalFor(state, 0).filter(
    (m) => m.promotion === undefined || m.promotion === PROMOTIONS[0],
  );
  return nextAccepted(
    moves,
    (m) => judgeMove(puzzle, state, m, step),
    (m) => isCheckmate(applyMove(state.position, m)),
  );
}
