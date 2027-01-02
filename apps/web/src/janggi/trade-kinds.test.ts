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
  pointName,
  pseudoTargets,
  xyOf,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { pieceAt, pieceName } from "./piece-words";
import {
  JANGGI_PUZZLE_SETS,
  type JanggiPuzzle,
  type TradeWay,
} from "./puzzles";
import { biggestHit, explainTrade, parseMove, puzzleState } from "./study";
import READ_REPLIES from "./trade-reply-checked.json";
import { replyKeys, replyReaderCount } from "./trade-reply-hash-suite";
import { losesMoreThan } from "./trade-reply-suite";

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

  it("갈래의 차례를 외워서는 맞히지 못한다: 둘·셋·넷마다 되풀이된다고 보고 자리마다 가장 잘 맞는 갈래를 골라도 3분의 2를 넘지 않는다", () => {
    const ways = TRADES.map((p) => p.way);
    for (const period of [2, 3, 4]) {
      let hits = 0;
      for (let at = 0; at < period; at++) {
        const here = ways.filter((_, i) => i % period === at);
        hits += Math.max(
          ...here.map((way) => here.filter((w) => w === way).length),
        );
      }
      expect(guessMissesEnough(hits, ways.length), `${period}마다`).toBe(true);
    }
  });
});

/** 함정을 잡으면 그사이 내 다른 기물을 잃는 문제. 그 기물 자리와 그것을 잡는 한의 수 */
const meanwhile = problems
  .filter((q) => !q.trap.back)
  .map((q) => {
    const hit = biggestHit(applyMove(q.board, q.trap.move))?.move;
    if (!hit) throw new Error(`${q.p.id}: 그사이 잃는 기물이 없다`);
    return { ...q, hit };
  });

describe("그사이 잃는 기물의 해설", () => {
  it("두기 전부터 그 기물을 노리던 한의 기물을 모두 말하고, 잃는 점수와 정답이 괜찮은 까닭을 말한다", () => {
    expect(meanwhile.length).toBeGreaterThan(0);
    for (const { p, board, answer, trap, hit } of meanwhile) {
      const [, lost, safe] = explainTrade(board, answer.move, trap.move);
      const aimers = legalMoves(board, "h")
        .filter((m) => m.to === hit.to)
        .map((m) => pieceAt(board, m.from));
      expect(aimers.length, p.id).toBeGreaterThan(0);
      const first = lost?.split(" 처음부터 내 ")[0] ?? "";
      for (const name of aimers) expect(first, p.id).toContain(name);
      expect(lost, p.id).toContain(pieceAt(board, hit.to));
      expect(lost, p.id).toContain(`(${valueAt(board, hit.to)}점)`);
      expect(safe, p.id).toMatch(
        /도 함께 피해요\.$|도 안전해요\.$|옮기면 돼요\.$/,
      );
    }
  });

  it("해설이 말한 한의 수가 함정 뒤 한의 가장 좋은 받기인지 다섯 걸음 읽어 본 판 그대로다", () => {
    expect(replyReaderCount()).toBe(2);
    expect(
      READ_REPLIES,
      "판이나 읽는 방법이 바뀌었다. bench trade-reply.strength.ts를 UPDATE=1로 돌려 다시 읽는다",
    ).toEqual(replyKeys());
  });

  it("정답을 두면 한은 그 기물을 바로 잡지 못하고, 한이 어떻게 받아도 초는 그 기물을 지키거나 피할 수 있다", () => {
    /** 한이 `at`을 잡아 얻는가. 초가 되잡으면 잡은 기물의 값을 뺀다 */
    const hangs = (board: Board, at: number) =>
      legalMoves(board, "h").some(
        (m) =>
          m.to === at &&
          valueAt(board, at) >
            (legalMoves(applyMove(board, m), "c").some((b) => b.to === at)
              ? valueAt(board, m.from)
              : 0),
      );
    for (const { p, board, answer, hit } of meanwhile) {
      const after = applyMove(board, answer.move);
      const at = answer.move.from === hit.to ? answer.move.to : hit.to;
      const replies = legalMoves(after, "h");
      expect(
        replies.filter((m) => m.to === at),
        p.id,
      ).toEqual([]);
      for (const reply of replies) {
        const next = applyMove(after, reply);
        const saved =
          !hangs(next, at) ||
          legalMoves(next, "c").some(
            (m) => !hangs(applyMove(next, m), m.from === at ? m.to : at),
          );
        expect(
          saved,
          `${p.id}: ${pointName(reply.from)}-${pointName(reply.to)}`,
        ).toBe(true);
      }
    }
  });

  it("다음 차례에 옮기면 된다고 말한 기물은 한이 장군을 어떻게 풀어도 공격받지 않는 자리로 옮길 수 있다", () => {
    const said = meanwhile.filter(({ board, answer, trap }) =>
      explainTrade(board, answer.move, trap.move).some((text) =>
        text.endsWith("옮기면 돼요."),
      ),
    );
    expect(said.map(({ p }) => p.id)).toEqual(["trade-25", "trade-29"]);
    for (const { p, board, answer, hit } of said) {
      const after = applyMove(board, answer.move);
      for (const reply of legalMoves(after, "h")) {
        const next = applyMove(after, reply);
        const safe = legalMoves(next, "c").filter(
          (m) =>
            m.from === hit.to &&
            !legalMoves(applyMove(next, m), "h").some((h) => h.to === m.to),
        );
        expect(
          safe.length,
          `${p.id}: ${pointName(reply.from)}-${pointName(reply.to)}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("정답과 함정보다 큰 기물이 미끼로 있으면 그것을 잡아도 이득이 없다고 말하고, 다섯 걸음을 읽어도 그렇다", () => {
    const said = problems.flatMap(({ p, board, captures, answer, trap }) => {
      const line = explainTrade(board, answer.move, trap.move).find((text) =>
        text.endsWith("잃어 이득이 없어요."),
      );
      if (!line) return [];
      const baits = captures.filter((c) =>
        line.startsWith(
          `${pointName(c.move.to)}의 ${pieceName(board[c.move.to] as string)}`,
        ),
      );
      expect(baits.length, p.id).toBeGreaterThan(0);
      // 점수는 반 점 단위라, 얻지 못한다는 것은 -0.5점보다 많이 잃는다는 것이다
      for (const { move } of baits)
        expect(losesMoreThan(board, move, -0.5), p.id).toBe(true);
      return [p.id];
    });
    expect(said).toEqual(["trade-29"]);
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
  "차를 잡을 수 있으면 차, 없으면 마를 잡는다": (c) =>
    c.target === "R" ? 2 : c.target === "N" ? 1 : 0,
  "가장 위 줄의 기물을 잡는다": (c) => -xyOf(c.move.to)[1],
  "가장 아래 줄의 기물을 잡는다": (c) => xyOf(c.move.to)[1],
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
