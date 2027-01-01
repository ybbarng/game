// @vitest-environment node
/*
 * 패를 되따낼 수 있는 작은 판에서도 지나온 판을 이어 읽는지 본다(엔진 쪽은 packages/baduk-engine의 puzzle-repeat.test.ts).
 * 한 수마다 지금 판만 넘겨 다시 읽으면 되따내기가 막히지 않아 두 편이 끝없이 되따낸다
 */
import { type Board, pointAt, type Stone } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import type { BadukPuzzle } from "./puzzles";
import { raceKoWinner } from "./race-ko";
import { endgameGain } from "./study";
import { playLine, stakeOf, turnedPoints } from "./study-explain";

/** 위 줄부터 적은 판. X 흑, O 백 */
const boardOf = (...rows: string[]): Board =>
  [...rows.join("")].map((c) => (c === "X" ? 1 : c === "O" ? 2 : 0));

describe("패를 되따낼 수 있는 판", () => {
  // 흑이 위 백 셋을 따내면 백은 왼쪽에서 흑 하나를 따내고, 흑이 바로 되따내면 앞의 판이 다시 나온다
  const board = boardOf("X.OO", ".XOX", "XOXX", "OO.O");
  const spot = [1, 4];

  it("끝내기 한 곳의 해설 자료는 되따내기가 막힌 판에서 끝난다", () => {
    expect(turnedPoints(board, spot)).toEqual([]);
    expect(stakeOf(board, spot)).toEqual({ kind: "잡는다", stones: [2, 3, 6] });
  });

  it("끝내기 한 곳에서 는 점수도 되따내기가 막힌 판에서 센다", () => {
    expect(endgameGain(board, spot, 2)).toEqual({ black: 2, white: -1 });
  });

  it("해설의 「백이 둔 뒤 흑이 두는 곳」은 방금 따낸 패를 백이 바로 되따낸다고 하지 않는다", () => {
    // 흑 E5가 백 D5를 따낸다. 백이 D5에 되따내면 처음 판이 다시 나오니 남은 D1에 둔다
    const puzzle: Extract<BadukPuzzle, { kind: "endgame" }> = {
      id: "ko-line",
      kind: "endgame",
      mode: "reverse",
      black: ["D9", "D8", "D7", "D6", "C5", "D4", "D3", "D2", "C1"],
      white: ["E9", "E8", "E7", "E6", "D5", "F5", "E4", "E3", "E2", "E1"],
      spots: [["D5", "E5"], ["D1"]],
      target: "E9",
      solution: "E5",
    };
    expect(playLine(puzzle, pointAt("E5", 9))).toEqual({
      white: "D1",
      black: "D5",
    });
  });

  it.each<[string, Board, number, number, Stone, number, Stone]>([
    // 이름, 판, 흑 무리, 백 무리, 먼저 두는 편, 깊이, 모든 패를 이기는 편
    ["셋째 줄 귀", boardOf("OO.X", "XXOO", "X.O.", "X..O"), 3, 15, 1, 8, 1],
    ["아래 빈 줄", boardOf("XXX.", "OXOO", ".XO.", "X..."), 1, 10, 1, 5, 1],
    ["위 빈 줄", boardOf(".X..", "OXX.", "OOOO", "XX.X"), 1, 8, 2, 5, 2],
  ])(
    "수상전(%s): 모든 패를 이기는 편이 따낸다(기억 없이 읽은 값)",
    (_name, race, black, white, turn, depth, free) => {
      const area = race.flatMap((c, i) => (c === 0 ? [i] : []));
      const problem = { black, white, area };
      expect(raceKoWinner(race, problem, turn, depth, free)).toBe(free);
    },
  );

  it("수상전: 둘 수 없던 되따내기에 기댄 답을 다른 길에서 다시 쓰지 않는다(기억 없이 읽으면 아무도 못 따낸다)", () => {
    const race = boardOf(".XOO", "XXX.", ".XOO", "..O.");
    const area = race.flatMap((c, i) => (c === 0 ? [i] : []));
    const problem = { black: 5, white: 10, area };
    expect(raceKoWinner(race, problem, 2, 7, 1)).toBe(0);
  });
});
