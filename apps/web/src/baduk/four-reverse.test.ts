// 네 곳의 역끝내기(docs/25 7-1 「곳이 넷일 때의 역끝내기 셈」): 판 모양, 엔진으로 끝까지 읽은 기록과 셈·해설의 값,
// 겉모습이나 한 값만 보는 요령으로는 풀리지 않는지, 화면 판정을 본다. 끝까지 읽기는 bench four-reverse.strength.ts가 한다.
import { areaOwners, groupOf, pointName, tryPlace } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { bestSpots, firstValues, REVERSE_AS_GOTE } from "./endgame-count";
import {
  FOUR_REVERSE,
  fourReverseKey,
  fourReverseSourceCount,
  fourReverseSourceHash,
} from "./four-reverse-check-suite";
import CHECKED from "./four-reverse-checked.json";
import { shapeKey } from "./puzzle-shape";
import {
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";
import { explainSolved, fourReverseStory } from "./study-explain";

const rows = FOUR_REVERSE.map((p) => [p.id, p] as const);
const name = (at: number) => pointName(at, PUZZLE_SIZE);
const all = FOUR_REVERSE.map((p) => {
  const story = fourReverseStory(p);
  const { spots } = story;
  const rev = spots.indexOf(story.rev);
  const right = spots.findIndex((s) => s.spot.includes(solutionOf(p)));
  return { p, spots, rev, right, story };
});

describe("네 곳의 역끝내기: 기록", () => {
  it("기록이 지금 판과 지금 엔진으로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(fourReverseSourceCount()).toBe(5);
    expect(CHECKED.source).toBe(fourReverseSourceHash());
    expect(CHECKED.puzzles.map((r) => r.key)).toEqual(
      FOUR_REVERSE.map(fourReverseKey),
    );
  });

  it("끝까지 읽어 가장 좋은 첫 수는 정답 하나이고, 곳마다 점수 차가 크기와 선수로 센 값과 같다", () => {
    all.forEach(({ p, spots, right, story }, i) => {
      const read = CHECKED.puzzles[i];
      expect(read?.best).toEqual([p.solution]);
      const scores = read?.scores ?? [];
      const top = scores[right] as number;
      const values = firstValues(spots);
      expect(scores.map((s) => top - s)).toEqual(
        values.map((v) => ((values[right] as number) - v) / 2),
      );
      // 해설의 「n점 작아져요」
      expect(story.best).toBe(spots[right]);
      expect(story.short).toEqual(
        spots.flatMap((s, k) =>
          k === right
            ? []
            : [{ label: s.label, points: top - (scores[k] as number) }],
        ),
      );
      // 두 합의 차이가 역끝내기부터와 큰 후수부터의 점수 차 차이다
      expect(story.revSum - story.bigSum).toBe(
        (scores[spots.indexOf(story.rev)] as number) -
          (scores[spots.indexOf(story.big)] as number),
      );
    });
  });
});

describe("네 곳의 역끝내기: 판 모양", () => {
  it("네 곳을 합친 자리에 패가 없고, 어느 곳부터 끝까지 두어도 끝난 판에서 잡히는 무리가 없다(기록)", () => {
    expect(CHECKED.puzzles.map((r) => [r.koFree, r.dead])).toEqual(
      FOUR_REVERSE.map(() => [true, []]),
    );
  });

  it.each(rows)(
    "%s: 누구 것도 아닌 빈 점은 네 곳에만 있고, 단수인 돌이 없다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const owners = areaOwners(board);
      const area = spotsOf(p).flat();
      expect(spotsOf(p)).toHaveLength(4);
      expect(
        board.flatMap((c, i) => (c === 0 && owners[i] === 0 ? [i] : [])),
      ).toEqual([...area].sort((a, b) => a - b));
      for (let q = 0; q < board.length; q++)
        if (board[q])
          expect(groupOf(board, q).liberties.length).toBeGreaterThan(1);
    },
  );

  it("백의 선수 자리 하나와 후수 셋이고, 백이 두면 흑 다섯 점 이상이 단수가 되며 한 자리에 이으면 풀린다", () => {
    for (const { p, spots, rev } of all) {
      const s = spots[rev];
      expect(spots.filter((x) => x.whiteSente)).toEqual([s]);
      expect(spots.some((x) => x.blackSente)).toBe(false);
      expect(s?.theirs.stones).toBeGreaterThanOrEqual(5);
      expect(s?.theirs.replies).toHaveLength(1);
      // 받는 자리에 이은 흑 무리는 단수가 아니다
      const { board } = puzzleState(p);
      const reply = s?.theirs.replies[0] as number;
      const spot = s?.spot ?? [];
      const joined = spot.some((w) => {
        const a = tryPlace(board, w, 2);
        const b = a.ok && w !== reply ? tryPlace(a.board, reply, 1) : null;
        return b?.ok && groupOf(b.board, reply).liberties.length > 1;
      });
      expect(joined).toBe(true);
    }
  });

  it("큰 후수가 답인 판은 정답 둘레 모양이 모두 다르고, 같은 백의 선수 모양이 역끝내기부터인 판과 큰 후수부터인 판에 함께 나온다", () => {
    const shape = (p: (typeof FOUR_REVERSE)[number], at: number) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, at);
    const big = all.filter((x) => x.right !== x.rev);
    expect(new Set(big.map((x) => shape(x.p, solutionOf(x.p)))).size).toBe(
      big.length,
    );
    const reply = (x: (typeof all)[number]) =>
      shape(x.p, x.story.rev.theirs.replies[0] as number);
    const inBig = new Set(big.map(reply));
    const reverse = all.filter((x) => x.right === x.rev);
    expect(reverse.every((x) => inBig.has(reply(x)))).toBe(true);
  });
});

