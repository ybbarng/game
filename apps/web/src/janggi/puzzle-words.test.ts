/** 잡힐 기물 지키기·잡을까 말까·묶인 기물의 도움말과 양수겸장의 틀린 수 글이 모든 문제에서 참인지 */
import {
  applyMove,
  type Board,
  type Kind,
  legalMoves,
  PIECE_VALUE,
  pointName,
  pseudoTargets,
  xyOf,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { DEFEND_HINT, FORK_WRONG, PIN_HINT, TRADE_HINT } from "./puzzle-words";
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
      "상대가 내 기물 가운데 무엇을 노리는지 먼저 찾아요. 그 기물을 비키거나, 잡히면 다시 잡을 수 있게 지키거나, 잡으러 오는 길을 끊어요.",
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

const valueAt = (board: Board, at: number) => {
  const cell = board[at];
  return cell ? PIECE_VALUE[cell[1] as Kind] : 0;
};

describe("잡을까 말까", () => {
  it("정답도 다시 잡히거나 노려지던 다른 기물을 내주지만, 주고받은 점수는 어느 답에도 내가 더 얻는다", () => {
    expect(TRADE_HINT).toBe(
      "잡은 뒤 상대가 무엇을 잡아 갈지 봐요. 방금 옮긴 내 기물일 수도, 처음부터 노려지던 다른 기물일 수도 있어요. 주고받은 점수를 견줘 내가 더 얻는 수를 찾아요.",
    );
    expect(setOf("trade").summary).toContain(
      "다시 잡히거나 그사이 다른 기물을 잃어도 이득인지 따져 골라요.",
    );
    const back: string[] = [];
    const other: string[] = [];
    for (const p of setOf("trade").puzzles) {
      const board = puzzleState(p).board;
      const move = parseMove(p.solution);
      const after = applyMove(board, move);
      const aimed = new Set(legalMoves(board, "h").map((m) => m.to));
      for (const reply of legalMoves(after, "h")) {
        if (!after[reply.to]?.startsWith("c")) continue;
        // 잡혀도 되잡을 수 있으면 잡으러 온 기물의 점수를 돌려받는다
        const taken = applyMove(after, reply);
        const again = legalMoves(taken, "c").some((m) => m.to === reply.to)
          ? valueAt(taken, reply.to)
          : 0;
        const net = valueAt(board, move.to) - valueAt(after, reply.to) + again;
        expect(net, `${p.id} ${pointName(reply.to)}`).toBeGreaterThan(0);
        if (reply.to === move.to) back.push(p.id);
        else {
          expect(aimed.has(reply.to), `${p.id} 처음부터 노려짐`).toBe(true);
          other.push(p.id);
        }
      }
    }
    expect([...new Set(back)]).toEqual(["trade-30", "trade-25", "trade-29"]);
    expect([...new Set(other)]).toEqual([
      "trade-24",
      "trade-30",
      "trade-27",
      "trade-28",
    ]);
  });
});

describe("묶인 기물", () => {
  /** 이 차와 한의 궁이 한 줄이고 사이에 기물이 하나뿐이면 그 기물의 자리 */
  const between = (board: Board, rook: number): number | null => {
    const king = board.indexOf("hK");
    const [rx, ry] = xyOf(rook);
    const [kx, ky] = xyOf(king);
    if (rx !== kx && ry !== ky) return null;
    const inside = board.flatMap((cell, at) => {
      const [x, y] = xyOf(at);
      return cell !== "" &&
        at !== rook &&
        at !== king &&
        x >= Math.min(rx, kx) &&
        x <= Math.max(rx, kx) &&
        y >= Math.min(ry, ky) &&
        y <= Math.max(ry, ky)
        ? [at]
        : [];
    });
    return inside.length === 1 ? (inside[0] as number) : null;
  };

  it("두기 전에는 묶인 기물이 없고, 차와 궁 사이에 한의 마나 포 하나만 놓이게 옮기는 수는 정답뿐이다", () => {
    expect(PIN_HINT).toBe(
      "내 차와 한의 궁 사이에 한의 마나 포 하나만 놓이게 차를 옮겨요. 그 기물은 비키면 궁이 잡혀 도망가지 못해요.",
    );
    const { puzzles } = setOf("pin");
    expect(puzzles.length).toBeGreaterThan(0);
    for (const p of puzzles) {
      const board = puzzleState(p).board;
      const move = parseMove(p.solution);
      for (const [at, cell] of board.entries()) {
        const wall = cell === "cR" ? between(board, at) : null;
        expect(wall !== null && board[wall]?.startsWith("h"), p.id).toBe(false);
      }
      const fits = legalMoves(board, "c").filter((m) => {
        if (board[m.from] !== "cR") return false;
        const moved = applyMove(board, m);
        const wall = between(moved, m.to);
        return wall !== null && ["hN", "hC"].includes(moved[wall] ?? "");
      });
      expect(
        fits.map((m) => `${pointName(m.from)}-${pointName(m.to)}`),
        p.id,
      ).toEqual([p.solution]);
      const after = applyMove(board, move);
      const pinned = between(after, move.to);
      if (pinned === null) throw new Error(`${p.id}: 묶은 기물이 없다`);
      expect(pseudoTargets(after, move.to), p.id).toContain(pinned);
      expect(
        legalMoves(after, "h").filter((m) => m.from === pinned),
        p.id,
      ).toEqual([]);
    }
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

  it("큰 기물 둘이나 궁과 큰 기물을 함께 노리는 수는 문제마다 정답뿐이다", () => {
    expect(FORK_WRONG).toBe("큰 기물 둘을 함께 노리지 못해요.");
    for (const p of setOf("fork").puzzles) {
      const board = puzzleState(p).board;
      const both = legalMoves(board, "c")
        .filter((m) => aims(board, m) >= 2)
        .map((m) => `${pointName(m.from)}-${pointName(m.to)}`);
      expect(both, p.id).toEqual([p.solution]);
    }
  });
});
