// @vitest-environment node
// 잡을까 말까: 문제마다 적은 갈래(`way`)가 판의 사실과 맞는지, 갈래가 쉬운 것부터 섞여 나오는지, 한 가지 요령으로 3분의 2 넘게
// 풀리지 않는지 본다(docs/23 「잡을까 말까 네 갈래」)
import {
  applyMove,
  type Board,
  createJanggiScenario,
  type Kind,
  legalMoves,
  type Move,
  PIECE_VALUE,
  pseudoTargets,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  JANGGI_PUZZLE_SETS,
  type JanggiPuzzle,
  type TradeWay,
} from "./puzzles";
import { biggestHit, explainTrade, parseMove, puzzleState } from "./study";

type Trade = Extract<JanggiPuzzle, { kind: "trade" }>;

const TRADES = JANGGI_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Trade => p.kind === "trade",
);

const kindAt = (board: Board, at: number) => board[at]?.[1] as Kind;
const valueAt = (board: Board, at: number) => PIECE_VALUE[kindAt(board, at)];

/** 초의 잡는 수 하나: 잡은 기물과 잡는 내 기물의 값, 바로 다시 잡히는지, 다시 잡히지 않아도 그사이 잃는 값 */
function readCapture(board: Board, move: Move) {
  const after = applyMove(board, move);
  return {
    move,
    taken: valueAt(board, move.to),
    mine: valueAt(board, move.from),
    by: kindAt(board, move.from),
    target: kindAt(board, move.to),
    back: legalMoves(after, "h").some((m) => m.to === move.to),
    lost: biggestHit(after)?.gain ?? 0,
  };
}
type Capture = ReturnType<typeof readCapture>;

const same = (a: Move, b: Move) => a.from === b.from && a.to === b.to;

const problems = TRADES.map((p) => {
  const { board } = puzzleState(p);
  const captures = legalMoves(board, "c")
    .filter((m) => board[m.to] !== "")
    .map((m) => readCapture(board, m));
  const of = (text: string) => {
    const found = captures.find((c) => same(c.move, parseMove(text)));
    if (!found) throw new Error(`${p.id}: ${text}는 잡는 수가 아니다`);
    return found;
  };
  return { p, board, captures, answer: of(p.solution), trap: of(p.trap) };
});
type Problem = (typeof problems)[number];

/** 갈래마다 판에서 참이어야 하는 것 */
const WAYS: Record<TradeWay, (q: Problem) => boolean> = {
  free: ({ captures, answer, trap }) =>
    !answer.back &&
    trap.back &&
    captures.every((c) => c === answer || c.taken < answer.taken),
  guarded: ({ answer, trap }) =>
    !answer.back && trap.back && trap.taken > answer.taken,
  swap: ({ answer, trap }) =>
    answer.back &&
    answer.taken > answer.mine &&
    !trap.back &&
    trap.lost > trap.taken,
  lure: ({ answer, trap }) =>
    !answer.back &&
    !trap.back &&
    trap.taken > answer.taken &&
    trap.lost > trap.taken,
};

