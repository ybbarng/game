import {
  applyMove,
  isCheckmate,
  type JanggiState,
  legalMoves,
  type Move,
} from "@game/janggi-engine";

import { nextAccepted } from "@/study/next-move";

import type { JanggiPuzzle } from "./puzzles";
import { ladderMoves } from "./rook-ladder";
import { endgameBest, judgeMove, parseMove } from "./study";

/**
 * 정답 보기(끝내기 연습은 「수 보기」) 뒤 보일 다음 수(`step`은 지금까지 둔 내 수).
 * - 끝내기 연습: 지금 판에서 판정이 맞다고 하는 가장 빠른 수(`endgameBest`)
 * - 그 밖의 첫 수: 문제의 정답 수(정답 보기가 처음 판에서 보이는 수)
 * - 외통 문제·차 둘로 외통의 뒤 수: 판정이 맞다고 하는 수 가운데 바로 외통하는 수가 있으면 그 수, 없으면 첫 수
 *   (차 둘로 외통은 방법이 고르는 수 차례, 외통 문제는 둘 수 있는 수 차례)
 */
export function nextMove(
  puzzle: JanggiPuzzle,
  state: JanggiState,
  step: number,
): Move | null {
  if (puzzle.kind === "endgame") return endgameBest(state, puzzle.rule);
  if (step === 0) return parseMove(puzzle.solution);
  const candidates =
    puzzle.kind === "rooks"
      ? ladderMoves(state.board).moves
      : legalMoves(state.board, "c");
  return nextAccepted(
    candidates,
    (m) => judgeMove(puzzle, state, m, step),
    (m) => isCheckmate(applyMove(state.board, m), "h"),
  );
}
