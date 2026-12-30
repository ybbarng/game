// @vitest-environment node
// 전술 더하기(docs/26 6절 「전술 더하기」): 지키는 기물 없애기·과부하의 기물을 얻는 문제와, 다섯 묶음 판이 규칙에 맞는지.
// 증명 방법은 tactics-suite.ts. 메이트 문제의 정답 유일성은 study.test.ts, 모양은 puzzle-themes.test.ts가 본다
import { parseFen, setupProblems } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { MORE_TACTIC_SET_IDS } from "./study-order";
import { tacticSuite } from "./tactics-suite";

tacticSuite(["undermining", "overload"], true, true);

/** 처음 판에서 나올 수 있는 기물 수(승급 없이) */
const START = { Q: 1, R: 2, B: 2, N: 2, P: 8 } as const;

describe("전술 더하기 판", () => {
  const sets = MORE_TACTIC_SET_IDS.map((id) =>
    CHESS_PUZZLE_SETS.find((s) => s.id === id),
  );

  it("사이에 끼우기만 여섯 문제고 나머지 묶음은 8문제다", () => {
    // 이득을 보고도 지는 interference-4·8을 뺐고 바꿀 판이 없다(docs/26 6절 「기물을 얻고도 지는 판 바꾸기」)
    expect(sets.map((s) => [s?.id, s?.puzzles.length])).toEqual([
      ["double-check", 8],
      ["undermining", 8],
      ["overload", 8],
      ["interference", 6],
      ["intermezzo", 8],
    ]);
  });

  it.each(
    sets.flatMap((s) => s?.puzzles ?? []).map((p) => [p.id, p.fen] as const),
  )(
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
});