describe("잡을까 말까의 갈래", () => {
  it.each(problems.map((q) => [q.p.id, q] as const))(
    "%s: 적은 갈래가 판의 사실과 맞고, 다른 갈래는 맞지 않는다",
    (_id, q) => {
      const held = Object.entries(WAYS)
        .filter(([, holds]) => holds(q))
        .map(([way]) => way);
      expect(held).toEqual([q.p.way]);
    },
  );

  it("네 갈래가 큰 것이 공짜인 것부터 차례로 처음 나오고, 같은 갈래가 셋 이어지지 않는다", () => {
    const ways = TRADES.map((p) => p.way);
    expect([...new Set(ways)]).toEqual(["free", "guarded", "swap", "lure"]);
    for (let i = 2; i < ways.length; i++)
      expect(new Set(ways.slice(i - 2, i + 1)).size).toBeGreaterThan(1);
  });

  it("첫 문제 말고는 잡을 수 있는 수가 셋 이상이라, 둘 가운데 찍는 문제가 아니다", () => {
    const few = problems.filter((q) => q.captures.length < 3);
    expect(few.map((q) => q.p.id)).toEqual([TRADES[0]?.id]);
  });

  it("해설이 다시 잡는다고 말한 한의 기물은 모두 정말 잡을 수 있다(비키면 궁이 잡혀 못 움직이는 기물이 없다)", () => {
    for (const { p, board, answer, trap } of problems) {
      const lines = explainTrade(board, answer.move, trap.move).join(" ");
      for (const { move } of [answer, trap]) {
        const after = applyMove(board, move);
        const guards = after.flatMap((cell, from) =>
          cell.startsWith("h") && pseudoTargets(after, from).includes(move.to)
            ? [from]
            : [],
        );
        const able = legalMoves(after, "h")
          .filter((m) => m.to === move.to)
          .map((m) => m.from);
        expect(able.sort(), `${p.id}: ${lines}`).toEqual(guards.sort());
      }
    }
  });

  it("한이 가장 많이 얻는 수는 초가 되잡을 값을 빼고 고른다: 졸이 지키는 마보다 공짜인 졸", () => {
    const { board } = createJanggiScenario({
      pieces: {
        "24": "hK",
        "41": "hR",
        "46": "cN",
        "56": "cP",
        "71": "cP",
        "96": "cK",
      },
    });
    expect(biggestHit(board)).toEqual({ move: parseMove("41-71"), gain: 2 });
  });

  it("함정이 다시 잡히지 않으면 해설은 그사이 무엇이 내 무엇을 잡는지 이름으로 말한다", () => {
    const lines = problems
      .filter((q) => !q.trap.back)
      .map((q) => explainTrade(q.board, q.answer.move, q.trap.move)[1]);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines)
      expect(line).toMatch(
        /잡으면 한의 [차포마상사병궁][이가] 내 [차포마상사졸]\(\d\d\)[을를] 잡아요\(\d+점\)\.$/,
      );
  });
});

/** 판을 깊이 읽지 않고 잡는 수를 고르는 요령. 점수가 가장 큰 수를 고르고, 같으면 그 가운데 아무거나 고른다 */
const TRICKS: Record<string, (c: Capture) => number> = {
  "가장 큰 기물을 잡는다": (c) => c.taken,
  "가장 작은 기물을 잡는다": (c) => -c.taken,
  "다시 잡히지 않는 것을 잡는다": (c) => (c.back ? 0 : 1),
  "다시 잡히는 것을 잡는다": (c) => (c.back ? 1 : 0),
  "다시 잡히지 않는 것 가운데 가장 큰 것을 잡는다": (c) =>
    c.back ? 0 : c.taken,
  "내 가장 싼 기물로 잡는다": (c) => -c.mine,
  "내 가장 비싼 기물로 잡는다": (c) => c.mine,
  "잡는 값에서 내 기물 값을 뺀다": (c) => c.taken - c.mine,
  "다시 잡힐 때만 내 기물 값을 뺀다": (c) => c.taken - (c.back ? c.mine : 0),
  ...Object.fromEntries(
    (["R", "C", "N", "E", "A", "P"] as const).flatMap((kind) => [
      [`${kind}로 잡는다`, (c: Capture) => (c.by === kind ? 1 : 0)],
      [`${kind}를 잡는다`, (c: Capture) => (c.target === kind ? 1 : 0)],
    ]),
  ),
};

/**
 * 3분의 2 넘게 맞혀도 되는 요령과 까닭. 잡은 값에서 다시 잡힐 값을 빼는 셈은 이 묶음이 가르치는 것이라 많이 맞아야 한다.
 * 그래도 그사이 다른 기물을 잃는 판(lure)에서는 틀려, 그것만으로 다 풀리지는 않는다
 */
const TAUGHT = ["다시 잡힐 때만 내 기물 값을 뺀다"];

/** 요령이 맞히는 문제 수의 기대값 */
const hitsOf = (score: (c: Capture) => number) =>
  problems.reduce((sum, { captures, answer }) => {
    const top = Math.max(...captures.map(score));
    const picked = captures.filter((c) => score(c) === top);
    return sum + (picked.includes(answer) ? 1 / picked.length : 0);
  }, 0);

describe("잡을까 말까를 한 가지 요령으로 풀기", () => {
  it("묶음이 가르치는 셈 말고는 어떤 요령도 3분의 2 넘게 맞히지 못한다", () => {
    const over = Object.entries(TRICKS)
      .filter(([, score]) => !guessMissesEnough(hitsOf(score), TRADES.length))
      .map(([name]) => name);
    expect(over).toEqual(TAUGHT);
  });

  it("묶음이 가르치는 셈만으로도 모두 풀리지는 않는다", () => {
    for (const name of TAUGHT)
      expect(hitsOf(TRICKS[name] as (c: Capture) => number)).toBeLessThan(
        TRADES.length - 1,
      );
  });
});
