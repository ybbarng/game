import {
  type Board,
  KIND_NAMES,
  type Kind,
  type Move,
  pointName,
  xyOf,
} from "@game/janggi-engine";

import { ro } from "@/lib/josa";

/** 기물 이름. 초는 졸(卒), 한은 병(兵)이라 부른다. 화면 글은 `KIND_NAMES` 대신 이것을 쓴다 */
export function pieceName(cell: string): string {
  return cell === "hP" ? "병" : KIND_NAMES[cell[1] as Kind];
}

/** "차(14)"처럼 기물과 자리 */
export const pieceAt = (board: Board, at: number) =>
  `${pieceName(board[at] as string)}(${pointName(at)})`;

/**
 * 차·포·졸이 비스듬히 가면 그 길을 짚는 말. 이 셋은 궁성 대각선에서만 비스듬히 간다.
 * 늘 비스듬히 가는 마·상과, 궁성 안에서만 다니는 궁·사에는 붙이지 않는다
 */
export function diagonalWay(board: Board, move: Move): string {
  const kind = board[move.from]?.[1];
  if (kind !== "R" && kind !== "C" && kind !== "P") return "";
  const [fx, fy] = xyOf(move.from);
  const [tx, ty] = xyOf(move.to);
  return fx !== tx && fy !== ty ? "궁성 대각선을 따라 " : "";
}

/** "04로", 궁성 대각선으로 간 수면 "궁성 대각선을 따라 04로" */
export const wayTo = (board: Board, move: Move) =>
  `${diagonalWay(board, move)}${ro(pointName(move.to))}`;
