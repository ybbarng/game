// 끝내기 역끝내기냐 큰 후수냐(docs/23 바둑): 크기가 다른 세 곳에서 「역끝내기 + 작은 후수」와 「큰 후수」를 견주는 셈이
// 끝까지 읽은 점수 차와 맞는지, 한 값만 보는 요령으로는 풀리지 않는지 본다.
// 끝까지 읽기는 몇 초씩 걸려 bench endgame-checked.strength.ts가 하고, 여기서는 그 기록을 읽는다(기록이 지금 판·지금 소스의 것인지는
// endgame-cut.test.ts). 화면 판정과 안내 글은 endgame-compare-flow.test.ts가 본다.
import {
  areaOwners,
  type Board,
  groupOf,
  pointAt,
  pointName,
  type Stone,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import CHECKED from "./endgame-checked.json";
import type { Endgame, EndgameCheck } from "./endgame-checked-suite";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import {
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotMoveOf,
  spotSizesOf,
  spotsOf,
} from "./study";
import { compareStory } from "./study-explain";

const set = (BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-compare")
  ?.puzzles ?? []) as Endgame[];
const rows = set.map((p) => [p.id, p] as const);
const name = (at: number) => pointName(at, PUZZLE_SIZE);

/** 기록: 첫 수마다 끝까지 두었을 때의 점수 차(큰 것부터)와 수순 */
function recorded(p: Endgame) {
  const settled = (CHECKED.puzzles as EndgameCheck[]).find(
    (c) => c.id === p.id,
  )?.settled;
  if (!settled) throw new Error(`${p.id}: 기록이 없다`);
  const scores = settled.scores
    .split(", ")
    .map((s) => s.split(" "))
    .map(([at, score]) => ({ at, score: Number(score) }));
  return { ...settled, scores };
}

/** `mover`가 `at`에 두면 새로 단수가 되는 상대 돌이 있나 */
function makesAtari(board: Board, at: number, mover: Stone): boolean {
  const placed = tryPlace(board, at, mover);
  if (!placed.ok) return false;
  const enemy = mover === 1 ? 2 : 1;
  return placed.board.some(
    (c, q) =>
      c === enemy &&
      groupOf(placed.board, q).liberties.length === 1 &&
      groupOf(board, q).liberties.length > 1,
  );
}

/** 한 곳에서 백이 먼저 둘 가장 좋은 자리 */
function whiteMove(board: Board, spot: number[]): number {
  const m = solveEndgame(board, spot, 2).best.find((x) => x !== null);
  if (m === undefined || m === null) throw new Error("백이 둘 수가 없다");
  return m;
}

describe("역끝내기냐 큰 후수냐: 판 모양", () => {
  it("묶음에 문제가 여섯 개 있고, 역끝내기부터인 판과 큰 후수부터인 판이 셋씩이다", () => {
    expect(set).toHaveLength(6);
    expect(set.filter((p) => compareStory(p).revWins)).toHaveLength(3);
  });

  it("큰 후수가 답인 판은 정답 둘레 모양이 모두 다르고, 되풀이되는 백의 선수 모양은 역끝내기부터인 판과 큰 후수부터인 판에 함께 나온다(판 대칭으로 돌린 같은 모양은 하나로 센다)", () => {
    const all = set.map((p) => {
      const { rev, big, revWins } = compareStory(p);
      const shape = (at: number) =>
        shapeKey(puzzleState(p).board, PUZZLE_SIZE, at);
      return { revWins, rev: shape(rev.move), big: shape(big.move) };
    });
    const bigs = all.filter((x) => !x.revWins).map((x) => x.big);
    expect(new Set(bigs).size).toBe(bigs.length);
    const answers = new Map<string, Set<boolean>>();
    const seen = new Map<string, number>();
    for (const x of all) {
      answers.set(x.rev, (answers.get(x.rev) ?? new Set()).add(x.revWins));
      seen.set(x.rev, (seen.get(x.rev) ?? 0) + 1);
    }
    const repeated = [...seen].filter(([, n]) => n > 1).map(([key]) => key);
    expect(repeated.map((key) => answers.get(key)?.size)).toEqual(
      repeated.map(() => 2),
    );
  });

  it.each(rows)(
    "%s: 누구 것도 아닌 빈 점은 세 곳에만 있고, 흑 땅·백 땅이 따로 있으며, 처음 판에 단수인 돌이 없다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const owners = areaOwners(board);
      const neutral = board
        .map((c, i) => (c === 0 && owners[i] === 0 ? i : -1))
        .filter((i) => i >= 0);
      expect(spotsOf(p)).toHaveLength(3);
      expect(neutral).toEqual(
        spotsOf(p)
          .flat()
          .sort((a, b) => a - b),
      );
      expect(owners.filter((o) => o === 1).length).toBeGreaterThan(9);
      expect(owners.filter((o) => o === 2).length).toBeGreaterThan(9);
      const inAtari = board.flatMap((c, q) =>
        c && groupOf(board, q).liberties.length === 1 ? [name(q)] : [],
      );
      expect(inAtari).toEqual([]);
    },
  );

  it.each(rows)(
    "%s: 한 곳은 백이 두면 흑 돌이 새로 단수가 되고 흑이 두면 아닌 곳(역끝내기)이고, 두 곳은 누가 먼저 두어도 새 단수가 없는 후수다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const kinds = spotsOf(p).map((spot) => {
        const black = makesAtari(board, spotMoveOf(board, spot), 1);
        const white = makesAtari(board, whiteMove(board, spot), 2);
        return black ? "흑의 선수" : white ? "역끝내기" : "후수";
      });
      expect([...kinds].sort()).toEqual(["역끝내기", "후수", "후수"]);
    },
  );

  it.each(rows)(
    "%s: 역끝내기는 큰 후수보다 작고, 세 곳 크기가 모두 같지는 않다",
    (_id, p) => {
      const c = compareStory(p);
      expect(c.rev.size).toBeLessThan(c.big.size);
      expect(new Set(spotSizesOf(p)).size).toBeGreaterThan(1);
    },
  );
});

