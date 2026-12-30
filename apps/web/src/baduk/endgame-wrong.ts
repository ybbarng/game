import { obj, ra } from "@/lib/josa";
import type { BadukPuzzle } from "./puzzles";
import { solutionOf, spotsOf } from "./study";
import { SPOT_LABELS } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/**
 * 「네 곳의 역끝내기」에서 곳은 맞게 골랐는데 그 곳의 다른 자리에 두었을 때의 안내. 아니면 null.
 * 문제마다 가장 좋은 첫 수는 정답 자리 하나뿐이라(four-reverse-checked.json) 같은 곳의 다른 자리는 늘 점수 차가 더 작다
 */
export function rightSpotWrong(
  puzzle: Endgame,
  move: number | null,
): { text: string; hint: string } | null {
  if (puzzle.mode !== "four-reverse" || move === null) return null;
  const answer = solutionOf(puzzle);
  const spots = spotsOf(puzzle);
  const right = spots.findIndex((s) => s.includes(answer));
  if (move === answer || !spots[right]?.includes(move)) return null;
  const label = SPOT_LABELS[right] as string;
  return {
    text: `${obj(label)} 고른 것은 맞지만, 이 점에 두면 정답보다 점수 차가 작아요.`,
    // 곳의 글자는 그 곳에서 가장 좋은 점에 놓인다
    hint: `${ra(label)}고 적힌 점에 둬 봐요.`,
  };
}