describe("네 곳의 역끝내기: 요령", () => {
  /** 요령이 고르는 곳들. 여럿이면 하나를 찍는다고 보고 기대값으로 센다 */
  type Pick = (x: (typeof all)[number]) => number[];
  const rate = (pick: Pick) =>
    all.reduce((n, x) => {
      const got = pick(x);
      return n + (got.includes(x.right) ? 1 / got.length : 0);
    }, 0) / all.length;
  const largest = (sizes: number[]) => {
    const top = Math.max(...sizes);
    return sizes.flatMap((s, i) => (s === top ? [i] : []));
  };
  const gotes: Pick = ({ spots, rev }) =>
    largest(spots.map((s, i) => (i === rev ? 0 : s.size)));

  it("개념 짝: 백의 선수 자리를 후수로 세는 풀이는 역끝내기가 답인 판에서 정답 하나를 고르지 못하고, 큰 후수가 답인 판에서는 고른다", () => {
    expect(all.filter((x) => x.right === x.rev)).toHaveLength(3);
    for (const x of all) {
      const naive = bestSpots(x.spots, REVERSE_AS_GOTE);
      if (x.right === x.rev) expect(naive).not.toEqual([x.right]);
      else expect(naive).toContain(x.right);
    }
  });

  it("늘 역끝내기부터·가장 큰 곳·가장 큰 후수·같은 이름 자리·곳의 빈 점 수로는 3분의 2를 맞히지 못한다", () => {
    const picks: Record<string, Pick> = {
      역끝내기부터: ({ rev }) => [rev],
      "가장 큰 곳": ({ spots }) => largest(spots.map((s) => s.size)),
      "가장 큰 후수": gotes,
      "가장 큰 후수가 여럿이면 역끝내기": (x) =>
        gotes(x).length > 1 ? [x.rev] : gotes(x),
      "후수로 친 셈": ({ spots }) => bestSpots(spots, REVERSE_AS_GOTE),
      "빈 점이 가장 많은 곳": ({ spots }) =>
        largest(spots.map((s) => s.spot.length)),
      "빈 점이 가장 적은 곳": ({ spots }) =>
        largest(spots.map((s) => -s.spot.length)),
    };
    for (const i of [0, 1, 2, 3]) picks[`${"ABCD"[i]}`] = () => [i];
    for (const [k, pick] of Object.entries(picks))
      expect(rate(pick), k).toBeLessThan(2 / 3);
  });

  // 넷은 찍기 기준(3분의 1 넘게 틀림)에 걸리는 값이다. 여섯 문제에서는 더 낮출 수 없다: 답이 셋씩일 때 네 크기 모두 셋이 되려면
  // 크기 분포가 두 답에서 같아야 하는데, 그러면 (백의 선수 + 둘째) − (첫째 + 셋째)의 합도 같아져 두 답이 갈리지 않는다(docs/25)
  it("한 크기가 얼마보다 크거나 작으면 역끝내기라고 외운 풀이는, 문턱을 답에 맞추면 백의 선수·첫째·둘째 크기로 넷, 셋째 크기로 셋을 맞힌다", () => {
    const sizes = all.map(({ story: s, right, rev }) => ({
      reverse: right === rev,
      of: [s.rev, s.big, s.second, s.third].map((x) => x.size),
    }));
    const most = [0, 1, 2, 3].map((k) =>
      Math.max(
        ...[1, 3, 5, 7, 9, 11].flatMap((cut) => {
          const hit = sizes.filter(
            (x) => (x.of[k] as number) > cut === x.reverse,
          ).length;
          return [hit, all.length - hit];
        }),
      ),
    );
    expect(most).toEqual([4, 4, 4, 3]);
  });
});

describe("네 곳의 역끝내기: 화면 판정과 해설", () => {
  it.each(rows)(
    "%s: 정답에 두면 한 수로 풀리고, 다른 첫 수는 모두 틀린다",
    (_id, p) => {
      const state = puzzleState(p);
      for (const at of spotsOf(p).flat())
        expect(judgeMove(p, state, at, 0), name(at)).toBe(
          at === solutionOf(p) ? "solved" : "wrong",
        );
    },
  );

  it.each(rows)(
    "%s: 해설이 적은 곳마다의 합은 거기부터 둘 때 흑이 먼저 두는 곳의 크기 합이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const lines = explainSolved(p, board, solutionOf(p), 1);
      expect(lines).toHaveLength(5);
      const { spots, best, rev, revSum, bigSum } = fourReverseStory(p);
      const total = spots.reduce((n, s) => n + s.size, 0);
      // 셈 값은 흑이 먼저 둔 곳의 합에서 백이 먼저 둔 곳의 합을 뺀 것이다
      const sums = firstValues(spots).map((v) => (total + v) / 2);
      const said = [
        ...(lines[4] ?? "").matchAll(/([A-D·]+)부터 두면 합이 (\d+)점/g),
      ].flatMap((m) =>
        (m[1] as string).split("·").map((label) => [label, Number(m[2])]),
      );
      said.push([best.label, best === rev ? revSum : bigSum]);
      expect(Object.fromEntries(said)).toEqual(
        Object.fromEntries(spots.map((s, i) => [s.label, sums[i]])),
      );
    },
  );
});
