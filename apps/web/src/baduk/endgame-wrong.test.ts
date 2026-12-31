// 끝내기 문제에서 표시된 곳 밖에 두었을 때의 안내. 표시된 곳 밖의 수는 정답과 점수가 같은 것도 있어
// (선수 끝내기 2번 F2, 6번 D2), 점수나 선수·후수를 말하면 거짓이 될 수 있다
import { type Action, type BadukState, step } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { endgameWrong } from "./endgame-wrong";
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
