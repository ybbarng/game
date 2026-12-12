// @vitest-environment node
// 전술 더하기 둘째 묶음(docs/26 6절 「전술 더하기 둘째 묶음」): 갇힌 기물의 기물을 얻는 문제와, 둘째 묶음 판이
// 규칙에 맞는지. 증명 방법은 tactics-suite.ts, 개념 짝과 지름길은 tactics-ideas.test.ts, 판을 고른 도구는 tactics-select-suite.ts
import { parseFen, setupProblems } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import type { StaticTactic } from "./tactics-ideas-suite";
import { answerKeys, boardKeys, branchOf } from "./tactics-select-suite";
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

  it("대칭으로 같은 판(폰이 없으면 돌리기·뒤집기 여덟, 있으면 좌우)과 한 묶음 안의 대칭으로 같은 정답 수를 두 문제로 세지 않는다", () => {
    const seen = new Set<string>();
    for (const p of puzzles) {
      const keys = boardKeys(p.fen);
      expect(
        keys.some((k) => seen.has(k)),
        p.id,
      ).toBe(false);
      for (const k of keys) seen.add(k);
    }
    for (const s of sets) {
      const answers = new Set<string>();
      for (const p of s?.puzzles ?? []) {
        const keys = answerKeys(p.fen, p.solution);
        expect(
          keys.some((k) => answers.has(k)),
          p.id,
        ).toBe(false);
        for (const k of keys) answers.add(k);
      }
    }
  });

  it("묶음마다 한 갈래(옮기는 기물 → 가둔 기물·길을 쓰는 기물)가 절반을 넘지 않는다", () => {
    for (const s of sets) {
      const count = new Map<string, number>();
      for (const p of s?.puzzles ?? []) {
        if (p.kind !== "tactic") continue;
        const b = branchOf(
          p.tactic as StaticTactic,
          puzzleState(p).position,
          solutionMove(p),
        );
        count.set(b, (count.get(b) ?? 0) + 1);
      }
      const n = s?.puzzles.length ?? 0;
      expect(
        Math.max(...count.values()),
        `${s?.id} ${[...count].join(" ")}`,
      ).toBeLessThanOrEqual(n / 2);
    }
  });

  it("대칭 열쇠: 폰이 없는 판은 180° 돌린 판과 같은 판이고, 폰이 있는 판은 위아래로 뒤집은 판과 다르다", () => {
    // 킹이 h1 나이트를 가두는 판과 a8 나이트를 가두는 판(돌린 같은 수)
    const a = "8/8/8/8/8/8/6K1/7n w - - 0 30";
    const b = "n7/1K6/8/8/8/8/8/8 w - - 0 30";
    expect(boardKeys(a).some((k) => boardKeys(b).includes(k))).toBe(true);
    expect(answerKeys(a, "Kg2")).toContain(answerKeys(b, "Kb7")[0]);
    const pawn = "8/8/8/8/8/8/P5K1/7n w - - 0 30";
    const upsideDown = "7n/P5K1/8/8/8/8/8/8 w - - 0 30";
    const sideways = "8/8/8/8/8/8/1K5P/n7 w - - 0 30";
    expect(boardKeys(pawn).some((k) => boardKeys(upsideDown).includes(k))).toBe(
      false,
    );
    expect(boardKeys(pawn).some((k) => boardKeys(sideways).includes(k))).toBe(
      true,
    );
  });
});
