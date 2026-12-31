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
import type { Endgame, EndgameCheck } from "./endgame-settle-suite";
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
import {
  compareStory,
  explainSolved,
  falseSente,
  stakeOf,
  turnedPoints,
} from "./study-explain";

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

describe("역끝내기냐 큰 후수냐: 해설이 말하는 크기와 선수의 까닭", () => {
  /** 한 곳만 볼 때 `turn`부터 두 편이 가장 좋게 둔 점수 차 */
  const spotScore = (b: Board, spot: readonly number[], turn: Stone) =>
    solveEndgame(b, spot, turn).score;
  const put = (b: Board, at: number, by: Stone) => {
    const placed = tryPlace(b, at, by);
    if (!placed.ok) throw new Error(`${name(at)}에 둘 수 없다`);
    return placed.board;
  };

  it.each(rows)(
    "%s: 주인이 바뀌는 자리의 두 배가 그곳의 크기이고, 큰 후수에 걸린 돌은 모두 그 자리에 든다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { rev, big, small } = compareStory(p);
      for (const s of [rev, big, small])
        expect(2 * turnedPoints(board, s.spot).length, s.label).toBe(s.size);
      const held = stakeOf(board, big.spot);
      expect(held?.stones.length).toBeGreaterThan(1);
      expect(turnedPoints(board, big.spot)).toEqual(
        expect.arrayContaining(held?.stones ?? []),
      );
      expect(held?.stones.map((q) => board[q])).toEqual(
        held?.stones.map(() => (held.kind === "잡는다" ? 2 : 1)),
      );
    },
  );

  it.each(rows)(
    "%s: 백의 선수 자리는 흑이 받으면 그곳이 끝나고, 후수인데 단수가 되는 곳은 해설이 말한 까닭대로 백의 선수가 아니다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { rev, big, small } = compareStory(p);
      const asked = put(
        put(board, whiteMove(board, rev.spot), 2),
        rev.theirs.replies[0] as number,
        1,
      );
      expect(spotScore(asked, rev.spot, 2)).toBe(spotScore(asked, rev.spot, 1));
      for (const { label, spot } of [big, small]) {
        const found = falseSente(board, spot);
        const atari = spot.filter(
          (at) => tryPlace(board, at, 2).ok && makesAtari(board, at, 2),
        );
        expect(found !== null, label).toBe(atari.length > 0);
        // 단수가 되는 백의 자리마다 까닭이 있다: 백이 더 손해이거나, 이어도 살지 못하거나, 이은 뒤 백이 또 둬야 한다
        const white = spotScore(board, spot, 2);
        for (const at of atari) {
          const after = put(board, at, 2);
          if (spotScore(after, spot, 1) > white) continue;
          const caught = after.flatMap((c, q) =>
            c === 1 && groupOf(after, q).liberties.length === 1 ? [q] : [],
          );
          const liberty = groupOf(after, caught[0] as number).liberties[0];
          const saved = tryPlace(after, liberty as number, 1);
          if (
            !saved.ok ||
            groupOf(saved.board, liberty as number).liberties.length === 1
          )
            continue;
          expect(
            spotScore(saved.board, spot, 1),
            `${label} ${name(at)}`,
          ).toBeGreaterThan(white);
        }
        if (!found) continue;
        const { why, reply } = found;
        expect(atari).toContain(found.move);
        const one = put(board, found.move, 2);
        for (const q of found.stones)
          expect(groupOf(one, q).liberties).toEqual([reply]);
        const two = put(one, reply, 1);
        if (why.kind === "못 살림") {
          // 이어도 다시 단수이고, 이렇게 살릴 수 있는 다른 단수 자리도 없다
          expect(groupOf(two, reply).liberties).toHaveLength(1);
          continue;
        }
        expect(groupOf(two, reply).liberties.length).toBeGreaterThan(1);
        // 해설이 부르는 백의 자리는 백에게 손해가 아닌 수다
        expect(spotScore(one, spot, 1)).toBe(white);
        if (why.kind === "작은 위협") {
          // 받지 않아 돌이 잡힌 판과, 받고 흑이 이어 둔 판의 차이가 말한 손해이고, 다른 두 곳이 모두 그보다 크다
          const caught = put(one, reply, 2);
          for (const q of found.stones) expect(caught[q]).toBe(0);
          expect(
            spotScore(two, spot, 1) - spotScore(caught, spot, 1),
            label,
          ).toBe(why.loss);
          for (const other of [rev, big, small])
            if (other.label !== label)
              expect(other.size).toBeGreaterThan(why.loss);
          continue;
        }
        expect(why.danger.length).toBeGreaterThan(0);
        for (const q of why.danger)
          expect(groupOf(two, q).liberties).toEqual([why.again]);
        // 백이 다시 두어야 백이 먼저 둔 값이 되고, 두지 않으면 흑이 두어 2점 이상 달라진다
        const three = put(two, why.again, 2);
        expect(spotScore(three, spot, 1)).toBe(white);
        expect(spotScore(two, spot, 1) - white).toBeGreaterThanOrEqual(2);
      }
    },
  );

  it.each(rows)(
    "%s: 해설은 결론부터 여섯 항목까지이고, 첫 항목의 끝난 점수 차는 기록한 정답의 값이며 다른 곳부터 둘 때의 점수 차도 기록과 같다",
    (_id, p) => {
      const { scores } = recorded(p);
      const { rev, big, small, revWins } = compareStory(p);
      const told = explainSolved(p, puzzleState(p).board, solutionOf(p), 1);
      expect(told.length).toBeLessThanOrEqual(6);
      const first = told[0] ?? "";
      /** 「9점 앞서요」는 9, 「3점 져요」는 −3 */
      const said = (pattern: string) => {
        const m = new RegExp(`${pattern} (\\d+)점만? (앞서요|져요)\\.`).exec(
          first,
        );
        return m ? Number(m[1]) * (m[2] === "져요" ? -1 : 1) : null;
      };
      expect(said("흑이")).toBe(scores[0]?.score);
      for (const s of [revWins ? big : rev, small])
        expect(said(`${s.label}[^.]*부터 두면`), s.label).toBe(
          scores.find((x) => x.at === name(s.move))?.score,
        );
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
      /** 역끝내기·큰 후수·작은 후수 곳의 빈 점 수 */
      counts: [c.rev, c.big, c.small].map((s) => s.spot.length),
      /** 그림 차례(A·B·C)의 빈 점 수 */
      shown: spotsOf(p).map((s) => s.length),
    };
  });
  /** 어떤 조건이면 역끝내기부터라고(또는 거꾸로) 외운 풀이가 맞히는 문제 수 가운데 많은 쪽 */
  const best = (says: (x: (typeof all)[number]) => boolean) => {
    const hit = all.filter((x) => says(x) === x.revWins).length;
    return Math.max(hit, all.length - hit);
  };

  /** 세 값(역끝내기·큰 후수·작은 후수)에서 만드는 한 값: 하나, 둘의 합과 차이, 셋의 합, 가장 큰·가운데·가장 작은 값과 그 차이 */
  const oneValue: Record<string, (v: readonly number[]) => number> = {
    역끝내기: ([r = 0]) => r,
    "큰 후수": ([, a = 0]) => a,
    "작은 후수": ([, , b = 0]) => b,
    "역끝내기 + 큰 후수": ([r = 0, a = 0]) => r + a,
    "역끝내기 + 작은 후수": ([r = 0, , b = 0]) => r + b,
    "큰 후수 + 작은 후수": ([, a = 0, b = 0]) => a + b,
    "역끝내기 − 큰 후수": ([r = 0, a = 0]) => r - a,
    "역끝내기 − 작은 후수": ([r = 0, , b = 0]) => r - b,
    "큰 후수 − 작은 후수": ([, a = 0, b = 0]) => a - b,
    "역끝내기와 큰 후수의 차이": ([r = 0, a = 0]) => Math.abs(r - a),
    "역끝내기와 작은 후수의 차이": ([r = 0, , b = 0]) => Math.abs(r - b),
    "세 곳의 합": ([r = 0, a = 0, b = 0]) => r + a + b,
    "가장 큰 값": (v) => Math.max(...v),
    "가운데 값": (v) => [...v].sort((a, b) => a - b)[1] as number,
    "가장 작은 값": (v) => Math.min(...v),
    "가장 큰 값과 가장 작은 값의 차이": (v) => Math.max(...v) - Math.min(...v),
  };

  // 여섯 판 모두 큰 후수가 8점 아니면 10점이라, 배운 셈의 앞쪽 절반(역끝내기 + 작은 후수)만 하고 「10점 이상이면 역끝내기」라고 하면
  // 모두 맞는다. 큰 후수 크기를 넓힌 판을 더하면 없어진다(docs/map.json 바둑 next). 나머지 다섯짜리도 문턱을 답에 맞춘 값이다
  it("한 값이 얼마 이상이거나 얼마와 같으면 역끝내기라고 외운 풀이는, 문턱을 답에 맞춰도 이름 붙은 예외 말고는 넷까지만 맞힌다", () => {
    const hits = (["sizes", "counts"] as const).flatMap((what) =>
      Object.entries(oneValue).map(([k, value]) => {
        const values = all.map((x) => value(x[what]));
        const hit = values.flatMap((cut) => [
          best((x) => value(x[what]) >= cut),
          best((x) => value(x[what]) > cut),
          best((x) => value(x[what]) === cut),
        ]);
        return [
          `${what === "sizes" ? "크기" : "빈 점"}: ${k}`,
          Math.max(...hit),
        ] as const;
      }),
    );
    expect(Object.fromEntries(hits.filter(([, n]) => n > 4))).toEqual({
      "크기: 역끝내기 + 작은 후수": 6,
      "크기: 역끝내기와 작은 후수의 차이": 5,
      "크기: 가장 작은 값": 5,
      "크기: 가장 큰 값과 가장 작은 값의 차이": 5,
      "빈 점: 역끝내기 + 작은 후수": 5,
      "빈 점: 역끝내기 − 작은 후수": 5,
      "빈 점: 세 곳의 합": 5,
      "빈 점: 가장 작은 값": 5,
    });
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
      const top = Math.max(...x.shown.map((n) => n * sign));
      return x.shown.flatMap((n, i) => (n * sign === top ? [i] : []));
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