describe("역끝내기냐 큰 후수냐: 정답과 셈", () => {
  it.each(rows)(
    "%s: 세 곳 안에서 끝까지 읽어 확정한 가장 좋은 첫 수는 정답 하나이고, 나머지 첫 수보다 2점 넘게 낫거나 2점 낫다",
    (_id, p) => {
      const { scores, unproven, lost } = recorded(p);
      const [top, second] = scores;
      expect(top?.at).toBe(p.solution);
      expect(
        (top?.score as number) - (second?.score as number),
      ).toBeGreaterThanOrEqual(2);
      expect(unproven).toBe("");
      // 상대가 판 어디에 두어도 정답은 그 값을, 다른 첫 수는 둘째 값을 넘지 못한다
      expect(lost).toEqual([]);
      const { board } = puzzleState(p);
      expect(spotsOf(p).map((s) => spotMoveOf(board, s))).toContain(
        solutionOf(p),
      );
    },
  );

  it.each(rows)(
    "%s: 곳마다 그곳부터 둘 때의 점수 차가, 해설의 합 차이만큼 다르다",
    (_id, p) => {
      const c = compareStory(p);
      const { scores } = recorded(p);
      const read = (s: { move: number }) =>
        scores.find((x) => x.at === name(s.move))?.score as number;
      const top = read(c.revWins ? c.rev : c.big);
      expect(c.revSum).toBe(c.rev.size + c.small.size);
      expect(c.bigSum).toBe(c.big.size);
      expect(read(c.rev) - read(c.big)).toBe(c.revSum - c.bigSum);
      expect(top - read(c.small)).toBe(
        Math.max(c.revSum, c.bigSum) - c.smallSum,
      );
      expect(c.gap).toBe(Math.abs(c.revSum - c.bigSum));
      expect(p.solution).toBe(name(c.revWins ? c.rev.move : c.big.move));
    },
  );

  it.each(rows)(
    "%s: 해설의 수순은 기록과 같고, 해설대로 곳마다 먼저 두는 편이 갈린다",
    (_id, p) => {
      const line = p.line ?? [];
      expect(line.join(" ")).toBe(recorded(p).line);
      const c = compareStory(p);
      const first = Object.fromEntries(
        [c.rev, c.big, c.small].map((s) => {
          const i = line.findIndex((at) =>
            s.spot.includes(pointAt(at, PUZZLE_SIZE)),
          );
          return [s.label, i < 0 ? "없음" : i % 2 === 0 ? "흑" : "백"];
        }),
      );
      const [mine, theirs] = ["흑", "백"];
      expect(first).toEqual({
        [c.rev.label]: c.revWins ? mine : theirs,
        [c.big.label]: c.revWins ? theirs : mine,
        [c.small.label]: c.revWins ? mine : theirs,
      });
      if (c.revWins) return;
      // 백이 역끝내기 곳에 처음 둔 수에 흑은 해설의 받는 자리로 이어 받는다
      const i = line.findIndex((at) =>
        c.rev.spot.includes(pointAt(at, PUZZLE_SIZE)),
      );
      expect(c.rev.theirs.replies.map(name)).toContain(line[i + 1]);
    },
  );
});

