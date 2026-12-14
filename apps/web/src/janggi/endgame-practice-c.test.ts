// 끝내기 「남은 기물로 외통할 수 있나」 연습 확인(endgame-practice-suite.ts): 상과 졸, 졸 둘
import { fastestMoves } from "@game/janggi-ai/endgame-table";
import { type JanggiState, step } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { ENDGAME_PRACTICES, practiceTests } from "./endgame-practice-suite";
import {
  endgameBest,
  endgameDefense,
  endgameVerdict,
  parseMove,
  puzzleState,
} from "./study";

practiceTests(["E+P/0 score", "P+P/0 score"]);

describe("끝내기 연습: 힌트·수 보기는 같은 판 세 번이 되는 수를 고르지 않는다", () => {
  // 상과 졸, 한 궁 26(endgame-17). 상을 75로 옮긴 뒤 졸을 42↔43으로 오가면, 표는 지나온 수를 몰라
  // 가장 빠른 수 첫째로 졸 42-43을 내지만 그 수는 한이 받으면 같은 판 세 번째다
  const p = ENDGAME_PRACTICES.find((x) => x.id === "endgame-17");
  if (!p) throw new Error("endgame-17이 없다");

  it("표의 가장 빠른 수 첫째(42-43)는 판이 점수로 끝나는 수이고, 힌트·수 보기는 판정이 맞다고 하는 다른 수를 고른다", () => {
    let state: JanggiState = puzzleState(p);
    for (const text of ["52-75", "42-43", "43-42", "42-43", "43-42"]) {
      const move = parseMove(text);
      expect(endgameVerdict(state, move, p.rule), text).toBe("next");
      const mine = step(state, 0, { type: "move", ...move });
      if (!mine.ok) throw new Error(mine.error);
      const reply = step(mine.state, 1, endgameDefense(mine.state, p.rule));
      if (!reply.ok) throw new Error(reply.error);
      state = reply.state;
    }
    const first = fastestMoves(state.board, p.rule)[0];
    expect(first).toEqual(parseMove("42-43"));
    expect(endgameVerdict(state, parseMove("42-43"), p.rule)).toBe("ended");
    const best = endgameBest(state, p.rule);
    expect(best).not.toBeNull();
    expect(best).not.toEqual(parseMove("42-43"));
    expect(
      endgameVerdict(state, best as NonNullable<typeof best>, p.rule),
    ).toBe("next");
  });
});
