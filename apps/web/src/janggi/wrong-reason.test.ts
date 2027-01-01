import { type Board, pointAt } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { BY_SCORE, MATED, materialAfter } from "./material-read";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { parseMove, puzzleState } from "./study";
import { lostBy, materialWrong } from "./wrong-reason";

const puzzleOf = (id: string) =>
  JANGGI_PUZZLE_SETS.flatMap((s): readonly JanggiPuzzle[] => s.puzzles).find(
    (p) => p.id === id,
  ) as JanggiPuzzle;

/** 화면이 고르는 까닭. null이면 묶음의 기본 글 */
const reasonOf = (id: string, move: string) =>
  materialWrong(puzzleOf(id), puzzleState(puzzleOf(id)).board, parseMove(move));

const boardOf = (pieces: Record<string, string>): Board => {
  const board: string[] = Array(90).fill("");
  for (const [at, piece] of Object.entries(pieces)) board[pointAt(at)] = piece;
  return board as Board;
};

describe("기물 점수 읽기", () => {
  const kings = { "14": "hK", "96": "cK" };

  it("지키지 않은 기물은 그 값만큼 얻고, 지킨 기물은 더 싼 기물로 잡을 때만 얻는다", () => {
    // 초 차(51)가 한 상(53)을 잡는다. 둘째 판은 한 차(59)가 그 상을 지킨다
    const free = boardOf({ ...kings, "51": "cR", "53": "hE" });
    const held = boardOf({ ...kings, "51": "cR", "53": "hE", "59": "hR" });
    const now = (b: Board) => materialAfter(b, "c", -12);
    expect(materialAfter(free, "c", 0) - now(free)).toBe(3);
    expect(materialAfter(held, "c", 0) - now(held)).toBe(0);
  });

  it("두 궁이 마주 보면 기물을 더 읽지 않고 점수로 끝난다", () => {
    const facing = boardOf({ "15": "hK", "95": "cK", "51": "cR", "53": "hE" });
    expect(materialAfter(facing, "c", 3)).toBe(BY_SCORE);
    expect(materialAfter(facing, "h", 3)).toBe(-BY_SCORE);
  });
});

describe("기물을 얻거나 지키는 문제에서 틀린 수의 까닭", () => {
  it.each([
    // 두자마자 빅장
    ["defend-2", "76-68", "빅장이 되어 점수로 졌어요."],
    ["escape-7", "04-05", "빅장이 되어 점수로 졌어요."],
    ["block-7", "86-85", "이 문제에서 찾는 수가 아니에요."],
    // 기물을 세기 전에 판이 끝난다
    ["defend-8", "76-99", "그 수로는 외통을 당해요."],
    ["defend-3", "04-05", "한이 빅장을 불러 점수로 이겨요."],
    // 기물을 잃지 않는다
    ["defend-2", "47-55", "기물을 얻는 수가 있어요."],
    ["defend-5", "75-54", "기물을 더 많이 얻는 수가 있어요."],
    ["defend-6", "82-87", "이 문제에서 찾는 수가 아니에요."],
    ["block-5", "98-68", "멱을 막는 수가 아니에요."],
    // 잃은 뒤 다음 수에 되찾는다
    ["block-3", "94-95", "멱을 막는 수가 아니에요."],
    ["trade-6", "43-33", "기물을 더 많이 얻는 수가 있어요."],
    ["palace-6", "16-19", "외통으로 이기는 수가 있어요."],
  ])("%s에서 %s: %s", (id, move, wrong) => {
    expect(reasonOf(id, move)?.wrong).toBe(wrong);
  });

  it.each([
    ["defend-2", "47-39"],
    ["defend-10", "86-85"],
    // 한의 다음 수에는 그대로고, 그다음 수에 기물을 잃는다
    ["defend-8", "76-59"],
    ["escape-1", "84-85"],
    ["trade-4", "39-35"],
    // 잃지도 얻지도 않는 수. 「바로 얻는 이득이 없어요」는 참이다
    ["trade-3", "94-95"],
  ])("%s에서 %s: 기본 글이 참이라 그대로 둔다", (id, move) => {
    expect(reasonOf(id, move)).toBeNull();
  });

  it("빅장으로 끝나는 까닭은 빅장이 무엇인지와 두 편 점수를 함께 말한다", () => {
    const hint = reasonOf("defend-2", "76-68")?.wrongHint;
    expect(hint).toContain("두 궁이 같은 세로줄에서");
    expect(hint).toMatch(/초는 .+점, 한은 덤 1\.5점을 더해 .+점이에요\./);
  });

  it("까닭을 읽지 않는 묶음은 화면의 글을 그대로 쓴다", () => {
    const fork = puzzleOf("fork-1");
    expect(
      materialWrong(fork, puzzleState(fork).board, parseMove(fork.solution)),
    ).toBeNull();
  });

  it("외통과 빅장은 기물 차이와 섞이지 않는다", () => {
    const { board } = puzzleState(puzzleOf("defend-8"));
    expect(lostBy(board, parseMove("76-99"))).toBeGreaterThan(MATED - 100);
    const called = puzzleState(puzzleOf("defend-3")).board;
    const lost = lostBy(called, parseMove("04-05"));
    expect(lost).toBeGreaterThan(BY_SCORE - 100);
    expect(lost).toBeLessThan(BY_SCORE + 100);
  });
});
