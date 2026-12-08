// @vitest-environment node
// 중반 단원(수상전과 행마)의 판에 관한 말을 엔진으로 확인한다(study-lessons.ts).
import {
  type Board,
  emptyBoard,
  groupOf,
  pointAt,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { PUZZLE_SIZE, puzzleState } from "./study";
import { RACE_LESSON_PUZZLE, RACE_POINTS, SHAPE_POINTS } from "./study-lessons";

const at = (name: string) => pointAt(name, PUZZLE_SIZE);

function place(board: Board, name: string, stone: 1 | 2): Board {
  const placed = tryPlace(board, at(name), stone);
  if (!placed.ok) throw new Error(`${name}: ${placed.error}`);
  return placed.board;
}

describe("중반 단원: 수상전 그림", () => {
  const p = RACE_LESSON_PUZZLE;
  const start = puzzleState(p).board;
  const white = at(p.target);
  const black = at(p.mine);

  it("흑 무리도 △ 백 무리도 공배가 둘씩이고, B는 공동 공배, A·C는 각 무리의 바깥 공배다", () => {
    const wl = groupOf(start, white).liberties.sort((a, b) => a - b);
    const bl = groupOf(start, black).liberties.sort((a, b) => a - b);
    expect(wl).toEqual(
      [at(RACE_POINTS.whiteOut), at(RACE_POINTS.shared)].sort((a, b) => a - b),
    );
    expect(bl).toEqual(
      [at(RACE_POINTS.blackOut), at(RACE_POINTS.shared)].sort((a, b) => a - b),
    );
  });

  it("흑이 A에 두면 백만 단수가 되고, 백이 C를 메워도 흑이 B에 두어 먼저 따낸다", () => {
    let board = place(start, RACE_POINTS.whiteOut, 1);
    expect(groupOf(board, white).liberties).toHaveLength(1);
    expect(groupOf(board, black).liberties).toHaveLength(2);
    // 백은 공배 B에 둘 수 없다(스스로 활로를 모두 메우고 아무것도 따내지 못한다)
    expect(tryPlace(board, at(RACE_POINTS.shared), 2).ok).toBe(false);
    board = place(board, RACE_POINTS.blackOut, 2);
    expect(groupOf(board, black).liberties).toHaveLength(1);
    board = place(board, RACE_POINTS.shared, 1);
    expect(board[white]).toBe(0);
    expect(board[black]).toBe(1);
  });

  it("흑이 공배 B부터 메우면 흑 활로도 하나로 줄어, 백이 C에 두어 흑 무리를 따낸다", () => {
    let board = place(start, RACE_POINTS.shared, 1);
    expect(groupOf(board, black).liberties).toHaveLength(1);
    board = place(board, RACE_POINTS.blackOut, 2);
    expect(board[black]).toBe(0);
  });
});

describe("중반 단원: 행마 그림", () => {
  it("한 칸 뛰기는 같은 줄 두 칸 차, 날일자는 1·2칸, 눈목자는 1·3칸 떨어져 있다", () => {
    const gap = ([a, b]: readonly string[]) => {
      const pa = at(a as string);
      const pb = at(b as string);
      const dx = Math.abs((pa % PUZZLE_SIZE) - (pb % PUZZLE_SIZE));
      const dy = Math.abs(
        Math.floor(pa / PUZZLE_SIZE) - Math.floor(pb / PUZZLE_SIZE),
      );
      return [Math.min(dx, dy), Math.max(dx, dy)];
    };
    expect(gap(SHAPE_POINTS.jump)).toEqual([0, 2]);
    expect(gap(SHAPE_POINTS.knight)).toEqual([1, 2]);
    expect(gap(SHAPE_POINTS.largeKnight)).toEqual([1, 3]);
  });

  it("호구의 입 A에 백이 들어오면 바로 단수가 되고, 흑이 그 활로에 두어 따낸다", () => {
    let board: Board = emptyBoard(PUZZLE_SIZE);
    for (const s of SHAPE_POINTS.tiger) board = place(board, s, 1);
    board = place(board, SHAPE_POINTS.mouth, 2);
    const libs = groupOf(board, at(SHAPE_POINTS.mouth)).liberties;
    expect(libs).toHaveLength(1);
    const taken = tryPlace(board, libs[0] as number, 1);
    if (!taken.ok) throw new Error(taken.error);
    expect(taken.board[at(SHAPE_POINTS.mouth)]).toBe(0);
  });
});
