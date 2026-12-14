import {
  type BadukState,
  groupOf,
  legalPoints,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";

import { nextAccepted } from "../study/next-move";
import type { BadukPuzzle } from "./puzzles";
import {
  endgameArea,
  judgeMove,
  koPointOf,
  raceProblem,
  solutionOf,
  targetsOf,
} from "./study";

/*
 * 정답 보기 뒤 보일 다음 수. 판정 파일(study.ts)은 bench 기록이 소스 지문으로 묶어 두어,
 * 판정을 쓰기만 하는 이 함수는 따로 둔다.
 */

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 흑 수). 첫 수는 문제의 정답 자리, 그 뒤는 판정이 맞다고 하는 수 가운데
 * 노리는 무리를 바로 따내는 수가 있으면 그 수, 없으면 첫 수. 후보 차례는
 * 수상전은 정한 자리, 끝내기는 판정이 읽은 가장 좋은 수, 팻감 쓰기는 패 자리, 잡기는 노리는 무리의 활로부터 나머지 빈 자리까지다
 */
export function nextMove(
  puzzle: BadukPuzzle,
  state: BadukState,
  step: number,
): number | null {
  if (step === 0) return solutionOf(puzzle);
  const legal = legalPoints(state);
  const targets = targetsOf(puzzle);
  const candidates =
    puzzle.kind === "race"
      ? raceProblem(puzzle).area.filter((p) => legal.includes(p))
      : puzzle.kind === "endgame"
        ? // 판정과 같은 읽기(두 곳 밖의 잇는 수·따내는 수도 든다)
          solveEndgame(state.board, endgameArea(puzzle, state), 1)
            .best.filter((m): m is number => m !== null)
            .filter((p) => legal.includes(p))
        : puzzle.kind === "kofight"
          ? [koPointOf(puzzle)].filter((p) => legal.includes(p))
          : [
              ...new Set([
                ...targets.flatMap((t) =>
                  state.board[t] === 2 ? groupOf(state.board, t).liberties : [],
                ),
                ...legal,
              ]),
            ].filter((p) => legal.includes(p));
  return nextAccepted(
    candidates,
    (m) => judgeMove(puzzle, state, m, step),
    (m) => {
      const placed = tryPlace(state.board, m, 1);
      return placed.ok && targets.some((t) => placed.board[t] !== 2);
    },
  );
}
