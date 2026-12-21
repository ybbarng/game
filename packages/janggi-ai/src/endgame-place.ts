// 시험 도우미(시험 파일에서만 불러 쓴다): 자리 이름으로 판을 놓는다
import { type Cell, pointAt } from "@game/janggi-engine";

export const place = (pieces: Record<string, Cell>): Cell[] => {
  const board = new Array<Cell>(90).fill("");
  for (const [name, cell] of Object.entries(pieces))
    board[pointAt(name)] = cell;
  return board;
};
