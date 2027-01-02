import {
  pointAt,
  pointName,
  stopsOf,
  winningFirstMoves,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { OMOK_PUZZLE_SETS, type OmokPuzzle } from "./puzzles";
import { explainSolved, puzzleState, variantOf } from "./study";

// 막기 문제 확인은 판의 모든 빈칸마다 백의 몰아붙이기를 다시 읽는다(stopsOf, 처음 판에서 이긴 길을 먼저 해 봐 빠르다).

type Defend = Extract<OmokPuzzle, { kind: "defend" }>;

const defends = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Defend => p.kind === "defend",
);
const rows = <T extends { id: string }>(ps: T[]) =>
  ps.map((p) => [p.id, p] as const);
const names = (ps: number[]) => ps.map(pointName);

describe("막기 문제(백의 몰아붙이기 끊기)", () => {
  it.each(rows(defends))(
    "%s: 백은 사로 몰아 이길 수 있고 흑은 못 이긴다. 그 길을 끊는 자리는 정답뿐이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(winningFirstMoves(board, 1, variantOf(p), 4)).toEqual([]);
      // 판의 모든 빈칸(흑 금지 자리 제외) 가운데 백의 길을 끊는 자리. null이면 백에게 길이 없다.
      const stops = stopsOf(board, 2, variantOf(p), p.within);
      expect(stops && names(stops)).toEqual([...p.answers].sort(byIndex));
      expect(explainSolved(p).length).toBeGreaterThan(0);
    },
  );

  it("도움말: 백이 세 번 안에 이기는 길은 판마다 둘 이상의 자리에서 시작하고, 정답은 그 길을 모두 끊는다", () => {
    const set = OMOK_PUZZLE_SETS.find((s) => s.id === "defend");
    expect(set?.hint).toBe(
      "백이 넷으로 몰아붙여 세 번 안에 이기는 길을 따라가 봐요. 길이 여럿이면, 그 길을 모두 끊는 자리를 찾아요.",
    );
    expect(set?.summary).toBe(
      "백이 넷으로 몰아붙여 세 번 안에 이기는 길이 숨어 있어요. 그 길에서 백이 꼭 지나야 하는 자리를 먼저 막아요.",
    );
    // 더 긴 길을 끊는 문제를 더하면 「세 번 안에」를 문제마다 맞게 고친다
    expect(new Set(defends.map((p) => p.within))).toEqual(new Set([3]));
    for (const p of defends) {
      const { board } = puzzleState(p);
      const firsts = (b: typeof board) =>
        names(winningFirstMoves(b, 2, variantOf(p), p.within));
      expect(firsts(board).length, p.id).toBeGreaterThan(1);
      for (const answer of p.answers) {
        const after = [...board];
        after[pointAt(answer)] = 1;
        expect(firsts(after), `${p.id} ${answer}`).toEqual([]);
      }
    }
  });
});

/** 자리 번호 순서(`stopsOf`가 돌려주는 순서) */
function byIndex(a: string, b: string): number {
  return pointAt(a) - pointAt(b);
}
