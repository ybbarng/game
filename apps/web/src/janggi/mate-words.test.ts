/**
 * 외통 문제의 안내와 틀린 수 글이 판에서 참인지: 모든 외통 문제에서 맞는 수로 나아가며 한의 모든 답(쉬기 포함) 뒤까지 본다.
 * 「○ 수 안에 외통할 수 없어요」가 첫 수에서 참인지(첫 수의 정답이 하나뿐인지)는 study.test.ts와, 점수로 뒤진 묶음은
 * bikjang-puzzles.test.ts가 읽는다. 가운데 수는 판정(`judgeMove`)이 그것을 읽어 맞고 틀림을 정한다
 */
import {
  applyMove,
  inCheck,
  type JanggiState,
  kingsFacing,
  legalMoves,
  materialScore,
  pointName,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { matePrompt, mateWrong } from "./mate-words";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { judgeMove, puzzleState } from "./study";

type Mate = Extract<JanggiPuzzle, { kind: "mate" }>;
const mates = JANGGI_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Mate => p.kind === "mate",
);

const LAST = {
  wrong: "외통이 아니에요.",
  wrongHint:
    "장군을 부르면서, 한이 궁을 피할 수도, 장군이 오는 길을 끊을 수도, 장군 부른 기물을 잡을 수도 없는 수를 찾아요.",
};
const NEXT =
  "수를 두기 전에 한이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 다음 수에 외통할 수 있어야 해요. 장군을 부르는 수와 부르지 않는 수를 모두 봐요.";

/** 몇 수 문제의 몇째 수인지마다 안내, 빅장이 아닌 틀린 수의 글 */
const TEXT: Record<
  string,
  { prompt: string; wrong: { wrong: string; wrongHint: string } }
> = {
  "1-1": { prompt: "한 수로 외통을 만드세요.", wrong: LAST },
  "2-1": {
    prompt: "두 수 만에 외통: 첫 수를 두세요.",
    wrong: {
      wrong: "그 수로는 두 수 안에 외통할 수 없어요.",
      wrongHint: NEXT,
    },
  },
  "2-2": { prompt: "이제 외통을 만드세요.", wrong: LAST },
  "3-1": {
    prompt: "세 수 만에 외통: 첫 수를 두세요.",
    wrong: {
      wrong: "그 수로는 세 수 안에 외통할 수 없어요.",
      wrongHint:
        "수를 두기 전에 한이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 그다음 두 수 안에 외통할 수 있어야 해요. 장군을 부르는 수와 부르지 않는 수를 모두 봐요.",
    },
  },
  "3-2": {
    prompt: "외통까지 두 수 남았어요.",
    wrong: {
      wrong: "그 수로는 남은 두 수 안에 외통할 수 없어요.",
      wrongHint: NEXT,
    },
  },
  "3-3": { prompt: "이제 외통을 만드세요.", wrong: LAST },
};
/** 점수로 뒤진 두 수 외통의 첫 수 */
const BEHIND =
  "수를 두기 전에 한이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 다음 수에 외통할 수 있고, 한이 빅장을 부를 수 없어야 해요.";

/** 본 것의 수: 판, 틀린 수, 그 가운데 빅장이 되어 이기는 것과 지는 것, 맞는 수 가운데 장군인 것과 아닌 것 */
type Count = Record<
  "boards" | "wrong" | "ahead" | "behind" | "check" | "quiet",
  number
>;

