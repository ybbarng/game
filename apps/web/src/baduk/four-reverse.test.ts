// 네 곳의 역끝내기(docs/25 7-1 「곳이 넷일 때의 역끝내기 셈」): 판 모양, 엔진으로 끝까지 읽은 기록과 셈·해설의 값,
// 겉모습이나 한 값만 보는 요령이 몇 문제를 맞히는지, 화면 판정을 본다. 끝까지 읽기는 bench four-reverse.strength.ts가 한다.
import {
  areaOwners,
  areaScore,
  type Board,
  endgameReader,
  groupOf,
  pointName,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { bestSpots, firstValues, REVERSE_AS_GOTE } from "./endgame-count";
import { rightSpotWrong } from "./endgame-wrong";
import { FOUR_REVERSE, fourReverseKey } from "./four-reverse-check-suite";
import CHECKED from "./four-reverse-checked.json";
import {
  fourReverseSourceCount,
  fourReverseSourceHash,
} from "./four-reverse-checked-suite";
import { shapeKey } from "./puzzle-shape";
import {
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotMoveOf,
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
    // 엔진 넷, 패 찾기, 확인 기준. 빠지면 그 계산을 잘못 바꿔도 옛 기록이 통과한다
    expect(fourReverseSourceCount()).toBe(6);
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
      // 해설의 「n점 손해예요」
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
  it("네 곳을 합친 자리에 패가 없고, 어느 곳부터 끝까지 두어도 끝난 판의 모든 무리가 상대가 이어 두어도 산다(기록)", () => {
    expect(CHECKED.puzzles.map((r) => [r.koFree, r.doubtful])).toEqual(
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
    expect(all.filter((x) => x.right === x.rev)).toHaveLength(2);
    for (const x of all) {
      const naive = bestSpots(x.spots, REVERSE_AS_GOTE);
      if (x.right === x.rev) expect(naive).not.toEqual([x.right]);
      else expect(naive).toContain(x.right);
    }
  });

  // 넷(3분의 2)은 찍기 기준(3분의 1 넘게 틀림)에 걸리는 값이다. 합 22점까지의 크기 조합으로 만들 수 있는 여섯 문제 묶음에는
  // 아래 요령과 크기 문턱이 모두 셋 이하인 것이 없다. 가장 많이 맞히는 요령을 넷까지만 낮출 수 있다(docs/25)
  it("요령마다 맞히는 문제 수. 어느 것도 넷을 넘지 못하고, 앞 묶음의 세 곳 규칙은 셋(합이 같을 때 늘 큰 후수로 읽으면 넷)이다", () => {
    /** 앞 묶음의 세 곳 규칙: 역끝내기 + 둘째 후수를 가장 큰 후수와만 견준다. 같으면 `tie` */
    const three =
      (tie: Pick): Pick =>
      (x) => {
        const { rev, big, second } = x.story;
        const gap = rev.size + second.size - big.size;
        return gap === 0 ? tie(x) : gap > 0 ? [x.rev] : [bigOf(x)];
      };
    const bigOf = (x: (typeof all)[number]) => x.spots.indexOf(x.story.big);
    const picks: Record<string, [Pick, number]> = {
      "세 곳 규칙, 같으면 반반": [three((x) => [x.rev, bigOf(x)]), 3],
      "세 곳 규칙, 같으면 큰 후수": [three((x) => [bigOf(x)]), 4],
      "세 곳 규칙, 같으면 역끝내기": [three((x) => [x.rev]), 2],
      "백의 선수 자리를 후수로 친 셈": [
        ({ spots }) => bestSpots(spots, REVERSE_AS_GOTE),
        4,
      ],
      역끝내기부터: [({ rev }) => [rev], 2],
      "가장 큰 후수": [gotes, 4],
      "가장 큰 곳": [({ spots }) => largest(spots.map((s) => s.size)), 4],
      "가장 큰 후수가 여럿이면 역끝내기": [
        (x) => (gotes(x).length > 1 ? [x.rev] : gotes(x)),
        4,
      ],
    };
    expect(
      Object.fromEntries(
        Object.entries(picks).map(([k, [pick]]) => [k, rate(pick) * 6]),
      ),
    ).toEqual(
      Object.fromEntries(Object.entries(picks).map(([k, [, n]]) => [k, n])),
    );
  });

  it("셋째 후수의 크기가 답을 가르는 문제가 둘이다(세 곳 규칙만 알면 역끝내기부터 두어 틀린다)", () => {
    const only = all.filter(
      ({ story: s }) =>
        s.rev.size + s.second.size > s.big.size && s.bigSum > s.revSum,
    );
    expect(only).toHaveLength(2);
  });

  it("같은 이름 자리나 곳의 빈 점 수로는 3분의 2를 맞히지 못한다", () => {
    const picks: Record<string, Pick> = {
      "빈 점이 가장 많은 곳": ({ spots }) =>
        largest(spots.map((s) => s.spot.length)),
      "빈 점이 가장 적은 곳": ({ spots }) =>
        largest(spots.map((s) => -s.spot.length)),
    };
    for (const i of [0, 1, 2, 3]) picks[`${"ABCD"[i]}`] = () => [i];
    for (const [k, pick] of Object.entries(picks))
      expect(rate(pick), k).toBeLessThan(2 / 3);
  });

  // 여섯 판 모두 가장 큰 후수가 8점이고, 역끝내기부터인 두 판의 크기가 같아(6/8·6·2) 이름 붙은 예외가 남는다.
  // 크기를 넓힌 판을 걸러 봤지만 조건을 모두 지키는 판을 찾지 못해 그대로 둔다(걸러 본 수는 docs/map.json 바둑 next)
  it("한 크기나 두 크기의 합·차이가 얼마 이상이거나 얼마와 같으면 역끝내기라고 외운 풀이는, 문턱을 답에 맞춰도 이름 붙은 예외 말고는 넷까지만 맞힌다", () => {
    const names = ["역끝내기", "첫째 후수", "둘째 후수", "셋째 후수"];
    const sizes = all.map(({ story: s }) =>
      [s.rev, s.big, s.second, s.third].map((x) => x.size),
    );
    const values: [string, number[]][] = names.flatMap((a, i) => [
      [a, sizes.map((v) => v[i] as number)] as [string, number[]],
      ...names
        .slice(i + 1)
        .flatMap((b, j) =>
          [1, -1].map((sign): [string, number[]] => [
            `${a} ${sign > 0 ? "+" : "−"} ${b}`,
            sizes.map(
              (v) => (v[i] as number) + sign * (v[i + 1 + j] as number),
            ),
          ]),
        ),
    ]);
    const most = values.map(([k, xs]) => {
      const hits = xs.flatMap((cut) =>
        [
          (x: number) => x >= cut,
          (x: number) => x > cut,
          (x: number) => x === cut,
        ].flatMap((says) => {
          const hit = all.filter(
            ({ right, rev }, i) => says(xs[i] as number) === (right === rev),
          ).length;
          return [hit, all.length - hit];
        }),
      );
      return [k, Math.max(...hits)] as const;
    });
    expect(Object.fromEntries(most.filter(([, n]) => n > 4))).toEqual({
      "역끝내기 + 둘째 후수": 6,
      "역끝내기 − 둘째 후수": 6,
      "역끝내기 − 셋째 후수": 5,
      "둘째 후수 − 셋째 후수": 5,
    });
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
    "%s: 정답 곳의 다른 자리에 두면 곳은 맞다고 알리고, 다른 곳이면 알리지 않는다",
    (_id, p) => {
      const answer = solutionOf(p);
      const told = spotsOf(p).map((spot) =>
        spot
          .filter((at) => at !== answer)
          .map((at) => rightSpotWrong(p, at) !== null),
      );
      expect(told).toEqual(
        spotsOf(p).map((spot) =>
          spot.filter((at) => at !== answer).map(() => spot.includes(answer)),
        ),
      );
      expect(rightSpotWrong(p, answer)).toBeNull();
      const right = spotsOf(p).find((s) => s.includes(answer)) ?? [];
      const near = right.find((at) => at !== answer) as number;
      expect(rightSpotWrong(p, near)?.text).toBe(
        `${fourReverseStory(p).best.label}를 고른 것은 맞지만, 이 점에 두면 정답보다 흑이 손해예요.`,
      );
      // 힌트가 가리키는 글자가 정답 점에 놓인다
      expect(rightSpotWrong(p, near)?.hint).toBe(
        `${fourReverseStory(p).best.label}라고 적힌 점에 둬 봐요.`,
      );
      expect(spotMoveOf(puzzleState(p).board, right)).toBe(answer);
    },
  );

  it.each(rows)(
    "%s: 가장 큰 후수에 걸린 돌은 해설이 적은 그 돌뿐이고(먼저 두는 편에 따라 잡히거나 산다), 점수 차는 그 크기만큼 다르다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const { big } = fourReverseStory(p);
      /** `first`가 먼저 두어 가장 좋게 끝난 판마다 사라진 처음 돌과 점수 차. 값이 같은 수는 모두 따라간다 */
      const ends = (first: 1 | 2) => {
        const reader = endgameReader(board, big.spot);
        const out = new Set<string>();
        const go = (now: Board, turn: 1 | 2, passes: number) => {
          const next = turn === 1 ? 2 : 1;
          if (passes === 2) {
            const gone = board.flatMap((c, q) =>
              c && now[q] !== c ? [`${c === 1 ? "흑" : "백"}${name(q)}`] : [],
            );
            const score = areaScore(now);
            out.add(`${gone.join("·")} ${score.black - score.white}`);
            return;
          }
          for (const at of reader.choose(now, turn, passes > 0).best) {
            const placed = at === null ? null : tryPlace(now, at, turn);
            if (placed?.ok) go(placed.board, next, 0);
            else go(now, next, passes + 1);
          }
        };
        go(board, first, 0);
        return [...out];
      };
      const line = explainSolved(p, board, solutionOf(p), 1)[2] ?? "";
      const [, turned, size, color, stones, fate] =
        /가장 큰 후수 [A-D]는 주인이 바뀌는 자리가 ([A-J\d·]+) \S+ 곳이라 2점씩 (\d+)점이에요\. 흑이 먼저 두면 ([흑백]) ([A-J\d·]+) \S+ 점[을이] (잡고|살고),/.exec(
          line,
        ) ?? [];
      // 주인이 바뀌는 자리는 하나가 2점이고, 걸린 돌은 모두 그 자리에 든다
      const places = (turned ?? "").split("·");
      expect(places.length * 2).toBe(Number(size));
      expect(places).toEqual(expect.arrayContaining((stones ?? "").split("·")));
      expect(fate).toBe(color === "백" ? "잡고" : "살고");
      expect(line).toMatch(
        color === "백"
          ? /, 백이 먼저 두면 그 \S+ 점이 살아요\.$/
          : /, 백이 먼저 두면 그 \S+ 점이 잡혀요\.$/,
      );
      const said = (stones ?? "")
        .split("·")
        .map((s) => `${color}${s}`)
        .join("·");
      const { black, white } = {
        black: ends(1)[0]?.split(" ") ?? [],
        white: ends(2)[0]?.split(" ") ?? [],
      };
      expect(ends(1)).toHaveLength(1);
      expect(ends(2)).toHaveLength(1);
      expect([black[0], white[0]]).toEqual(
        color === "백" ? [said, ""] : ["", said],
      );
      expect(Number(black[1]) - Number(white[1])).toBe(Number(size));
      expect(Number(size)).toBe(big.size);
    },
  );

  it.each(rows)(
    "%s: 해설이 적은 곳마다의 합은 거기부터 둘 때 흑이 먼저 두는 곳의 크기 합이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const lines = explainSolved(p, board, solutionOf(p), 1);
      expect(lines).toHaveLength(6);
      const { spots, best, rev, big, revSum, bigSum } = fourReverseStory(p);
      const total = spots.reduce((n, s) => n + s.size, 0);
      // 셈 값은 흑이 먼저 둔 곳의 합에서 백이 먼저 둔 곳의 합을 뺀 것이다
      const sums = firstValues(spots).map((v) => (total + v) / 2);
      const topSum = Math.max(revSum, bigSum);
      const said = [
        ...(lines[5] ?? "").matchAll(
          /([A-D·]+)부터 두면 (?:합이 )?(\d+)점이라 (?:흑이 )?(\d+)점 손해/g,
        ),
      ].flatMap((m) => {
        // 그곳부터 둘 때의 합과 손해를 더하면 정답의 합이다
        expect(Number(m[2]) + Number(m[3])).toBe(topSum);
        return (m[1] as string)
          .split("·")
          .map((label) => [label, Number(m[2])]);
      });
      // 정답이 아닌 가장 큰 후수의 손해는 그곳의 셈 바로 뒤에 말한다
      const own = (lines[5] ?? "").match(
        / = (\d+)점이에요\. 흑이 (\d+)점 손해예요\./,
      );
      expect(own !== null).toBe(best === rev);
      if (own) {
        said.push([big.label, Number(own[1])]);
        expect(Number(own[1]) + Number(own[2])).toBe(topSum);
      }
      said.push([best.label, best === rev ? revSum : bigSum]);
      const real = Object.fromEntries(spots.map((s, i) => [s.label, sums[i]]));
      expect(Object.fromEntries(said)).toEqual(real);
      // 맨 앞 결론이 견주는 두 곳의 합도 같은 값이고, 정답 쪽이 먼저다
      const front = [
        ...(lines[0] ?? "").matchAll(
          /([A-D])\(\S+\)부터 [둘막을]+ 때 (\d+)점/g,
        ),
      ].map((m) => [m[1], Number(m[2])]);
      expect(front).toEqual(
        [best, best === rev ? big : rev].map((s) => [s.label, real[s.label]]),
      );
    },
  );
});
