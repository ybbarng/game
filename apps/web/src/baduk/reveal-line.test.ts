// @vitest-environment node
import { type BadukState, step } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { BADUK_PUZZLE_SETS } from "./puzzles";
import { nextMove } from "./reveal";
import { defenseFor, judgeMove, puzzleState, solutionOf } from "./study";

/*
 * 「정답 보기」를 누른 뒤 화면이 매 수 보이는 수(`nextMove`)만 따라 두어도 여러 수 문제를 끝까지 푸는지 본다.
 * 여러 수 문제: 첫 정답 수가 「다음」인 문제(잡기·수상전 끝까지 두기·끝내기 선수·팻감 쓰기)
 */

const multi = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p) => judgeMove(p, puzzleState(p), solutionOf(p), 0) === "next",
);

/** 넉넉한 한도: 어느 문제도 이만큼 두기 전에 끝난다 */
const LIMIT = 30;

describe("정답 보기 뒤 따라 두기", () => {
  it("여러 수 문제가 잡기·수상전·끝내기·패에 모두 있다", () => {
    const kinds = new Set(multi.map((p) => p.kind));
    expect([...kinds].sort()).toEqual([
      "capture",
      "endgame",
      "kofight",
      "race",
    ]);
  });

  it.each(multi.map((p) => [p.id, p] as const))(
    "%s: 보이는 수만 따라 두면 백이 받아도 끝까지 푼다",
    (_id, p) => {
      let state: BadukState = puzzleState(p);
      for (let at = 0; at < LIMIT; at++) {
        const move = nextMove(p, state, at);
        expect(move, `${at + 1}수째 보일 수`).not.toBeNull();
        if (move === null) return;
        const verdict = judgeMove(p, state, move, at);
        expect(verdict, `${at + 1}수째 판정`).not.toBe("wrong");
        if (verdict === "solved") return;
        const mine = step(state, 0, { type: "place", at: move });
        if (!mine.ok) throw new Error(mine.error);
        const theirs = step(mine.state, 1, defenseFor(p, mine.state, at));
        if (!theirs.ok) throw new Error(theirs.error);
        state = theirs.state;
      }
      throw new Error(`${LIMIT}수 안에 풀지 못했다`);
    },
  );
});
