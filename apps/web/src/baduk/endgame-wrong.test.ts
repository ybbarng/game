// 끝내기 문제에서 표시된 곳 밖에 두었을 때의 안내. 둘째 수에서는 그 수가 정답보다 나쁜지 확정하지 않았으므로
// 점수나 선수·후수를 말하면 거짓이 될 수 있다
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

/**
 * 큰 곳 B에 빈 점이 셋(E1·E2·E3)인 「큰 끝내기부터」 판. 판 전체를 끝까지 읽으면 E1은 5점 차, E2·E3은 3점 차로 이긴다.
 * 지금 묶음에는 정답 곳에 빈 점이 여럿인 판이 없어 여기에 둔다
 */
const WIDE_BIGGER: (typeof ENDGAMES)[number] = {
  id: "wide-bigger",
  kind: "endgame",
  mode: "bigger",
  target: "E1",
  // biome-ignore format: 가로줄마다 한 줄
  black: [
    "A9", "B9", "C9", "D9", "C8", "D8", "E8", "A7", "B7", "C7",
    "A6", "B6", "C6", "D6", "A5", "B5", "C5", "D5", "E5",
    "A4", "B4", "C4", "D4", "E4", "B3", "C3", "F3",
    "A2", "B2", "C2", "F2", "B1", "C1", "D1",
  ],
  // biome-ignore format: 가로줄마다 한 줄
  white: [
    "E9", "F9", "G9", "H9", "J9", "F8", "G8", "H8", "J8",
    "D7", "F7", "G7", "H7", "J7", "E6", "F6", "F5",
    "F4", "G4", "H4", "J4", "D3", "G3", "H3",
    "D2", "G2", "H2", "J2", "F1", "G1", "H1",
  ],
  spots: [["E7"], ["E1", "E2", "E3"]],
  solution: "E1",
};

/** 물음이 곳을 부르는 글:「끝내기가 두 곳(A·B) 남았어요」 */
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

  it("정답이 든 곳의 다른 점에 두면 모든 묶음에서 곳은 맞게 골랐다고 한다(공통 안내의 「작은 끝내기」·「후수」로 가지 않는다)", () => {
    for (const p of [...ENDGAMES, WIDE_BIGGER]) {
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
      if (p === WIDE_BIGGER) expect(near).toHaveLength(2);
    }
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
