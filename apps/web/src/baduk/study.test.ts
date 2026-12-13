// @vitest-environment node
import {
  captureMoves,
  groupOf,
  koRecapturePoint,
  pointName,
  snapbackGain,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle, LADDER_THEMES } from "./puzzles";
import {
  defenseFor,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  targetOf,
  targetsOf,
} from "./study";
import { explainSolved } from "./study-explain";

type Capture = Extract<BadukPuzzle, { kind: "capture" }>;

const all = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles);
// 긴 축·축머리는 축 읽기로 따로 본다(ladder.test.ts). 판 전체 읽기로는 너무 오래 걸린다
const captures = all.filter(
  (p): p is Capture => p.kind === "capture" && !LADDER_THEMES.includes(p.theme),
);
const snapbacks = captures.filter((p) => p.theme === "snapback");
const kos = captures.filter((p) => p.theme === "ko");
const rows = <T extends { id: string }>(ps: T[]) =>
  ps.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);

describe("바둑 문제 데이터", () => {
  it("문제 번호는 겹치지 않고, 묶음마다 다섯 개 이상이다", () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const set of BADUK_PUZZLE_SETS)
      expect(set.puzzles.length).toBeGreaterThanOrEqual(5);
  });

  it.each(rows(all))(
    "%s: 흑이 둘 차례이고, 판의 모든 돌에 활로가 있다",
    (_id, p) => {
      const state = puzzleState(p);
      expect(state.toPlay).toBe(1);
      state.board.forEach((cell, at) => {
        if (cell)
          expect(groupOf(state.board, at).liberties.length).toBeGreaterThan(0);
      });
      const mine =
        (p.kind === "life" && p.goal === "live") ||
        (p.kind === "kofight" && p.mode !== "threat");
      // 끝내기는 노리는 돌이 없다(endgame.test.ts가 두 곳을 본다)
      if (p.kind !== "endgame")
        expect(state.board[targetOf(p)]).toBe(mine ? 1 : 2);
      expect(state.board[solutionOf(p)]).toBe(0);
    },
  );
});

describe("잡기 문제(단수 방향·축·장문)", () => {
  it.each(rows(captures))(
    "%s: 정해진 수 안에 따내는 첫 수는 정답 하나뿐이고, 더 빨리는 못 따낸다",
    (_id, p) => {
      const { board } = puzzleState(p);
      // 양단수는 두 무리 가운데 하나를 따내면 된다
      const targets = targetsOf(p);
      for (const t of targets)
        expect(groupOf(board, t).liberties).toHaveLength(2);
      expect(captureMoves(board, 1, targets, p.within).map(name)).toEqual([
        p.solution,
      ]);
      expect(captureMoves(board, 1, targets, p.within - 1)).toEqual([]);
    },
  );

  it.each(rows(captures))(
    "%s: 모양이 맞다(축은 첫 수가 단수, 장문은 첫 수가 활로가 아니다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const libs = groupOf(board, targetOf(p)).liberties;
      if (p.theme === "net" || p.theme === "blocked-net")
        expect(libs).not.toContain(solutionOf(p));
      else expect(libs).toContain(solutionOf(p));
    },
  );

  it.each(rows(captures))(
    "%s: 정답대로 두고 백이 버티는 대로 받으면, 정해진 수 안에 따내고 해설이 나온다",
    (_id, p) => {
      let state = puzzleState(p);
      const targets = targetsOf(p);
      let move = solutionOf(p);
      for (let i = 0; i < p.within; i++) {
        const verdict = judgeMove(p, state, move, i);
        expect(verdict).not.toBe("wrong");
        const before = state.board;
        const mine = step(state, 0, { type: "place", at: move });
        if (!mine.ok) throw new Error(mine.error);
        state = mine.state;
        if (verdict === "solved") {
          const after = state.board;
          expect(targets.filter((t) => after[t] === 0)).toHaveLength(1);
          expect(
            explainSolved(p, before, move, i + 1).length,
          ).toBeGreaterThanOrEqual(2);
          return;
        }
        const theirs = step(state, 1, defenseFor(p, state, i));
        if (!theirs.ok) throw new Error(theirs.error);
        state = theirs.state;
        // 다음 수: 남은 수 안에 따내는 첫 수
        const next = captureMoves(state.board, 1, targets, p.within - i - 1);
        expect(next.length).toBeGreaterThan(0);
        move = next[0] as number;
      }
      throw new Error("정해진 수 안에 따내지 못했다");
    },
  );

  it.each(rows(captures))("%s: 첫 수로 다른 자리는 틀린 것이다", (_id, p) => {
    const state = puzzleState(p);
    const wrong = state.board.findIndex(
      (cell, at) => cell === 0 && at !== solutionOf(p),
    );
    expect(judgeMove(p, state, wrong, 0)).toBe("wrong");
  });
});

describe("환격 문제", () => {
  it("묶음에 문제가 있다", () => {
    expect(snapbacks.length).toBeGreaterThanOrEqual(6);
  });

  it.each(rows(snapbacks))(
    "%s: 첫 수는 한 점을 내주는 수이고, 백이 따내면 같은 자리에서 세 점 넘게 되따낸다",
    (_id, p) => {
      let state = puzzleState(p);
      const target = targetOf(p);
      const first = solutionOf(p);
      expect(
        snapbackGain(state.board, 1, target, first),
      ).toBeGreaterThanOrEqual(3);
      // 정답대로 두면 백은 내준 돌을 따낸다
      const mine = step(state, 0, { type: "place", at: first });
      if (!mine.ok) throw new Error(mine.error);
      state = mine.state;
      const reply = defenseFor(p, state, 0);
      const theirs = step(state, 1, reply);
      if (!theirs.ok) throw new Error(theirs.error);
      expect(theirs.state.board[first]).toBe(0);
      state = theirs.state;
      // 같은 자리에 다시 두어 되따낸다
      expect(judgeMove(p, state, first, 1)).toBe("solved");
      const back = step(state, 0, { type: "place", at: first });
      if (!back.ok) throw new Error(back.error);
      expect(back.state.board[target]).toBe(0);
      expect(back.state.prisoners[1] - state.prisoners[1]).toBeGreaterThan(1);
    },
  );
});

describe("패 문제", () => {
  it("묶음에 문제가 있다", () => {
    expect(kos.length).toBeGreaterThanOrEqual(6);
  });

  it.each(rows(kos))(
    "%s: 첫 수는 패를 따내는 수이고, 백은 같은 판 모양 금지로 바로 되따낼 수 없다",
    (_id, p) => {
      const state = puzzleState(p);
      const target = targetOf(p);
      const first = solutionOf(p);
      const ko = koRecapturePoint(state.board, first, 1);
      expect(ko).not.toBeNull();
      const mine = step(state, 0, { type: "place", at: first });
      if (!mine.ok) throw new Error(mine.error);
      expect(groupOf(mine.state.board, target).liberties).toHaveLength(1);
      // 돌 놓기만 보면 되따낼 수 있고, 되따내면 노리는 돌은 활로가 둘로 돌아온다
      const retake = tryPlace(mine.state.board, ko as number, 2);
      expect(retake.ok).toBe(true);
      if (retake.ok)
        expect(groupOf(retake.board, target).liberties).toHaveLength(2);
      // 하지만 규칙(같은 판 모양 금지)이 막는다
      expect(step(mine.state, 1, { type: "place", at: ko as number }).ok).toBe(
        false,
      );
      // 백 응수도 되따내기를 고르지 않는다
      expect(defenseFor(p, mine.state, 0)).not.toEqual({
        type: "place",
        at: ko,
      });
    },
  );
});
