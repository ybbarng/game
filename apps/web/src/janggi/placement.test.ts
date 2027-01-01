// 장기 수 배우기의 모든 문제가 실제 장기에서 나올 수 있는 놓임인지
import { type Board, pointAt, pointName } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { placementProblems, previousHanMove } from "./placement-suite";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { puzzleState } from "./study";

/** 아직 바꾸지 않은 판. 바꾸는 PR에서 지운다 */
const NOT_YET: readonly string[] = [
  "fork-3",
  "fork-6",
  "fork-11",
  "trade-2",
  "trade-3",
  "trade-4",
  "trade-5",
  "trade-7",
  "trade-8",
  "trade-9",
  "trade-10",
  "trade-11",
  "mate-behind-6",
];

/** 놓임은 맞지만 한의 바로 앞 수가 없는 판. 바꾸는 PR에서 지운다 */
const NO_PREVIOUS: readonly string[] = ["escape-6", "counter-10"];

const boardOf = (pieces: Record<string, string>): Board => {
  const board: string[] = Array(90).fill("");
  for (const [at, piece] of Object.entries(pieces)) board[pointAt(at)] = piece;
  return board as Board;
};

describe("장기 문제의 놓임", () => {
  it("모든 문제는 실제 장기에서 나올 수 있는 판이다(아직 바꾸지 않은 판은 이름으로 뺀다)", () => {
    const broken = JANGGI_PUZZLE_SETS.flatMap(
      (s): readonly JanggiPuzzle[] => s.puzzles,
    ).filter((p) => placementProblems(puzzleState(p).board).length > 0);
    expect(broken.map((p) => p.id).sort()).toEqual([...NOT_YET].sort());
  });

  it("모든 문제는 한의 바로 앞 수가 있는 판이다(아직 바꾸지 않은 판은 이름으로 뺀다)", () => {
    const stuck = JANGGI_PUZZLE_SETS.flatMap(
      (s): readonly JanggiPuzzle[] => s.puzzles,
    ).filter((p) => !previousHanMove(puzzleState(p).board));
    // 놓임부터 잘못된 판은 되돌린 판도 잘못이라 함께 걸린다
    expect(stuck.map((p) => p.id).sort()).toEqual(
      [...NOT_YET, ...NO_PREVIOUS].sort(),
    );
  });

  // 초 궁이 포 03의 장군을 받고 있다
  const checked = {
    "14": "hK",
    "35": "hN",
    "69": "hE",
    "86": "cR",
    "03": "hC",
    "05": "cN",
    "06": "cK",
  };

  it.each([
    ["포가 넘어올 기물이 없다", { ...checked, "55": "hP" }, null],
    ["포가 53을 넘어왔다", { ...checked, "53": "hP" }, ["13-03", ""]],
    [
      "병이 75에서 내려왔다",
      { "14": "hK", "85": "hP", "95": "cK" },
      ["75-85", ""],
    ],
    [
      "병이 내려올 자리가 막혔고, 옆에서는 이미 장군이었다",
      { "14": "hK", "75": "cP", "85": "hP", "95": "cK" },
      null,
    ],
    [
      "차가 궁성 대각선으로 그냥 왔으면 두 궁이 마주 보고 있었다. 초 졸을 잡으며 왔다",
      { "24": "hK", "34": "hR", "84": "cK" },
      ["16-34", "cP"],
    ],
    [
      "놓임부터 잘못된 판은 되돌려도 나올 수 없다",
      { "15": "hK", "31": "hP", "95": "cK", "55": "cP" },
      null,
    ],
  ])("바로 앞 한의 수: %s", (_name, pieces, found) => {
    const move = previousHanMove(boardOf(pieces));
    expect(
      move && [`${pointName(move.from)}-${pointName(move.to)}`, move.taken],
    ).toEqual(found);
  });

  const kings = { "15": "hK", "95": "cK" };

  it.each([
    ["궁", { "45": "hK", "95": "cK" }, ["45 hK: 궁성 밖"]],
    ["사", { ...kings, "67": "cA" }, ["67 cA: 궁성 밖"]],
    ["졸", { ...kings, "81": "cP" }, ["81 cP: 출발 줄보다 뒤"]],
    ["병", { ...kings, "31": "hP" }, ["31 hP: 출발 줄보다 뒤"]],
    ["마 셋", { ...kings, "41": "hN", "51": "hN", "61": "hN" }, ["hN 3개"]],
    ["없는 궁", { "95": "cK" }, ["궁이 없다"]],
  ])("%s: 나올 수 없는 까닭을 찾는다", (_name, pieces, problems) => {
    expect(placementProblems(boardOf(pieces))).toEqual(problems);
  });

  it("출발 줄의 졸·병과 상차림만큼의 기물은 나올 수 있다", () => {
    const start = boardOf({
      ...kings,
      "41": "hP",
      "71": "cP",
      "14": "hA",
      "16": "hA",
      "12": "hN",
      "18": "hN",
    });
    expect(placementProblems(start)).toEqual([]);
  });
});
