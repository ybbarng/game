import {
  applyMove,
  type Board,
  kingsFacing,
  legalMoves,
  type Move,
  pointName,
  type Side,
} from "@game/janggi-engine";

import { choLead } from "./bikjang";
import { BY_SCORE, MATED, materialAfter } from "./material-read";
import type { JanggiPuzzle } from "./puzzles";
import { legBlock, parseMove, puzzleState } from "./study";
import { GAINLESS, LOSING, type ReasonKind } from "./wrong-reason";

/*
 * 틀린 수의 까닭을 엔진으로 가린다. 수 하나에 길게는 몇 초라 화면에서 세지 않고, bench `wrong-reason.strength.ts`가
 * 모두 세어 `wrong-reason-moves.json`에 적는다
 */

/** 한·초·한이 한 번씩 두는 데까지 읽고, 그 뒤는 잡는 수를 끝까지 잇는다 */
const REPLY_STEPS = 3;
/** 기물을 잃는지 다시 볼 때. 바로 잃어도 다음 수에 되찾는 수가 있다 */
const DEEPER = 5;
/** 3·5걸음에서 잃는 수도 여기까지 읽어 손해가 없어지면 잃는다고 하지 않는다 */
const DEEPEST = 7;

/** 이 수 뒤 두 편이 가장 좋게 둘 때 초가 잃는 점수. 음수면 얻는다. 외통과 빅장은 `MATED`·`BY_SCORE`만큼 벌어진다 */
export const lostBy = (board: Board, move: Move, steps = REPLY_STEPS) =>
  choLead(board) + materialAfter(applyMove(board, move), "h", steps);

/** `DEEPEST`까지 읽어도 잃나. 얼마나 잃는지는 세지 않아 빠르다 */
const losesAtLast = (board: Board, move: Move) => {
  const even = -choLead(board);
  return (
    materialAfter(applyMove(board, move), "h", DEEPEST, even, even + 0.25) >
    even
  );
};

/** 기물만으로는 나올 수 없는 차이인지. 외통은 빅장보다 크다 */
const byMate = (points: number) => points > (MATED + BY_SCORE) / 2;
const byScore = (points: number) => points > BY_SCORE / 2;

/** 이 수에 묶음의 기본 글 대신 맞는 까닭. 기본 글이 참이거나, 두자마자 빅장이라 화면이 바로 아는 수면 null */
export function reasonKind(
  puzzle: JanggiPuzzle,
  board: Board,
  move: Move,
): ReasonKind | null {
  if (kingsFacing(applyMove(board, move))) return null;
  const losing = LOSING.includes(puzzle.kind);
  const near = lostBy(board, move);
  if (byMate(near)) return "mated";
  if (byScore(near)) return "called";
  // 진다는 말과 얻는다는 말은 바로 보이는 만큼만 하고, 잃는다는 말은 더 읽어도 잃을 때만 한다
  const far = losing || near > 0 ? lostBy(board, move, DEEPER) : near;
  const lost = near <= 0 && far > 0 ? far : near;
  if (byMate(lost)) return "mated";
  if (byScore(lost)) return "called";
  if (lost > 0 && far > 0 && losesAtLast(board, move))
    return losing ? null : "lost";
  if (puzzle.kind === "block" && !legBlock(board, move)) return "leg";
  if (lost > 0) return losing ? "other" : null;
  if (lost === 0 && !losing) return null;
  const gain = -lostBy(board, parseMove(puzzle.solution));
  if (byMate(gain)) return "mate";
  if (gain <= -lost || byScore(gain)) return "other";
  return lost === 0 ? "even" : "more";
}

/**
 * 한이 빅장으로 점수에서 이기는 수순 하나. 이 수(`move`) 뒤 한의 수부터 두 궁이 마주 볼 때까지다. 한이 바로 부르는 길,
 * 한 수 두고 부르는 길(초는 점수가 가장 덜 나쁘게 받는다), 장군을 피한 초의 수로 마주 보는 길 차례로 찾는다
 */
export function calledLine(board: Board, move: Move): Move[] {
  /** 이 편이 둘 수 있는 수 가운데 두 궁이 마주 보고 한이 앞서는 수 */
  const facing = (b: Board, side: Side) =>
    legalMoves(b, side).find((m) => {
      const next = applyMove(b, m);
      return kingsFacing(next) && choLead(next) < 0;
    });
  const after = applyMove(board, move);
  const now = facing(after, "h");
  if (now) return [now];
  let own: Move[] | null = null;
  for (const first of legalMoves(after, "h")) {
    const next = applyMove(after, first);
    if (-materialAfter(next, "c", REPLY_STEPS - 1) < BY_SCORE) continue;
    const called = legalMoves(next, "c")
      .flatMap((reply) => {
        const answered = applyMove(next, reply);
        const call = kingsFacing(answered) ? undefined : facing(answered, "h");
        return call
          ? [{ reply, call, lead: choLead(applyMove(answered, call)) }]
          : [];
      })
      .sort((a, b) => b.lead - a.lead)[0];
    if (called) return [first, called.reply, called.call];
    const mine = facing(next, "c");
    if (mine) own ??= [first, mine];
  }
  if (!own) throw new Error("빅장이 되는 수순이 없다");
  return own;
}

const moveName = (m: Move) => `${pointName(m.from)}-${pointName(m.to)}`;

/** 까닭마다 수를 한 줄로. 한이 빅장으로 이기는 수에는 그 뒤 수순을 `>`로 잇는다. 문제에 적을 수가 없어도 빈 칸을 둬, 새 문제를 세지 않고 더하면 시험이 잡는다 */
export function reasonMoves(
  puzzle: JanggiPuzzle,
): Partial<Record<ReasonKind, string>> {
  const { board } = puzzleState(puzzle);
  const found: Partial<Record<ReasonKind, string>> = {};
  for (const move of legalMoves(board, "c")) {
    const name = moveName(move);
    if (name === puzzle.solution) continue;
    const kind = reasonKind(puzzle, board, move);
    if (!kind) continue;
    const word =
      kind === "called"
        ? [name, ...calledLine(board, move).map(moveName)].join(">")
        : name;
    found[kind] = found[kind] ? `${found[kind]} ${word}` : word;
  }
  return found;
}

export const isRead = ({ kind }: JanggiPuzzle) =>
  LOSING.includes(kind) || GAINLESS.includes(kind);
