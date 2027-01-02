// 끝내기 문제에서 틀린 수를 두었을 때의 안내.
// - 표시된 곳 밖: 둘째 수에서는 그 수가 정답보다 나쁜지 확정하지 않았으므로 점수나 선수·후수를 말하면 거짓이 될 수 있다
// - 표시된 곳 안: 「백이 선수로 두고 남은 곳까지 가져가요」 같은 공통 안내가 틀린 수마다 참인지 판으로 본다
import {
  type Action,
  type BadukState,
  type Board,
  type Stone,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { settleMoves } from "./endgame-proof-suite";
import type { Endgame } from "./endgame-settle-suite";
import { endgameWrong } from "./endgame-wrong";
import { newAtari } from "./new-atari";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import {
  defenseFor,
  judgeMove,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";

function played(state: BadukState, seat: 0 | 1, action: Action) {
  const result = step(state, seat, action);
  if (!result.ok) throw new Error("둘 수 없는 수");
  return result.state;
}

const ENDGAMES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "endgame" ? [p] : [],
);

/** 물음이 곳을 부르는 글: 「끝내기가 두 곳(A·B) 남았어요」 */
const NAMES: Record<number, string> = { 2: "A·B", 3: "A·B·C", 4: "A·B·C·D" };

describe("표시된 곳 밖에 둔 끝내기의 안내", () => {
  it("모든 끝내기 묶음에서 밖에 두었다고만 말하고 표시된 곳 가운데서 고르라고 한다", () => {
    const modes = new Set<string>();
    for (const p of ENDGAMES) {
      const spots = spotsOf(p);
      const names = NAMES[spots.length] as string;
      const outside = puzzleState(p).board.flatMap((c, at) =>
        c === 0 && !spots.flat().includes(at) ? [at] : [],
      );
      expect(outside.length, p.id).toBeGreaterThan(0);
      for (const at of outside)
        expect(
          endgameWrong(p, at, puzzleState(p).board),
          `${p.id} ${at}`,
        ).toEqual({
          text: `${names} 밖에 뒀어요.`,
          hint: `${names} 가운데 한 곳에 둬요.`,
        });
      modes.add(p.mode);
    }
    expect([...modes].sort()).toEqual([
      "bigger",
      "compare",
      "double",
      "four",
      "four-reverse",
      "reverse",
      "sente",
    ]);
  });

  it("표시된 곳 안의 수에는 밖에 두었다고 하지 않는다", () => {
    for (const p of ENDGAMES)
      for (const at of spotsOf(p).flat())
        if (at !== solutionOf(p))
          expect(
            endgameWrong(p, at, puzzleState(p).board)?.text ?? "",
            `${p.id} ${at}`,
          ).not.toMatch(/밖/);
  });

  it("정답이 든 곳의 다른 점에 두면, 그런 점이 있는 문제마다 곳은 맞게 골랐다고 한다(공통 안내의 「작은 끝내기」·「후수」로 가지 않는다)", () => {
    const seen = new Map<string, number>();
    for (const p of ENDGAMES) {
      const { board } = puzzleState(p);
      const answer = solutionOf(p);
      const index = spotsOf(p).findIndex((s) => s.includes(answer));
      const near = (spotsOf(p)[index] ?? []).filter(
        (at) => at !== answer && board[at] === 0,
      );
      for (const at of near)
        expect(endgameWrong(p, at, board)?.text, `${p.id} ${at}`).toMatch(
          new RegExp(`^${"ABCD"[index]}[을를] 고른 것은 맞지만`),
        );
      seen.set(p.mode, (seen.get(p.mode) ?? 0) + near.length);
    }
    // 큰 끝내기 12·13번은 정답 곳에 다른 빈 점이 둘씩 있다
    expect(seen.get("bigger")).toBe(4);
  });

  it("큰 끝내기: 두 곳에 걸린 돌 수가 같은 판에서만, 작은 곳에 두면 빈 점까지 세라고 한다. 정답 곳이나 그 점은 부르지 않는다", () => {
    /** 작은 곳에 둔 수마다 나오는 안내 */
    const told = ENDGAMES.filter((p) => p.mode === "bigger").map((p) => {
      const small = spotsOf(p).filter((s) => !s.includes(solutionOf(p)));
      const hints = small
        .flat()
        .map((at) => endgameWrong(p, at, puzzleState(p).board));
      expect(hints.length, p.id).toBeGreaterThan(0);
      return [p.id, hints] as const;
    });
    expect(
      Object.fromEntries(told.filter(([, hints]) => hints.some(Boolean))),
    ).toEqual({
      "endgame-bigger-14": [
        {
          hint: "잡히거나 살아나는 돌은 두 곳 모두 한\u00a0점이에요. 누가 먼저 두느냐에 따라 주인이 바뀌는 빈\u00a0점까지 세어 견줘 봐요.",
        },
      ],
    });
  });

  it("둘째 수를 밖에 두면 아직 두지 않은 곳만 부른다", () => {
    const left = new Set<number>();
    for (const p of ENDGAMES) {
      const first = puzzleState(p);
      if (judgeMove(p, first, solutionOf(p), 0) !== "next") continue;
      const mine = played(first, 0, { type: "place", at: solutionOf(p) });
      const now = played(mine, 1, defenseFor(p, mine, 0));
      const spots = spotsOf(p);
      // 아무도 두지 않은 곳: 곳의 모든 점이 처음 판 그대로다
      const open = spots.flatMap((spot, i) =>
        spot.every((at) => now.board[at] === first.board[at]) ? ["ABC"[i]] : [],
      );
      const at = now.board.findIndex(
        (c, i) => c === 0 && !spots.flat().includes(i),
      );
      expect(endgameWrong(p, at, now.board), p.id).toEqual(
        open.length === 1
          ? {
              text: `${open[0]}가 아닌 곳에 뒀어요.`,
              hint: `${open[0]}에 둬요.`,
            }
          : {
              text: `${open.join("·")} 밖에 뒀어요.`,
              hint: `${open.join("·")} 가운데 한 곳에 둬요.`,
            },
      );
      left.add(open.length);
    }
    // 선수·역끝내기는 한 곳, 양선수는 두 곳이 남는다
    expect([...left].sort()).toEqual([1, 2]);
  });
});

/** 그 편이 둘 때 가장 좋은 수(쉬기는 null)와, 그다음으로 좋은 수보다 몇 점 나은지. 확정하지 못하면 오류 */
function bestFor(p: Endgame, board: Board, who: Stone) {
  const marked = spotsOf(p).flat();
  // 표시된 곳에 두어 단수가 되는 돌의 자리와 활로까지 본다
  const near = marked.flatMap((move) =>
    ([1, 2] as const).flatMap((mover) => {
      if (board[move] !== 0) return [];
      const { at, replies } = newAtari(board, move, mover);
      return [...at, ...replies];
    }),
  );
  const { rows } = settleMoves(
    board,
    [...new Set([...marked, ...near])],
    who,
    100_000,
  );
  if (rows.some((r) => !r.proven)) throw new Error(`${p.id}: 모르는 수`);
  const mine = rows.map((r) => ({
    at: r.at,
    score: who === 1 ? r.low : -r.low,
  }));
  const top = Math.max(...mine.map((r) => r.score));
  return {
    moves: mine.flatMap((r) => (r.score === top ? [r.at] : [])),
    ahead: top - Math.max(...mine.map((r) => r.score).filter((s) => s < top)),
  };
}

describe("표시된 곳 안에 둔 틀린 수의 공통 안내가 판에서 참이다", () => {
  const put = (board: Board, at: number, who: Stone) => {
    const placed = tryPlace(board, at, who);
    if (!placed.ok) throw new Error("둘 수 없는 수");
    return placed.board;
  };
  /** 선수·역끝내기·양선수의 틀린 첫 수마다: 흑이 둔 판과, 백이 노리는 정답 곳의 수, 아직 남은 곳 */
  const misses = (mode: Endgame["mode"]) =>
    ENDGAMES.filter((p) => p.mode === mode).flatMap((p) => {
      const first = puzzleState(p);
      const spots = spotsOf(p);
      const key = spots.find((s) => s.includes(solutionOf(p))) as number[];
      return spots.flat().flatMap((at) => {
        if (judgeMove(p, first, at, 0) !== "wrong") return [];
        const board = put(first.board, at, 1);
        const white = bestFor(p, board, 2).moves.find(
          (m) => m !== null && key.includes(m),
        );
        const rest = spots.filter((s) => s !== key && !s.includes(at)).flat();
        return [{ p, board, white, rest }];
      });
    });

  it("선수 끝내기: 틀린 수 뒤에는 백이 남은 곳(흑의 선수 자리)에 두는 것이 가장 좋다", () => {
    const rows = misses("sente");
    expect(rows.length).toBeGreaterThan(0);
    for (const { p, white } of rows) expect(white, p.id).toBeDefined();
  });

  it.each(["reverse", "double"] as const)(
    "%s: 틀린 수 뒤에는 백이 정답 곳에 선수로 두고, 흑이 받으면 남은 곳에도 백이 둔다",
    (mode) => {
      const rows = misses(mode);
      expect(rows.length).toBeGreaterThan(0);
      for (const { p, board, white, rest } of rows) {
        const sente = put(board, white as number, 2);
        const answer = bestFor(p, sente, 1);
        // 선수: 흑이 받는 자리 하나가 다른 모든 수보다 2점 이상 낫고, 그 자리는 남은 곳이 아니다
        expect(answer.moves, p.id).toHaveLength(1);
        expect(answer.ahead, p.id).toBeGreaterThanOrEqual(2);
        const [reply] = answer.moves;
        expect(rest, p.id).not.toContain(reply);
        const after = bestFor(p, put(sente, reply as number, 1), 2).moves;
        expect(
          after.every((m) => m !== null && rest.includes(m)),
          p.id,
        ).toBe(true);
      }
    },
  );

  it("둘째 수를 남은 곳에 두면 어디든 맞아, 첫 수를 두고 하는 안내가 둘째 수에 나오지 않는다", () => {
    let seen = 0;
    for (const p of ENDGAMES) {
      const first = puzzleState(p);
      if (judgeMove(p, first, solutionOf(p), 0) !== "next") continue;
      const mine = played(first, 0, { type: "place", at: solutionOf(p) });
      const now = played(mine, 1, defenseFor(p, mine, 0));
      for (const at of spotsOf(p).flat()) {
        if (now.board[at] !== 0) continue;
        expect(judgeMove(p, now, at, 1), p.id).toBe("solved");
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
