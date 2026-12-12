// @vitest-environment node
// 전술 더하기 둘째 묶음(docs/26 6절 「전술 더하기 둘째 묶음」): 갇힌 기물의 기물을 얻는 문제와, 둘째 묶음 판이
// 규칙에 맞는지. 증명 방법은 tactics-suite.ts, 개념 짝과 지름길은 tactics-ideas.test.ts, 판을 고른 도구는 tactics-select-suite.ts
import { parseFen, setupProblems } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import { answerKeys, mirrorKey, plainKey } from "./tactics-select-suite";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["trapped"], true, true);

/** 처음 판에서 나올 수 있는 기물 수(승급 없이) */
const START = { Q: 1, R: 2, B: 2, N: 2, P: 8 } as const;

describe("전술 더하기 둘째 묶음 판", () => {
  const sets = STATIC_TACTIC_SET_IDS.map((id) =>
    CHESS_PUZZLE_SETS.find((s) => s.id === id),
  );
  const puzzles = sets.flatMap((s) => s?.puzzles ?? []);

  it.each(puzzles.map((p) => [p.id, p.fen] as const))(
    "%s: 규칙에 맞는 판이고, 기물 수는 승급 없이 처음 판에서 나올 수 있는 만큼이며 비숍 둘은 서로 다른 색 칸이다",
    (_id, fen) => {
      const pos = parseFen(fen);
      expect(setupProblems(pos)).toEqual([]);
      for (const side of ["w", "b"] as const) {
        for (const [kind, max] of Object.entries(START))
          expect(
            pos.board.filter((c) => c === `${side}${kind}`).length,
          ).toBeLessThanOrEqual(max);
        const bishops = pos.board.flatMap((c, i) =>
          c === `${side}B` ? [((i & 7) + (i >> 3)) % 2] : [],
        );
        if (bishops.length === 2) expect(bishops[0]).not.toBe(bishops[1]);
      }
    },
  );

  it("같은 판이나 좌우를 뒤집은 판, 한 묶음 안의 같은 정답 수(좌우 뒤집기 포함)를 두 문제로 세지 않는다", () => {
    const seen = new Set<string>();
    for (const p of puzzles) {
      expect(
        seen.has(plainKey(p.fen)) || seen.has(mirrorKey(p.fen)),
        p.id,
      ).toBe(false);
      seen.add(plainKey(p.fen));
    }
    for (const s of sets) {
      const answers = new Set<string>();
      for (const p of s?.puzzles ?? []) {
        const keys = answerKeys(p.solution);
        expect(
          keys.some((k) => answers.has(k)),
          p.id,
        ).toBe(false);
        for (const k of keys) answers.add(k);
      }
    }
  });
});
