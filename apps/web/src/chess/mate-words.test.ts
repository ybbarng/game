/**
 * 메이트 문제의 안내와 틀린 수 글이 판에서 참인지: 모든 메이트 문제에서 맞는 수로 나아가며 흑의 모든 답 뒤까지 본다.
 * 「○ 수 안에 메이트할 수 없어요」가 첫 수에서 참인지(첫 수의 정답이 하나뿐인지)는 study.test.ts(두 수)와
 * mate3-suite.ts(세 수)가 읽는다. 가운데 수는 판정(`judgeMove`)이 그것을 읽어 맞고 틀림을 정한다
 */
import {
  applyMove,
  type ChessState,
  inCheck,
  legalMoves,
  moveToSan,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { matePrompt, mateWrong, STALEMATE } from "./mate-words";
import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { judgeMove, puzzleState, solutionMove } from "./study";

type Mate = Extract<ChessPuzzle, { kind: "mate" }>;
const mates = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Mate => p.kind === "mate",
);

const LAST = {
  status: "메이트가 아니에요.",
  hint: "체크하면서, 흑이 킹을 피할 수도, 사이를 막을 수도, 체크한 기물을 잡을 수도 없는 수를 찾아요.",
};
const NEXT =
  "수를 두기 전에 흑이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 다음 수에 메이트할 수 있어야 해요. 체크하는 수와 체크하지 않는 수를 모두 봐요.";

/** 몇 수 문제의 몇째 수인지마다 안내, 스테일메이트가 아닌 틀린 수의 글 */
const TEXT: Record<
  string,
  { prompt: string; wrong: { status: string; hint: string } }
> = {
  "1-1": { prompt: "한 수로 체크메이트하세요.", wrong: LAST },
  "2-1": {
    prompt: "두 수 만에 메이트: 첫 수를 두세요.",
    wrong: {
      status: "그 수로는 두 수 안에 메이트할 수 없어요.",
      hint: NEXT,
    },
  },
  "2-2": { prompt: "이제 체크메이트하세요.", wrong: LAST },
  "3-1": {
    prompt: "세 수 만에 메이트: 첫 수를 두세요.",
    wrong: {
      status: "그 수로는 세 수 안에 메이트할 수 없어요.",
      hint: "수를 두기 전에 흑이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 그다음 두 수 안에 메이트할 수 있어야 해요. 체크하는 수와 체크하지 않는 수를 모두 봐요.",
    },
  },
  "3-2": {
    prompt: "메이트까지 두 수: 다음 수를 두세요.",
    wrong: {
      status: "그 수로는 남은 두 수 안에 메이트할 수 없어요.",
      hint: NEXT,
    },
  },
  "3-3": { prompt: "이제 체크메이트하세요.", wrong: LAST },
};

/** 몇째 수마다 본 것의 수: 판, 틀린 수, 그 가운데 스테일메이트, 맞는 수 가운데 체크인 것과 아닌 것 */
type Count = Record<"boards" | "wrong" | "stale" | "check" | "quiet", number>;

function look(mateIn: number): Record<string, Count> {
  const counts: Record<string, Count> = {};
  const bad: string[] = [];
  const walk = (p: Mate, state: ChessState, at: number) => {
    const key = `${mateIn}-${at + 1}`;
    const text = TEXT[key];
    if (!text) throw new Error(`${key}의 글이 없다`);
    counts[key] ??= { boards: 0, wrong: 0, stale: 0, check: 0, quiet: 0 };
    const c = counts[key];
    c.boards++;
    expect(matePrompt(mateIn, at), p.id).toBe(text.prompt);
    const answer = solutionMove(p);
    let right = 0;
    for (const move of legalMoves(state.position)) {
      const after = applyMove(state.position, move);
      const replies = legalMoves(after);
      const check = inCheck(after.board, "b");
      // 메이트가 아닌 첫 수는 `judgeMove`처럼 정답 하나만 맞다. 수마다 정답 글을 다시 읽지 않게 여기서 견준다
      const verdict =
        at === 0 && !(check && replies.length === 0)
          ? move.from === answer.from && move.to === answer.to
            ? "next"
            : "wrong"
          : judgeMove(p, state, move, at);
      if (verdict === "wrong") {
        c.wrong++;
        const stale = replies.length === 0 && !check;
        if (stale) c.stale++;
        const want = stale ? STALEMATE : text.wrong;
        const got = mateWrong(mateIn, at, after);
        // 체크이고 흑이 둘 수가 없으면 메이트다. 틀린 수라면 그럴 수 없다
        if (
          (check && replies.length === 0) ||
          got.status !== want.status ||
          got.hint !== want.hint
        )
          bad.push(`${p.id} ${key} ${moveToSan(state.position, move)}`);
        continue;
      }
      right++;
      c[check ? "check" : "quiet"]++;
      // 스테일메이트 도움말: 체크가 아닌 맞는 수 뒤에는 흑이 둘 수 있는 수가 남는다
      if (!check && replies.length === 0)
        bad.push(`${p.id} ${key} ${moveToSan(state.position, move)}`);
      if (verdict === "next")
        for (const reply of replies)
          walk(p, { ...state, position: applyMove(after, reply) }, at + 1);
      // 마지막 수의 도움말: 체크이고, 피하기·막기·잡기 어느 것도 없다
      else if (!check || replies.length > 0)
        bad.push(`${p.id} ${key} ${moveToSan(state.position, move)}`);
    }
    // 「어느 답에도 …」: 맞는 수 뒤에는 흑의 어느 답에도 맞는 수가 있다
    if (right === 0) bad.push(`${p.id} ${key} 맞는 수가 없다`);
  };
  for (const p of mates) if (p.mateIn === mateIn) walk(p, puzzleState(p), 0);
  expect(bad).toEqual([]);
  return counts;
}

describe("메이트 문제의 글", () => {
  it("한 수·두 수·세 수 문제가 전부다", () => {
    expect(new Set(mates.map((p) => p.mateIn))).toEqual(new Set([1, 2, 3]));
  });

  it("한 수 메이트: 틀린 수는 모두 메이트가 아니다", () => {
    expect(look(1)).toEqual({
      "1-1": { boards: 17, wrong: 524, stale: 0, check: 17, quiet: 0 },
    });
  });

  it("두 수 메이트: 첫 수는 체크하는 수도 아닌 수도 있고, 스테일메이트가 되는 수는 비겼다고 한다", () => {
    expect(look(2)).toEqual({
      "2-1": { boards: 36, wrong: 1269, stale: 1, check: 28, quiet: 8 },
      "2-2": { boards: 63, wrong: 2088, stale: 4, check: 74, quiet: 0 },
    });
  });

  it("세 수 메이트: 첫 수와 가운데 수는 체크하는 수도 아닌 수도 있고, 스테일메이트가 되는 수는 비겼다고 한다", () => {
    expect(look(3)).toEqual({
      "3-1": { boards: 14, wrong: 426, stale: 1, check: 4, quiet: 10 },
      "3-2": { boards: 43, wrong: 1294, stale: 5, check: 35, quiet: 73 },
      "3-3": { boards: 277, wrong: 7979, stale: 22, check: 420, quiet: 0 },
    });
  });
});
