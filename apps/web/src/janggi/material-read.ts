import {
  applyMove,
  type Board,
  inCheck,
  type Kind,
  kingsFacing,
  legalMoves,
  type Move,
  other,
  PIECE_VALUE,
  type Side,
} from "@game/janggi-engine";

import { choLead } from "./bikjang";

/*
 * 기물 점수만 보는 읽기(자리 값 없음). 수 배우기에서 틀린 수의 안내가 「기물을 잃어요」라고 말해도 되는지 잰다.
 * 수 하나에 길게는 몇 초라 화면은 부르지 않고, 미리 세어 적어 둔 것(`wrong-reason-moves.json`)을 읽는다.
 * 컴퓨터가 쓰는 판 값(`@game/janggi-ai` `evaluate`)은 자리 값까지 세어, 기물을 하나도 잃지 않아도 값이 달라진다
 */

/** 외통. 어떤 기물 차이보다 크다 */
export const MATED = 1000;
/** 빅장이 되어 판이 점수로 끝남. 외통보다 작고 어떤 기물 차이보다 크다 */
export const BY_SCORE = 500;
/** 마지막 걸음 뒤에 잡는 수를 잇는 걸음의 상한. 기물이 많아야 열 남짓인 문제 판에서는 그 전에 잡을 것이 떨어진다 */
const CAPTURES = 12;

const valueAt = (board: Board, at: number) => {
  const cell = board[at] ?? "";
  return cell === "" ? 0 : PIECE_VALUE[cell[1] as Kind];
};

/** `side`에게 본 점수 차(덤 포함) */
const leadOf = (board: Board, side: Side) =>
  side === "c" ? choLead(board) : -choLead(board);

/** 큰 기물을 싼 기물로 잡는 수부터 */
const ordered = (board: Board, moves: readonly Move[]) =>
  moves
    .map((m) => ({
      m,
      rank: board[m.to]
        ? 100 + 10 * valueAt(board, m.to) - valueAt(board, m.from)
        : 0,
    }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ m }) => m);

/**
 * `side`가 둘 차례일 때 두 편이 `steps`걸음을 가장 좋게 둔 뒤의 점수 차(`side`에게 본 값). 쉬기도 한 걸음이다.
 * 걸음이 다하면 잡는 수(장군을 받았으면 모든 수)만 끝까지 잇는다. `low`~`high` 밖의 값은 그 밖이라는 것만 맞다
 */
export function materialAfter(
  board: Board,
  side: Side,
  steps: number,
  low = Number.NEGATIVE_INFINITY,
  high = Number.POSITIVE_INFINITY,
): number {
  const checked = inCheck(board, side);
  const moves = legalMoves(board, side);
  // 엔진처럼 외통을 빅장보다 먼저 본다
  if (checked && moves.length === 0) return -MATED;
  if (kingsFacing(board)) return leadOf(board, side) > 0 ? BY_SCORE : -BY_SCORE;
  const now = leadOf(board, side);
  if (steps <= -CAPTURES) return now;
  const quiet = steps <= 0;
  let best = Number.NEGATIVE_INFINITY;
  let floor = low;
  const see = (value: number) => {
    best = Math.max(best, value);
    floor = Math.max(floor, value);
    return floor >= high;
  };
  const next = (after: Board) =>
    -materialAfter(after, other(side), steps - 1, -high, -floor);
  // 잡는 수만 볼 때는 더 잡지 않고 멈춰도 된다
  if (quiet && !checked && see(now)) return best;
  const looked =
    quiet && !checked ? moves.filter((m) => board[m.to] !== "") : moves;
  for (const move of ordered(board, looked))
    if (see(next(applyMove(board, move)))) return best;
  if (!quiet && !checked) see(next(board));
  return best;
}
