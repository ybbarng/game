// @vitest-environment node
// 포 길 열기의 글: 틀린 수의 안내가 포 길이 열렸는지와 맞는지, 문제에 단 까닭 한 줄(`why`)이 판에서 참인지
import {
  applyMove,
  type Board,
  inCheck,
  kingsFacing,
  legalMoves,
  type Move,
  PIECE_VALUE,
  pointAt,
  pointName,
  pseudoTargets,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { choLead } from "./bikjang";
import { BY_SCORE } from "./material-read";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { cannonOpening, explainSolved, parseMove, puzzleState } from "./study";
import { materialWrong } from "./wrong-reason";
import { lostBy } from "./wrong-reason-suite";

const PUZZLES = JANGGI_PUZZLE_SETS.flatMap(
  (s): readonly JanggiPuzzle[] => s.puzzles,
).filter((p) => p.kind === "cannon");
const nameOf = (m: Move) => `${pointName(m.from)}-${pointName(m.to)}`;

/** 포를 뺀 값 5점 넘는 한의 기물과 궁. 포는 포를 잡지 못한다 */
const big = (cell: string | undefined) =>
  cell === "hK" || cell === "hR" || cell === "hN";

/** 이 수 뒤 초의 포마다 새로 노리는 한의 큰 기물을 센다. 포가 옮겨 갔으면 떠난 자리에서 노리던 것과 견준다 */
function newAims(board: Board, move: Move) {
  const after = applyMove(board, move);
  return after.flatMap((cell, at) => {
    if (cell !== "cC") return [];
    const before = pseudoTargets(board, at === move.to ? move.from : at);
    return pseudoTargets(after, at)
      .filter((t) => big(after[t]) && !before.includes(t))
      .map(() => (at === move.to ? "self" : "opened"));
  });
}

describe("포 길 열기에서 틀린 수의 글", () => {
  it("큰 기물은 차·마와 궁이다", () => {
    expect([PIECE_VALUE.R, PIECE_VALUE.N, PIECE_VALUE.E]).toEqual([13, 5, 3]);
  });

  it("모든 문제의 모든 틀린 수에서, 길이 열렸다·열리지 않았다는 글이 판과 맞는다", () => {
    const seen = { opened: [] as string[], self: [] as string[], none: 0 };
    for (const p of PUZZLES) {
      const { board } = puzzleState(p);
      for (const move of legalMoves(board, "c")) {
        if (nameOf(move) === p.solution) continue;
        const aims = newAims(board, move);
        const wrong = materialWrong(p, board, move)?.wrong;
        const at = `${p.id} ${nameOf(move)}`;
        if (aims.includes("opened")) {
          expect(wrong, at).toBe(
            "포 길은 열렸지만, 이 문제에서 찾는 수가 아니에요.",
          );
          seen.opened.push(at);
        } else if (aims.includes("self")) {
          expect(wrong, at).toBe("이 문제에서 찾는 수가 아니에요.");
          seen.self.push(at);
        } else {
          // 화면의 기본 글 「그 수로는 포 길이 열리지 않아요.」
          expect(wrong, at).toBeUndefined();
          seen.none++;
        }
      }
    }
    expect(seen.opened).toEqual([
      "cannon-5 96-86",
      "cannon-12 76-97",
      "cannon-14 36-19",
      "cannon-14 36-59",
      "cannon-14 36-68",
      "cannon-13 65-64",
    ]);
    expect(seen.self).toHaveLength(6);
    expect(seen.none).toBeGreaterThan(100);
  });
});

describe("길을 연 틀린 수의 도움말", () => {
  /** 도움말이 말하는 세 까닭 가운데 이 수가 드는 것. 어느 것에도 들지 않으면 null(기물을 얻는다) */
  const failing = (board: Board, move: Move) => {
    const lost = lostBy(board, move);
    if (lost > BY_SCORE / 2) return "점수로 짐";
    if (lost > 0) return "되잡지 못함";
    return lost === 0 ? "얻는 것 없음" : null;
  };

  it("길을 연 틀린 수는 모두 세 까닭 가운데 하나에 든다", () => {
    const found = PUZZLES.flatMap((p) => {
      const { board } = puzzleState(p);
      return legalMoves(board, "c")
        .filter((m) => nameOf(m) !== p.solution && cannonOpening(board, m))
        .map((m) => `${p.id} ${nameOf(m)} ${failing(board, m)}`);
    });
    expect(found).toEqual([
      "cannon-5 96-86 얻는 것 없음",
      "cannon-12 76-97 되잡지 못함",
      "cannon-14 36-19 얻는 것 없음",
      "cannon-14 36-59 얻는 것 없음",
      "cannon-14 36-68 얻는 것 없음",
      "cannon-13 65-64 점수로 짐",
    ]);
  });

  it("정답은 어느 까닭에도 들지 않는다", () => {
    expect(
      PUZZLES.filter((p) =>
        failing(puzzleState(p).board, parseMove(p.solution)),
      ).map((p) => p.id),
    ).toEqual([]);
  });
});

describe("포 길 열기 해설에 단 까닭", () => {
  const find = (id: string) => {
    const puzzle = PUZZLES.find((p) => p.id === id) as JanggiPuzzle;
    const { board } = puzzleState(puzzle);
    const move = parseMove(puzzle.solution);
    const lines = explainSolved(puzzle, board, move);
    return {
      board,
      after: applyMove(board, move),
      target: cannonOpening(board, move)?.target ?? -1,
      lines,
      last: lines.at(-1),
    };
  };
  /** 노린 기물이 갈 수 있는 곳마다, 거기서 잡을 수 있는 초 기물 */
  const chased = ({ after, target }: ReturnType<typeof find>) =>
    legalMoves(after, "h")
      .filter((m) => m.from === target)
      .map((m) => {
        const next = applyMove(after, m);
        return {
          to: pointName(m.to),
          by: legalMoves(next, "c")
            .filter((c) => c.to === m.to)
            .map((c) => next[c.from]),
        };
      });

  /** 노린 기물을 들어낸 판 */
  const lift = ({ after, target }: ReturnType<typeof find>): Board =>
    after.map((cell, at) => (at === target ? "" : cell));

  it("cannon-11: 차가 비키면 상이 궁을 잡고, 상을 잡으면 포가 다시 잡는다", () => {
    const at = find("cannon-11");
    expect(at.last).toContain("58의 차가 상(59)의 길을 막고 있어요.");
    expect(pointName(at.target)).toBe("58");
    const king = at.after.indexOf("hK");
    expect(pseudoTargets(at.after, pointAt("59"))).not.toContain(king);
    expect(pseudoTargets(lift(at), pointAt("59"))).toContain(king);
    expect(chased(at)).toEqual([{ to: "59", by: ["cC"] }]);
  });

  it("cannon-12: 차가 가는 곳마다 포·마·궁 가운데 하나가 잡는다", () => {
    const at = find("cannon-12");
    expect(at.last).toContain("93의 차는 어디로 가도 내 포·마·궁");
    expect(pointName(at.target)).toBe("93");
    const runs = chased(at);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs.filter((r) => r.by.length === 0)).toEqual([]);
    expect(new Set(runs.flatMap((r) => r.by))).toEqual(
      new Set(["cC", "cN", "cK"]),
    );
  });

  it("cannon-13: 차가 옆으로 비키면 포가 궁을 잡고, 세로줄로 가면 다시 잡힌다", () => {
    const at = find("cannon-13");
    expect(at.lines.at(-2)).toContain("45의 차가 옆으로 비키면 포가");
    expect(pointName(at.target)).toBe("45");
    expect(pseudoTargets(lift(at), pointAt("95"))).toContain(
      at.after.indexOf("hK"),
    );
    const runs = chased(at);
    expect(runs.map((r) => r.to[1])).toEqual(["5", "5", "5"]);
    expect(runs.filter((r) => r.by.length === 0)).toEqual([]);
  });

  it("cannon-13: 졸이 64로 비키면 한의 궁이 36으로 와 빅장으로 이기고, 66으로 비키면 빅장이 없다", () => {
    const at = find("cannon-13");
    expect(at.last).toContain("졸을 64로 비켜도 포 길은 열려요.");
    const other = parseMove("65-64");
    expect(cannonOpening(at.board, other)?.target).toBe(at.target);
    const calls = (board: Board) =>
      legalMoves(board, "h")
        .map((m) => ({ name: nameOf(m), next: applyMove(board, m) }))
        .filter(({ next }) => kingsFacing(next));
    const called = calls(applyMove(at.board, other));
    expect(called.map((c) => c.name)).toEqual(["35-36"]);
    expect(choLead(called[0]?.next as Board)).toBeLessThan(0);
    expect(calls(at.after)).toEqual([]);
  });

  it("cannon-14: 한이 어떻게 장군을 풀어도 상이 41의 차를 잡고 되잡히지 않는다. 다음에 잃는 것은 많아야 포 하나다", () => {
    const at = find("cannon-14");
    expect(at.lines.slice(1)).toEqual([
      expect.stringContaining("한의 차(41)도 함께 노려서"),
      expect.stringContaining("한이 75의 포를 잡아도(7점)"),
      expect.stringContaining("상을 19·59·68로 비켜도"),
    ]);
    const replies = legalMoves(at.after, "h");
    expect(replies.length).toBeGreaterThan(0);
    for (const reply of replies) {
      const board = applyMove(at.after, reply);
      const take = legalMoves(board, "c").find((m) => nameOf(m) === "64-41");
      expect(take && board[take.to], nameOf(reply)).toBe("hR");
      const taken = applyMove(board, take as Move);
      const lost = legalMoves(taken, "h")
        .filter((m) => taken[m.to] !== "")
        .map((m) => `${pointName(m.to)} ${taken[m.to]}`);
      expect([...new Set(lost)], nameOf(reply)).toEqual(["75 cC"]);
    }
  });

  it("cannon-14: 상이 비켜 포 장군이 되는 다른 자리는 19·59·68뿐이고, 어디서도 얻는 기물이 없다", () => {
    const { board } = find("cannon-14");
    const others = legalMoves(board, "c").filter(
      (m) => nameOf(m) !== "36-64" && cannonOpening(board, m),
    );
    expect(others.map(nameOf)).toEqual(["36-19", "36-59", "36-68"]);
    expect(others.map((m) => inCheck(applyMove(board, m), "h"))).toEqual([
      true,
      true,
      true,
    ]);
    // 얻은 값이 없다(잃은 값이 0 이상)
    for (const m of others)
      expect(lostBy(board, m), nameOf(m)).toBeGreaterThanOrEqual(0);
  });
});
