// 시험 도우미(시험·bench에서만 불러 쓴다): 잡을까 말까 해설이 말하는 한의 수가 정말 한의 가장 좋은 받기인지 다섯 걸음을 읽어 본다.
// 모두 읽는 데 몇 초라 bench `trade-reply.strength.ts`가 읽고, 읽은 판의 지문을 trade-reply-checked.json에 적는다.
// 단위 시험 trade-kinds.test.ts가 지금 지문과 견주어, 판이나 읽는 방법이 바뀌었는데 다시 읽지 않았으면 실패한다
import {
  applyMove,
  type Board,
  legalMoves,
  type Move,
  pointName,
} from "@game/janggi-engine";

import { sourceHash } from "../lib/source-hash-suite";
import { choLead } from "./bikjang";
import { materialAfter } from "./material-read";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { biggestHit, parseMove, puzzleState } from "./study";
import { puzzleKey, reasonSourceHash } from "./wrong-reason-hash-suite";

type Trade = Extract<JanggiPuzzle, { kind: "trade" }>;

/** 함정을 잡으면 그사이 내 다른 기물을 잃는 문제와, 해설이 말하는 그 기물을 잡는 한의 수(`hit`) */
export const meanwhileTrades = () =>
  JANGGI_PUZZLE_SETS.flatMap((s): readonly JanggiPuzzle[] => s.puzzles)
    .filter((p): p is Trade => p.kind === "trade")
    .flatMap((puzzle) => {
      const { board } = puzzleState(puzzle);
      const trap = parseMove(puzzle.trap);
      const after = applyMove(board, trap);
      if (legalMoves(after, "h").some((m) => m.to === trap.to)) return [];
      const hit = biggestHit(after)?.move;
      if (!hit) throw new Error(`${puzzle.id}: 그사이 잃는 기물이 없다`);
      return [{ puzzle, board, answer: parseMove(puzzle.solution), trap, hit }];
    });

/** 읽은 판의 지문: 읽는 소스, 판과 정답, 함정, 해설이 말하는 한의 수 */
export const replyKeys = () => {
  const source = reasonSourceHash();
  return Object.fromEntries(
    meanwhileTrades().map(({ puzzle, hit }) => [
      puzzle.id,
      sourceHash({
        source,
        puzzle: puzzleKey(puzzle),
        trap: puzzle.trap,
        hit: `${pointName(hit.from)}-${pointName(hit.to)}`,
      }),
    ]),
  );
};

/** 한의 받기부터 읽는 걸음 */
const STEPS = 5;

/** 이 수를 두고 한이 `reply`로 받으면 초가 잃는 점수 */
export const costOf = (board: Board, move: Move, reply: Move) =>
  choLead(board) -
  materialAfter(applyMove(applyMove(board, move), reply), "c", STEPS - 1);

/** 한이 가장 좋게 받으면 초가 `points`보다 많이 잃는가. 얼마나 잃는지는 세지 않아 빠르다 */
export const losesMoreThan = (board: Board, move: Move, points: number) => {
  const least = points - choLead(board);
  return (
    materialAfter(applyMove(board, move), "h", STEPS, least, least + 0.25) >
    least
  );
};
