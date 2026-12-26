// 수 배우기 「빅장, 부를까 피할까」·「빅장 길을 막고 외통하기」의 문제가 빅장 하나 때문에 풀리는지 엔진으로 다시 센다
// (docs/60 2-4절). 두 묶음 모두 기본 규칙(빅장이 되면 점수로 끝남)이다.
import { negamax } from "@game/janggi-ai";
import {
  applyMove,
  type Board,
  HAN_BONUS,
  inCheck,
  isCheckmate,
  kingsFacing,
  legalMoves,
  type Move,
  mateInOneMoves,
  materialScore,
  pointName,
  step,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { barsBikjang, choLead, explainBarred, facingMoves } from "./bikjang";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { explainSolved, judgeMove, parseMove, puzzleState } from "./study";

const setOf = (id: string) =>
  (JANGGI_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []).map((p) => ({
    p,
    board: puzzleState(p).board,
    answer: parseMove(p.solution),
  }));
type Row = ReturnType<typeof setOf>[number];
const named = (rows: Row[]) => rows.map((r) => [r.p.id, r] as const);
const name = (m: Move) => `${pointName(m.from)}-${pointName(m.to)}`;

const facing = setOf("facing");
const behind = setOf("mate-behind");
const ahead = facing.filter((r) => choLead(r.board) > 0);
const trailing = facing.filter((r) => choLead(r.board) < 0);

/** 한이 다음 수에 빅장을 불러 점수로 이길 수 있나 */
const hanWinsByFacing = (board: Board) =>
  facingMoves(board, "h").some((m) => choLead(applyMove(board, m)) < 0);

describe("「빅장, 부를까 피할까」", () => {
  it("앞선 판과 뒤진 판이 다섯씩이고, 잇달아 번갈아 오지만은 않는다", () => {
    expect([ahead.length, trailing.length]).toEqual([5, 5]);
    const turns = facing.map((r) => choLead(r.board) > 0);
    const changes = turns.filter((t, i) => i > 0 && t !== turns[i - 1]).length;
    expect(changes).toBeLessThan(facing.length - 2);
  });

  it.each(named(facing))(
    "%s: 빅장을 부르는 내 수가 하나 있고, 기물을 잡거나 외통하는 수로는 풀리지 않는다",
    (_id, { board }) => {
      expect(facingMoves(board, "c")).toHaveLength(1);
      expect(mateInOneMoves(board, "c")).toEqual([]);
    },
  );

  it.each(named(ahead))(
    "%s(앞섬): 정답은 빅장이고 그 자리에서 점수로 이긴다",
    (_id, { p, board, answer }) => {
      expect(facingMoves(board, "c").map(name)).toEqual([p.solution]);
      const done = step(puzzleState(p), 0, { type: "move", ...answer });
      expect(done.ok && done.state.result).toMatchObject({
        kind: "score",
        reason: "bikjang",
        seat: 0,
      });
    },
  );

  it.each(named(trailing))(
    "%s(뒤짐): 정답 말고는 모두 빅장으로 바로 진다",
    (_id, { p, board, answer }) => {
      const safe = legalMoves(board, "c", false).filter((m) => {
        const after = applyMove(board, m);
        return !kingsFacing(after) && !hanWinsByFacing(after);
      });
      expect(safe.map(name)).toEqual([p.solution]);
      // 쉬어도 진다. 그래서 꼭 막아야 한다
      expect(hanWinsByFacing(board)).toBe(true);
      expect(barsBikjang(board, answer)).not.toBeNull();
    },
  );

  it.each(named(trailing))(
    "%s(뒤짐): 막은 뒤 바로 외통을 당하거나 큰 기물을 잃지 않는다",
    (_id, { board, answer }) => {
      const after = applyMove(board, answer);
      expect(
        legalMoves(after, "h", false).some((m) =>
          isCheckmate(applyMove(after, m), "c"),
        ),
      ).toBe(false);
      const later = -negamax(after, "h", 3, -Infinity, Infinity, {
        bikjangScore: true,
      });
      expect(later).toBeGreaterThanOrEqual(choLead(board) * 100 - 150);
    },
  );

  it("덤을 잊으면 뒤진 판 다섯 가운데 셋을 앞선 판으로 잘못 보고, 해설이 그것을 말한다", () => {
    const fooled = trailing.filter((r) => choLead(r.board) + HAN_BONUS > 0);
    expect(fooled).toHaveLength(3);
    for (const { p, board, answer } of trailing)
      expect(
        explainSolved(p, board, answer).some((l) => l.includes("덤을 빼고")),
        p.id,
      ).toBe(choLead(board) + HAN_BONUS > 0);
  });

  it.each(named(facing))(
    "%s: 해설이 두 편 점수와 앞선 편을 말한다",
    (_id, { p, board, answer }) => {
      const lines = explainSolved(p, board, answer);
      expect(lines[0]).toBe(
        `초는 ${materialScore(board, "c")}점, 한은 덤 1.5점을 더해 ${materialScore(board, "h")}점이에요. ${choLead(board) > 0 ? "초가" : "한이"} 앞서요.`,
      );
      expect(lines.join(" ")).toContain(
        choLead(board) > 0
          ? "점수로 끝나 초가 이겨요"
          : (explainBarred(board, answer)[0] as string),
      );
    },
  );
});

/** 한이 빅장을 부를 수 있다는 것을 모르는 풀이(빅장이 되는 수는 없는 셈)로 두 수 외통으로 보이는 첫 수 */
function looksLikeMate(board: Board): string[] {
  const mated = (b: Board) =>
    inCheck(b, "h") && legalMoves(b, "h", true).length === 0;
  const canMate = (b: Board) =>
    legalMoves(b, "c", true).some((m) => mated(applyMove(b, m)));
  return legalMoves(board, "c", true)
    .filter((m) => {
      const after = applyMove(board, m);
      if (mated(after)) return true;
      if (!inCheck(after, "h") && !canMate(after)) return false;
      return legalMoves(after, "h", true).every((r) =>
        canMate(applyMove(after, r)),
      );
    })
    .map(name);
}

describe("「빅장 길을 막고 외통하기」", () => {
  it.each(named(behind))(
    "%s: 초가 점수로 뒤지고, 기물을 하나 잡아도 앞서지 못한다",
    (_id, { board }) => {
      expect(choLead(board)).toBeLessThan(0);
      for (const m of legalMoves(board, "c", false))
        expect(choLead(applyMove(board, m)), name(m)).toBeLessThan(0);
    },
  );

  it.each(named(behind))(
    "%s: 빅장을 모르면 외통으로 보이는 첫 수가 셋 이상 있는데, 정답 말고는 한이 빅장으로 이긴다",
    (_id, { p, board, answer }) => {
      const looks = looksLikeMate(board);
      expect(looks.length).toBeGreaterThanOrEqual(3);
      expect(looks).toContain(p.solution);
      for (const text of looks.filter((m) => m !== p.solution)) {
        const after = applyMove(board, parseMove(text));
        expect(kingsFacing(after) || hanWinsByFacing(after), text).toBe(true);
      }
      expect(facingMoves(applyMove(board, answer), "h")).toEqual([]);
    },
  );

  it("막는 법 둘(사이에 서기·갈 자리 지키기)이 넷씩이고, 정답 기물이 하나로 쏠리지 않는다", () => {
    const hows = behind.map((r) => barsBikjang(r.board, r.answer)?.how);
    expect(hows.filter((h) => h === "between")).toHaveLength(4);
    expect(hows.filter((h) => h === "guard")).toHaveLength(4);
    const rooks = behind.filter((r) => r.board[r.answer.from] === "cR");
    expect(rooks.length / behind.length).toBeLessThanOrEqual(2 / 3);
  });

  it("틀린 첫 수는 틀리고, 해설은 첫 수가 빅장을 어떻게 막았는지부터 말한다", () => {
    const { p, board, answer } = behind[0] as Row & { p: JanggiPuzzle };
    expect(judgeMove(p, puzzleState(p), parseMove("52-54"), 0)).toBe("wrong");
    expect(judgeMove(p, puzzleState(p), answer, 0)).toBe("next");
    expect(explainSolved(p, board, answer)[0]).toBe(
      "첫 수로 차를 55로 옮겨 두 궁이 마주 볼 세로줄을 막았어요. 한의 궁이 15로 가도 빅장이 안 돼요.",
    );
  });
});

describe("빅장을 막은 까닭", () => {
  const of = (rows: Row[], id: string) => {
    const r = rows.find((x) => x.p.id === id) as Row;
    return explainBarred(r.board, r.answer);
  };
  it("내 궁을 비킨 것, 사이에 선 것, 갈 자리를 지킨 것을 갈라 말한다", () => {
    expect(of(facing, "facing-3")).toEqual([
      "궁을 86으로 비켜, 한의 궁이 다음 수에 내 궁과 마주 볼 수 없어요.",
    ]);
    expect(of(facing, "facing-2")[0]).toMatch(/^마를 66으로 옮겨 두 궁이/);
    expect(of(behind, "mate-behind-2")).toEqual([
      "차를 34로 옮겨 25·35를 지켰어요. 한의 궁이 그리로 가면 잡히니, 가서 빅장을 부를 수 없어요.",
    ]);
  });

  it("막지 못하는 수에는 까닭이 없다", () => {
    const { board } = behind[0] as Row;
    expect(barsBikjang(board, parseMove("52-54"))).toBeNull();
    expect(explainBarred(board, parseMove("52-54"))).toEqual([]);
  });

  it("둔 뒤에도 한이 빅장을 부를 수 있으면 어떤 수에도 까닭이 없다", () => {
    let still = 0;
    for (const { board } of [...facing, ...behind])
      for (const m of legalMoves(board, "c", false)) {
        const after = applyMove(board, m);
        if (kingsFacing(after) || facingMoves(after, "h").length === 0)
          continue;
        still++;
        expect(barsBikjang(board, m), name(m)).toBeNull();
      }
    expect(still).toBeGreaterThan(0);
  });
});