describe("역끝내기냐 큰 후수냐: 요령", () => {
  const all = set.map((p) => {
    const c = compareStory(p);
    return {
      revWins: c.revWins,
      right: spotsOf(p).findIndex((s) => s.includes(solutionOf(p))),
      sizes: [c.rev.size, c.big.size, c.small.size] as const,
      counts: spotsOf(p).map((s) => s.length),
    };
  });
  /** 어떤 조건이면 역끝내기부터라고(또는 거꾸로) 외운 풀이가 맞히는 문제 수 가운데 많은 쪽 */
  const best = (says: (x: (typeof all)[number]) => boolean) => {
    const hit = all.filter((x) => says(x) === x.revWins).length;
    return Math.max(hit, all.length - hit);
  };

  it("한 값이 얼마보다 크거나 작으면 역끝내기라고 외운 풀이는, 문턱을 답에 맞춰도 넷까지만 맞힌다", () => {
    const values: Record<string, (x: (typeof all)[number]) => number> = {
      "역끝내기 크기": ({ sizes: [r] }) => r,
      "큰 후수 크기": ({ sizes: [, a] }) => a,
      "작은 후수 크기": ({ sizes: [, , b] }) => b,
      "두 후수의 차이": ({ sizes: [, a, b] }) => a - b,
      "큰 후수와 역끝내기의 차이": ({ sizes: [r, a] }) => a - r,
      "세 곳 크기의 합": ({ sizes: [r, a, b] }) => r + a + b,
    };
    const cuts = Array.from({ length: 24 }, (_, i) => 2 * i - 1);
    for (const [k, value] of Object.entries(values))
      expect(
        Math.max(...cuts.map((cut) => best((x) => value(x) > cut))),
        k,
      ).toBeLessThanOrEqual(4);
  });

  it("두 곳의 크기가 같은지만 보거나, 늘 한쪽만 고르는 풀이도 넷까지만 맞힌다", () => {
    const says: Record<string, (x: (typeof all)[number]) => boolean> = {
      "후수 둘이 같으면 역끝내기": ({ sizes: [, a, b] }) => a === b,
      "역끝내기와 작은 후수가 같으면 역끝내기": ({ sizes: [r, , b] }) =>
        r === b,
      "늘 역끝내기": () => true,
    };
    for (const [k, say] of Object.entries(says))
      expect(best(say), k).toBeLessThanOrEqual(4);
  });

  it("같은 이름 자리나 곳의 빈 점 수로는 3분의 2를 맞히지 못한다", () => {
    const extreme = (sign: number) => (x: (typeof all)[number]) => {
      const top = Math.max(...x.counts.map((n) => n * sign));
      return x.counts.flatMap((n, i) => (n * sign === top ? [i] : []));
    };
    const picks: Record<string, (x: (typeof all)[number]) => number[]> = {
      "빈 점이 가장 많은 곳": extreme(1),
      "빈 점이 가장 적은 곳": extreme(-1),
      A: () => [0],
      B: () => [1],
      C: () => [2],
    };
    for (const [k, pick] of Object.entries(picks)) {
      const rate = all.reduce((n, x) => {
        const got = pick(x);
        return n + (got.includes(x.right) ? 1 / got.length : 0);
      }, 0);
      expect(rate / all.length, k).toBeLessThan(2 / 3);
    }
  });
});
