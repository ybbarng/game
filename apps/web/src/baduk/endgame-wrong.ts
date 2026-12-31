import { obj, ra } from "@/lib/josa";
import type { BadukPuzzle } from "./puzzles";
import { solutionOf, spotsOf } from "./study";
import { compareSums, SPOT_LABELS } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/**
 * 틀린 첫 수의 안내 가운데 판마다 다른 것. 없으면 null(묶음의 공통 안내를 쓴다).
 * - 「네 곳 끝내기」·「네 곳의 역끝내기」·「역끝내기냐 큰 후수냐」에서 곳은 맞게 골랐는데 그 곳의 다른 자리에 둔 것: 문제마다 가장 좋은 첫 수는
 *   정답 자리 하나뿐이라(four-reverse-checked.json, endgame-checked.json) 같은 곳의 다른 자리는 늘 흑이 손해다
 * - 「역끝내기냐 큰 후수냐」의 모든 틀린 수: 두 순서의 합을 보인다(어느 쪽이 큰지는 스스로 견준다)
 */
export function endgameWrong(
  puzzle: Endgame,
  move: number | null,
): { text?: string; hint: string } | null {
  if (move === null) return null;
  const right = rightSpotWrong(puzzle, move);
  if (puzzle.mode !== "compare") return right;
  const sums = compareSums(puzzle, move);
  return right ? { ...right, hint: `${right.hint} ${sums}` } : { hint: sums };
}

/** 정답 곳의 다른 자리에 둔 것이면 그 안내, 아니면 null */
export function rightSpotWrong(
  puzzle: Endgame,
  move: number | null,
): { text: string; hint: string } | null {
  if (!["four", "four-reverse", "compare"].includes(puzzle.mode)) return null;
  if (move === null) return null;
  const answer = solutionOf(puzzle);
  const spots = spotsOf(puzzle);
  const right = spots.findIndex((s) => s.includes(answer));
  if (move === answer || !spots[right]?.includes(move)) return null;
  const label = SPOT_LABELS[right] as string;
  return {
    text: `${obj(label)} 고른 것은 맞지만, 이 점에 두면 정답보다 흑이 손해예요.`,
    // 곳의 글자는 그 곳에서 가장 좋은 점에 놓인다
    hint: `${ra(label)}고 적힌 점에 둬 봐요.`,
  };
}
