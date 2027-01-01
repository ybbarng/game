import type { Board } from "@game/baduk-engine";
import { copula, obj, ra, subj } from "@/lib/josa";
import type { BadukPuzzle } from "./puzzles";
import { puzzleState, solutionOf, spotMoveOf, spotsOf } from "./study";
import { compareSums, equalStakes, SPOT_LABELS } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/**
 * 판에 아직 적혀 있는 곳의 이름(A·B…)과 그 자리. 이름은 처음 판에서 흑이 그 곳에 두는 가장 좋은 점에 놓이고,
 * 그 점에 돌이 놓이면 지운다
 */
export function labelsLeft(
  puzzle: Endgame,
  board: Board,
): { label: string; at: number }[] {
  const first = puzzleState(puzzle).board;
  return spotsOf(puzzle).flatMap((spot, i) => {
    const at = spotMoveOf(first, spot);
    return board[at] === 0 ? [{ label: SPOT_LABELS[i] as string, at }] : [];
  });
}

/**
 * 틀린 수의 안내 가운데 판마다 다른 것. 없으면 null(묶음의 공통 안내를 쓴다).
 * - 표시된 곳 밖에 둔 것: 어디에 뒀는지만 말하고 표시된 곳 가운데서 고르라고 한다. 둘째 수에서는 그 수가 정답보다 나쁜지
 *   확정하지 않았으므로 손해나 선수·후수를 말하지 않는다
 * - 「큰 끝내기부터」·「네 곳 끝내기」·「네 곳의 역끝내기」·「역끝내기냐 큰 후수냐」에서 곳은 맞게 골랐는데 그 곳의 다른 자리에 둔 것: 문제마다 가장 좋은 첫 수는
 *   정답 자리 하나뿐이라(four-reverse-checked.json, endgame-checked.json) 같은 곳의 다른 자리는 늘 흑이 손해다
 * - 「큰 끝내기부터」에서 두 곳에 걸린 돌 수가 같은데 작은 곳에 둔 것: 돌만 세서는 갈리지 않으니 빈 점까지 세라고 한다
 * - 「역끝내기냐 큰 후수냐」의 표시된 곳에 둔 모든 틀린 수: 두 순서의 합을 보인다(어느 쪽이 큰지는 스스로 견준다)
 */
export function endgameWrong(
  puzzle: Endgame,
  move: number | null,
  /** 지금 판. 이미 둔 곳의 이름은 부르지 않는다 */
  board: Board,
): { text?: string; hint: string } | null {
  if (move === null) return null;
  if (!spotsOf(puzzle).flat().includes(move)) {
    const left = labelsLeft(puzzle, board).map((s) => s.label);
    const names = left.join("·");
    // 하나 남은 곳을 「A 밖에 뒀어요」라고 하면 A에만 뒀다고 읽힌다
    return left.length === 1
      ? { text: `${subj(names)} 아닌 곳에 뒀어요.`, hint: `${names}에 둬요.` }
      : {
          text: `${names} 밖에 뒀어요.`,
          hint: `${names} 가운데 한 곳에 둬요.`,
        };
  }
  const right = rightSpotWrong(puzzle, move);
  if (puzzle.mode === "bigger" && !right) {
    const held = equalStakes(puzzleState(puzzle).board, spotsOf(puzzle));
    // 「한 / 점」·「빈 / 점」으로 줄이 갈리지 않게 줄바꿈 없는 빈칸으로 잇는다
    return held
      ? {
          hint: `잡히거나 살아나는 돌은 두 곳 모두 ${copula(held.replace(" ", "\u00a0"))}. 누가 먼저 두느냐에 따라 주인이 바뀌는 빈\u00a0점까지 세어 견줘 봐요.`,
        }
      : null;
  }
  if (puzzle.mode !== "compare") return right;
  const sums = compareSums(puzzle, move);
  return right ? { ...right, hint: `${right.hint} ${sums}` } : { hint: sums };
}

/** 정답 곳의 다른 자리에 둔 것이면 그 안내, 아니면 null */
export function rightSpotWrong(
  puzzle: Endgame,
  move: number | null,
): { text: string; hint: string } | null {
  if (!["bigger", "four", "four-reverse", "compare"].includes(puzzle.mode))
    return null;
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
