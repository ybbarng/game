// @vitest-environment node
import { type JanggiState, step } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { nextMove } from "./reveal";
import { defenseFor, judgeMove, parseMove, puzzleState } from "./study";

/*
 * 「정답 보기」를 누른 뒤 화면이 매 수 보이는 수(`nextMove`)만 따라 두어도 여러 수 문제를 끝까지 푸는지 본다.
 * 끝내기 연습(승패표)은 표를 만드는 시험이 따로 본다(endgame-lesson.test.ts).
 */

const multi = JANGGI_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p) => (p.kind === "mate" && p.mateIn > 1) || p.kind === "rooks",
);

/** 한도: 외통 문제는 정한 수, 차 둘로 외통은 문제 글대로 세 수 */
const limitOf = (p: JanggiPuzzle) => (p.kind === "mate" ? p.mateIn : 3);

describe("정답 보기 뒤 따라 두기", () => {
  it("여러 수 외통 문제와 차 둘로 외통 문제가 있다", () => {
    expect(multi.filter((p) => p.kind === "mate").length).toBeGreaterThan(0);
    expect(multi.filter((p) => p.kind === "rooks").length).toBeGreaterThan(0);
  });

  it.each(multi.map((p) => [p.id, p] as const))(
    "%s: 보이는 수만 따라 두면 한이 받아도 정한 수 안에 외통한다",
    (_id, p) => {
      let state: JanggiState = puzzleState(p);
      for (let at = 0; at < limitOf(p); at++) {
        const move = nextMove(p, state, at);
        expect(move, `${at + 1}수째 보일 수`).not.toBeNull();
        if (!move) return;
        // 첫 수는 화면의 정답 보기가 처음 판에서 보이는 수(문제의 정답 수)다
        if (at === 0) expect(move).toEqual(parseMove(p.solution));
        const verdict = judgeMove(p, state, move, at);
        expect(verdict, `${at + 1}수째 판정`).not.toBe("wrong");
        if (verdict === "solved") return;
        const mine = step(state, 0, { type: "move", ...move });
        if (!mine.ok) throw new Error(mine.error);
        const theirs = step(mine.state, 1, defenseFor(mine.state));
        if (!theirs.ok) throw new Error(theirs.error);
        state = theirs.state;
      }
      throw new Error(`${limitOf(p)}수 안에 외통하지 못했다`);
    },
  );
});