function look(mateIn: number, behind: boolean): Record<string, Count> {
  const counts: Record<string, Count> = {};
  const bad: string[] = [];
  const walk = (p: Mate, state: JanggiState, at: number) => {
    const key = `${mateIn}-${at + 1}`;
    const text = TEXT[key];
    if (!text) throw new Error(`${key}의 글이 없다`);
    counts[key] ??= {
      boards: 0,
      wrong: 0,
      ahead: 0,
      behind: 0,
      check: 0,
      quiet: 0,
    };
    const c = counts[key];
    c.boards++;
    expect(matePrompt(mateIn, at), p.id).toBe(text.prompt);
    let right = 0;
    for (const move of legalMoves(state.board, "c")) {
      const after = applyMove(state.board, move);
      const name = `${p.id} ${key} ${pointName(move.from)}-${pointName(move.to)}`;
      const verdict = judgeMove(p, state, move, at);
      const check = inCheck(after, "h");
      const replies = legalMoves(after, "h");
      if (verdict === "wrong") {
        c.wrong++;
        const got = mateWrong(mateIn, at, after, behind);
        // 장군이고 한이 둘 수가 없으면 외통이다. 틀린 수라면 그럴 수 없다
        if (check && replies.length === 0) bad.push(name);
        if (kingsFacing(after)) {
          const won = materialScore(after, "c") > materialScore(after, "h");
          c[won ? "ahead" : "behind"]++;
          const ok = won
            ? got.wrong === text.wrong.wrong &&
              got.wrongHint.startsWith("빅장이 되어 점수로는 이겨요.") &&
              got.wrongHint.includes("외통으로 이기는 수를 찾아요.")
            : got.wrong === "빅장이 되어 점수로 졌어요." &&
              got.wrongHint.endsWith("한이 앞서요.");
          if (!ok) bad.push(name);
          continue;
        }
        const hint = behind && at + 1 < mateIn ? BEHIND : text.wrong.wrongHint;
        if (got.wrong !== text.wrong.wrong || got.wrongHint !== hint)
          bad.push(name);
        continue;
      }
      right++;
      c[check ? "check" : "quiet"]++;
      if (verdict === "solved") {
        // 마지막 수의 도움말: 장군이고, 피하기·끊기·잡기 어느 것도 없다
        if (!check || replies.length > 0) bad.push(name);
        continue;
      }
      const next = replies.map((r) => applyMove(after, r));
      // 장군이 아니면 한은 쉴 수도 있다
      if (!check) next.push(after);
      // 한이 빅장을 불러 판을 끝낼 수 있으면 「한이 무엇을 두어도」가 거짓이다
      for (const board of next)
        if (kingsFacing(board)) bad.push(`${name} 뒤 한의 빅장`);
        else walk(p, { ...state, board }, at + 1);
    }
    // 「한이 무엇을 두어도 …」: 맞는 수 뒤에는 한의 어느 답에도 맞는 수가 있다
    if (right === 0) bad.push(`${p.id} ${key} 맞는 수가 없다`);
  };
  for (const p of mates)
    if (p.mateIn === mateIn && (p.behind === true) === behind)
      walk(p, puzzleState(p), 0);
  expect(bad).toEqual([]);
  return counts;
}

const count = (
  boards: number,
  wrong: number,
  ahead: number,
  behind: number,
  check: number,
  quiet: number,
): Count => ({ boards, wrong, ahead, behind, check, quiet });

describe("외통 문제의 글", () => {
  it("한 수·두 수·세 수 문제가 전부고, 점수로 뒤진 묶음은 두 수뿐이다", () => {
    expect(new Set(mates.map((p) => p.mateIn))).toEqual(new Set([1, 2, 3]));
    expect(new Set(mates.filter((p) => p.behind).map((p) => p.mateIn))).toEqual(
      new Set([2]),
    );
  });

  it("한 수 외통: 틀린 수는 모두 외통이 아니고, 빅장이 되는 수는 점수로 이기고 지는 것을 알린다", () => {
    expect(look(1, false)).toEqual({ "1-1": count(13, 226, 7, 7, 13, 0) });
  });

  it("두 수 외통: 첫 수는 장군인 수도 아닌 수도 있다", () => {
    expect(look(2, false)).toEqual({
      "2-1": count(8, 183, 9, 0, 1, 7),
      "2-2": count(17, 357, 24, 0, 20, 0),
    });
  });

  it("세 수 외통: 첫 수와 가운데 수는 장군인 수도 아닌 수도 있다", () => {
    expect(look(3, false)).toEqual({
      "3-1": count(10, 273, 16, 0, 3, 7),
      "3-2": count(25, 716, 38, 0, 8, 32),
      "3-3": count(89, 2502, 126, 0, 142, 0),
    });
  });

  it("점수로 뒤진 두 수 외통: 첫 수 도움말은 한의 빅장까지 보라고 한다", () => {
    expect(look(2, true)).toEqual({
      "2-1": count(8, 164, 0, 10, 3, 5),
      "2-2": count(46, 945, 0, 44, 59, 0),
    });
  });
});
