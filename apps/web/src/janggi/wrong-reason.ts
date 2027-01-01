import {
  applyMove,
  type Board,
  kingsFacing,
  type Move,
} from "@game/janggi-engine";

import {
  CALLED,
  choLead,
  hanCalls,
  scoreLine,
  type WrongText,
} from "./bikjang";
import { BY_SCORE, MATED, materialAfter } from "./material-read";
import type { JanggiPuzzle } from "./puzzles";
import { legBlock, parseMove, sameMove } from "./study";

/*
 * 기물을 얻거나 지키는 문제에서 틀린 수의 까닭. 묶음의 기본 글(「그 수로는 기물을 잃어요.」, 「그 수로는 바로 얻는 게 없어요.」)은
 * 모든 틀린 수에 참이 아니라서, 둔 뒤를 기물 점수로 읽어 맞는 까닭을 고른다
 */

/** 한·초·한이 한 번씩 두는 데까지 읽고, 그 뒤는 잡는 수를 끝까지 잇는다 */
const REPLY_STEPS = 3;

/** 기본 글이 기물을 잃는 수에만 참인 묶음과, 얻는 것이 없는 수에도 참인 묶음 */
const LOSING: readonly string[] = ["defend", "block", "escape"];
const GAINLESS: readonly string[] = ["trade", "palace", "pin", "discover"];

const FACING =
  "두 궁이 같은 세로줄에서 사이에 기물 없이 마주 보면 빅장이고, 그 자리에서 판이 점수로 끝나요.";
/** 까닭을 하나로 말할 수 없을 때. 나쁜 수라고 단정하지 않는다 */
const NOT_THIS = "이 문제에서 찾는 수가 아니에요.";

/** 이 수 뒤 두 편이 가장 좋게 둘 때 초가 잃는 점수. 음수면 얻는다. 외통과 빅장은 `MATED`·`BY_SCORE`만큼 벌어진다 */
export const lostBy = (board: Board, move: Move, steps = REPLY_STEPS) =>
  choLead(board) + materialAfter(applyMove(board, move), "h", steps);

/**
 * 바로는 기물을 잃지만 두 걸음 더 읽으면 그만큼 되찾거나 판에서 이기는 수. 다섯 걸음 읽기는 화면에서 세기에 느려 적어 둔다.
 * 빠지거나 남은 것이 없는지는 bench `wrong-reason.strength.ts`가 본다
 */
export const REGAINED: Readonly<Record<string, readonly Move[]>> = {
  "block-3": ["94-95", "94-84"].map(parseMove),
  "block-5": ["86-78", "86-05", "86-67", "94-95", "98-99"].map(parseMove),
};

/** 기물만으로는 나올 수 없는 차이인지. 외통은 빅장보다 크다 */
const byMate = (points: number) => points > (MATED + BY_SCORE) / 2;
const byScore = (points: number) => points > BY_SCORE / 2;

/** 묶음의 기본 글 대신 보일 까닭. 기본 글이 이 수에 참이거나 읽지 않는 묶음이면 null */
export function materialWrong(
  puzzle: JanggiPuzzle,
  board: Board,
  move: Move,
): Partial<WrongText> | null {
  const gainless = GAINLESS.includes(puzzle.kind);
  if (!gainless && !LOSING.includes(puzzle.kind)) return null;
  const after = applyMove(board, move);
  if (kingsFacing(after))
    return choLead(after) > 0
      ? {
          wrong: NOT_THIS,
          wrongHint: `빅장이 되어 점수로는 이겨요. ${FACING}`,
        }
      : { wrong: CALLED, wrongHint: `${FACING} ${scoreLine(after)}` };
  const lost = lostBy(board, move);
  if (byMate(lost))
    return {
      wrong: "그 수로는 외통을 당해요.",
      wrongHint:
        "한이 장군을 부르면 풀 길이 없어 져요. 둔 뒤 내 궁이 피할 곳이 남는지 봐요.",
    };
  if (byScore(lost)) {
    const calls = choLead(after) < 0 ? hanCalls(after) : null;
    return {
      wrong: "한이 빅장을 불러 점수로 이겨요.",
      wrongHint: calls ? `${FACING} ${calls} ${scoreLine(after)}` : FACING,
    };
  }
  const regained = REGAINED[puzzle.id]?.some((m) => sameMove(m, move));
  if (lost > 0 && !regained) return null;
  if (puzzle.kind === "block" && !legBlock(board, move))
    return { wrong: "멱을 막는 수가 아니에요." };
  if (regained) return { wrong: NOT_THIS };
  if (lost === 0 && gainless) return null;
  const gain = -lostBy(board, parseMove(puzzle.solution));
  if (byMate(gain)) return { wrong: "외통으로 이기는 수가 있어요." };
  if (gain <= -lost || byScore(gain)) return { wrong: NOT_THIS };
  return {
    wrong:
      lost === 0
        ? "기물을 얻는 수가 있어요."
        : "기물을 더 많이 얻는 수가 있어요.",
  };
}
