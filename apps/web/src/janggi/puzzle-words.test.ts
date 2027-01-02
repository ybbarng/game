/** 잡힐 기물 지키기의 도움말과 양수겸장의 틀린 수 글이 모든 문제에서 참인지 */
import {
  applyMove,
  type Board,
  type Kind,
  legalMoves,
  PIECE_VALUE,
  pointName,
  pseudoTargets,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { DEFEND_HINT, FORK_WRONG } from "./puzzle-words";
import { JANGGI_PUZZLE_SETS } from "./puzzles";
import { hangingPieces, parseMove, puzzleState } from "./study";

const setOf = (id: string) => {
  const set = JANGGI_PUZZLE_SETS.find((s) => s.id === id);
  if (!set) throw new Error(`${id} 묶음이 없다`);
  return set;
};

describe("잡힐 기물 지키기", () => {
  it("모든 정답이 비키기, 다시 잡을 수 있게 지키기, 길 끊기 가운데 꼭 하나다", () => {
    expect(DEFEND_HINT).toBe(
      "상대가 무엇을 노리는지 먼저 찾아요. 그 기물을 비키거나, 잡히면 다시 잡을 수 있게 지키거나, 잡으러 오는 길을 끊어요.",
    );
    expect(setOf("defend").summary).toBe(
      "상대가 내 큰 기물을 공짜로 노려요. 그 기물을 비키거나, 다시 잡을 수 있게 지키거나, 잡으러 오는 길을 끊어요.",
    );
    const ways: Record<"leave" | "guard" | "cut", string[]> = {
      leave: [],
      guard: [],
      cut: [],
    };
    for (const p of setOf("defend").puzzles) {
      const board = puzzleState(p).board;
      const move = parseMove(p.solution);
      const after = applyMove(board, move);
      const [threat] = hangingPieces(board);
      if (!threat) throw new Error(`${p.id}: 노려지는 기물이 없다`);
      if (move.from === threat.at) {
        ways.leave.push(p.id);
        continue;
      }
      // 그 기물은 제자리에 있고, 노리던 기물이 아직 오는지로 가른다
      const coming = threat.attackers.filter((from) =>
        pseudoTargets(after, from).includes(threat.at),
      );
      if (coming.length === 0) {
        ways.cut.push(p.id);
        continue;
      }
      ways.guard.push(p.id);
      for (const from of coming) {
        const taken = applyMove(after, { from, to: threat.at });
        expect(
          legalMoves(taken, "c").some((m) => m.to === threat.at),
          p.id,
        ).toBe(true);
      }
    }
    expect(ways).toEqual({
      leave: [
        "defend-1",
        "defend-2",
        "defend-3",
        "defend-4",
        "defend-5",
        "defend-11",
      ],
      guard: ["defend-7", "defend-8"],
      // 멱을 막는 수와, 포의 다리를 치우는 수
      cut: ["defend-9", "defend-10"],
    });
  });
});

describe("양수겸장", () => {
  /** 이 수로 옮긴 기물이 함께 노리는 한의 궁과 큰 기물(차·포·마)의 수 */
  const aims = (board: Board, move: { from: number; to: number }) => {
    const after = applyMove(board, move);
    return pseudoTargets(after, move.to).filter((at) => {
      const cell = after[at];
      if (!cell?.startsWith("h")) return false;
      return cell[1] === "K" || PIECE_VALUE[cell[1] as Kind] >= 5;
    }).length;
  };

  it("두 곳을 함께 노리는 수는 문제마다 정답뿐이다", () => {
    expect(FORK_WRONG).toBe("두 곳을 노리는 수가 아니에요.");
    for (const p of setOf("fork").puzzles) {
      const board = puzzleState(p).board;
      const both = legalMoves(board, "c")
        .filter((m) => aims(board, m) >= 2)
        .map((m) => `${pointName(m.from)}-${pointName(m.to)}`);
      expect(both, p.id).toEqual([p.solution]);
    }
  });
});
