import {
  type BadukState,
  groupOf,
  ladderMoves,
  legalPoints,
  tryPlace,
} from "@game/baduk-engine";

import { nextAccepted } from "../study/next-move";
import { type BadukPuzzle, isLadder } from "./puzzles";
import {
  endgameBest,
  judgeMove,
  koPointOf,
  raceProblem,
  solutionOf,
  targetsOf,
} from "./study";

/*
 * 판정 파일(study.ts)은 bench가 남긴 수상전 확인 기록과 함께 그 파일 내용의 해시로 확인된다.
 * 판정을 쓰기만 하는 이 함수를 그 파일에 넣으면 판정이 그대로여도 기록 확인 시험이 실패해 따로 둔다.
 */

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 흑 수). 첫 수는 문제의 정답 자리, 그 뒤는 판정이 맞다고 하는 수 가운데
 * 노리는 무리를 바로 따내는 수가 있으면 그 수, 없으면 첫 수. 후보 차례는
 * 수상전은 정한 자리, 팻감 쓰기는 패 자리, 잡기는 노리는 무리의 활로부터 나머지 빈 자리까지다.
 * 끝내기는 판정이 읽은 가장 좋은 수다
 */
export function nextMove(
  puzzle: BadukPuzzle,
  state: BadukState,
  step: number,
): number | null {
  if (step === 0) return solutionOf(puzzle);
  const legal = legalPoints(state);
  if (puzzle.kind === "endgame")
    // 끝내기의 뒤 수는 판정이 이 읽기의 가장 좋은 수만 맞다고 한다(두 곳 밖의 잇는 수·따내는 수도 든다).
    // 후보마다 판정하면 같은 읽기를 되풀이하므로 그 수를 바로 고른다
    return (
      endgameBest(puzzle, state, 1).find(
        (m): m is number => m !== null && legal.includes(m),
      ) ?? null
    );
  const targets = targetsOf(puzzle);
  if (puzzle.kind === "capture" && isLadder(puzzle)) {
    // 축은 돌아가는 길도 맞다고 하니, 가장 빨리 잡는 쪽을 보인다
    const target = targets[0] as number;
    let best: number | null = null;
    let fewest = Number.POSITIVE_INFINITY;
    for (const m of groupOf(state.board, target).liberties) {
      const n = ladderMoves(state.board, 1, target, m, state.positions);
      if (n === null || n >= fewest) continue;
      best = m;
      fewest = n;
    }
    return best;
  }
  const candidates =
    puzzle.kind === "race"
      ? raceProblem(puzzle).area.filter((p) => legal.includes(p))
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
