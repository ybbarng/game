import { describe, expect, it } from "vitest";

import {
  type Board,
  boardHash,
  type Cell,
  type Stone,
  tryPlace,
} from "./board";
import {
  canKill,
  canLive,
  captureMoves,
  endgameReader,
  ladderMoves,
  raceDefense,
  raceWinner,
} from "./puzzle";

/*
 * 같은 판이 다시 나오는 수는 둘 수 없어, 같은 장면도 어떤 길로 왔느냐에 따라 답이 다르다. 읽기가 다른 길에서 읽어 둔 답을
 * 그대로 쓰면 틀린다(2026-12-31까지의 엔진). 아래 작은 판들은 그렇게 읽으면 답이 달라지는 판이다.
 * 수상전은 여기서 기억 없이 다시 읽어 견주고, 나머지의 답은 따로 적은 것이 없으면 엔진의 기억만 끄고 읽은 값이다
 */

/** 위 줄부터 적은 판. X 흑, O 백 */
const boardOf = (...rows: string[]): Cell[] =>
  [...rows.join("")].map((c) => (c === "X" ? 1 : c === "O" ? 2 : 0));
const emptyPoints = (b: Board) => b.flatMap((c, i) => (c === 0 ? [i] : []));
const other = (s: Stone): Stone => (s === 1 ? 2 : 1);

/** 길 위의 판이 다시 나오지 않는 수를 둔 판들 */
const nextBoards = (
  b: Board,
  area: readonly number[],
  turn: Stone,
  path: readonly string[],
): Board[] =>
  area.flatMap((at) => {
    const placed = tryPlace(b, at, turn);
    return placed.ok && !path.includes(boardHash(placed.board))
      ? [placed.board]
      : [];
  });

/** 기억 없이 읽은 수상전: 먼저 상대 무리를 따낸 편, 정한 수 안에 못 따내면 0 */
function winnerWithoutMemo(
  b: Board,
  race: { black: number; white: number; area: readonly number[] },
  turn: Stone,
  depth: number,
  passed: boolean,
  path: readonly string[],
): 0 | Stone {
  if (b[race.white] !== 2) return 1;
  if (b[race.black] !== 1) return 2;
  if (depth === 0) return 0;
  const results = [
    passed ? 0 : winnerWithoutMemo(b, race, other(turn), depth - 1, true, path),
    ...nextBoards(b, race.area, turn, path).map((next) =>
      winnerWithoutMemo(next, race, other(turn), depth - 1, false, [
        ...path,
        boardHash(next),
      ]),
    ),
  ];
  if (results.includes(turn)) return turn;
  return results.includes(0) ? 0 : other(turn);
}

describe("같은 판이 다시 나올 수 있는 판의 읽기는 어떤 길로 읽었는지에 흔들리지 않는다", () => {
  const scores = (b: Board, turn: Stone) =>
    endgameReader(b, emptyPoints(b))
      .choose(b, turn)
      .choices.map((c) => c.score);

  it("끝내기: 첫 수마다의 점수 차", () => {
    const b = boardOf("XOOO", ".OXO", "XOXO", "O.XO");
    expect(scores(b, 1)).toEqual([-16, -16]);
    expect(scores(b, 2)).toEqual([-16, -16, -4]);
    const wide = boardOf("X.O.", "OOXO", "O.XX", "OOOX");
    expect(scores(wide, 2)).toEqual([-3, -6, -16, -4]);
  });

  it("끝내기: 읽어 둔 답을 가져다 쓴 답도 그 답이 기댄 판에 기댄다", () => {
    // 이 두 판은 기억을 끄면 4분 안에 다 읽지 못해, 값을 기억 없이 확인하지 못했다. 고친 엔진으로 읽은 값이다
    const small = boardOf(".OX.", "X.OX", "O.OO", "XXOO");
    expect(scores(small, 1)).toEqual([-16, -16, -3, -16]);
    const wide = boardOf("XXOX.", "XX..O", "XOOOO", "XXXOO", "XO.XX");
    expect(scores(wide, 2)).toEqual([16, -12, 7, 2, 7]);
  });

  it("수상전: 이긴 편이 기억 없이 읽은 값과 같다", () => {
    const b = boardOf("XXX.", "X.O.", "XXOO", "XXXO");
    const race = { black: 4, white: 6, area: emptyPoints(b) };
    for (const turn of [1, 2] as const) {
      const exact = winnerWithoutMemo(b, race, turn, 8, false, [boardHash(b)]);
      expect(exact).toBe(0);
      expect(raceWinner(b, race, turn, 8)).toBe(exact);
    }
  });

  it("수상전에서 백이 버티는 수", () => {
    const b = boardOf("OOO.", ".OXO", ".XXO", "XX.O");
    const race = { black: 13, white: 15, area: emptyPoints(b) };
    expect(raceDefense(b, race, 7)).toBe(3);
    const wide = boardOf("OX.OO", "OOOOO", "OXXXX", "OXXXX", "...X.");
    const wideRace = { black: 19, white: 9, area: emptyPoints(wide) };
    expect(raceDefense(wide, wideRace, 6)).toBe(2);
  });

  it("사는지", () => {
    const b = boardOf(".X.O", ".OOO", "OXXX", ".XXX");
    const problem = { target: 5, area: emptyPoints(b) };
    expect(canLive(b, problem, 1, 7)).toBe(true);
    expect(canLive(b, problem, 2, 7)).toBe(true);
  });

  it("잡는지", () => {
    const b = boardOf(".OOO", ".XO.", "XX.X", ".XXX");
    const problem = { target: 1, area: emptyPoints(b) };
    expect(canKill(b, problem, 1, 6)).toBe(true);
    expect(canKill(b, problem, 2, 6)).toBe(true);
  });

  it("정한 수 안에 따내는 첫 수", () => {
    const b = boardOf(".OXO", ".O..", "XXXO", "XXOO");
    expect(captureMoves(b, 1, 1, 4)).toEqual([6]);
    const wide = boardOf("OX.X", "OOX.", ".O.X", "OXX.");
    expect(captureMoves(wide, 1, 4, 4)).toEqual([2, 7, 8, 10]);
  });

  it("축: 잡는 데 걸리는 수", () => {
    const moves = (b: Board, white = 10) =>
      emptyPoints(b).map((at) => ladderMoves(b, 1, white, at));
    const wide = boardOf("OX.OO", "OOXOO", ".OXOX", ".X.XX", "XX.OX");
    expect(moves(wide, 11)).toEqual([2, 1, 4, 5, null]);
    expect(moves(boardOf(".XXO", "XXOO", ".OOX", "OX.X"))).toEqual([
      null,
      null,
      null,
    ]);
    expect(moves(boardOf("XOXO", "X...", "XOOX", ".XOO"))).toEqual([
      5,
      5,
      null,
      null,
    ]);
  });
});
