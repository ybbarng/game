// @vitest-environment node
import { type OmokState, step } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { OMOK_PUZZLE_SETS } from "./puzzles";
import { nextMove } from "./reveal";
import { judgeMove, puzzleState, replyFor } from "./study";

/*
 * 「정답 보기」를 누른 뒤 화면이 매 수 보이는 자리(`nextMove`)만 따라 두어도 여러 수 공격 문제를 끝까지 푸는지 본다.
 */

const multi = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p) => p.kind === "attack" && p.moves > 1,
);

describe("정답 보기 뒤 따라 두기", () => {
  it("여러 수 공격 문제가 있다", () => {
    expect(multi.length).toBeGreaterThan(0);
  });

  it.each(multi.map((p) => [p.id, p] as const))(
    "%s: 보이는 자리만 따라 두면 상대가 막아도 정한 수 안에 다섯을 만든다",
    (_id, p) => {
      if (p.kind !== "attack") throw new Error("공격 문제가 아니다");
      let state: OmokState = puzzleState(p);
      for (let at = 0; at < p.moves; at++) {
        const move = nextMove(p, state.board, at);
        expect(move, `${at + 1}수째 보일 자리`).not.toBeNull();
        if (move === null) return;
        const verdict = judgeMove(p, state.board, move, at);
        expect(verdict, `${at + 1}수째 판정`).not.toBe("wrong");
        if (verdict === "solved") return;
        const mine = step(state, 0, { type: "place", at: move });
        if (!mine.ok) throw new Error(mine.error);
        const block = replyFor(p, mine.state.board);
        if (block === null) throw new Error("상대가 받지 않았다");
        const theirs = step(mine.state, 1, { type: "place", at: block });
        if (!theirs.ok) throw new Error(theirs.error);
        state = theirs.state;
      }
      throw new Error(`${p.moves}수 안에 다섯을 만들지 못했다`);
    },
  );
});
