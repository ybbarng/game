// 끝내기 문제(큰 끝내기부터·선수 끝내기부터, docs/23 바둑): 두 곳 안에서 끝까지 읽어 정답·크기·선수가 맞는지 엔진으로 본다.
import {
  areaOwners,
  type BadukState,
  type Board,
  groupOf,
  pointName,
  solveEndgame,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { topic } from "@/lib/josa";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  defenseFor,
  endgameArea,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotMoveOf,
  spotSizesOf,
  spotsOf,
} from "./study";
import { explainSolved, stakeOf, turnedPoints } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

const setOf = (id: string) =>
  (BADUK_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []) as Endgame[];
const bigger = setOf("endgame-bigger");
const sente = setOf("endgame-sente");
const rows = (ps: Endgame[]) => ps.map((p) => [p.id, p] as const);
const name = (at: number) => pointName(at, PUZZLE_SIZE);

function play(state: BadukState, at: number): BadukState {
  const seat = state.toPlay === 1 ? 0 : 1;
  const result = step(state, seat, { type: "place", at });
  if (!result.ok) throw new Error(`${name(at)}: ${result.error}`);
  return result.state;
}

/** 백 무리 가운데 단수인 돌 수 */
function whiteInAtari(board: Board): number {
  let n = 0;
  for (let p = 0; p < board.length; p++)
    if (board[p] === 2 && groupOf(board, p).liberties.length === 1) n++;
  return n;
}

/** 이 자리가 들어 있는 곳의 번호(0·1) */
const spotIndex = (p: Endgame, at: number) =>
  spotsOf(p)[0].includes(at) ? 0 : 1;

describe.each([
  ["큰 끝내기부터", bigger],
  ["선수 끝내기부터", sente],
] as const)("%s: 판 모양", (_title, set) => {
  it("묶음에 문제가 다섯 개 이상이다", () => {
    expect(set.length).toBeGreaterThanOrEqual(5);
  });

  it.each(rows(set))(
    "%s: 누구 것도 아닌 빈 점은 두 곳에만 있고, 흑 땅·백 땅이 따로 있으며, 단수인 돌은 그 활로가 두 곳 안에 있다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const owners = areaOwners(board);
      const neutral = board
        .map((c, i) => (c === 0 && owners[i] === 0 ? i : -1))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      const [a, b] = spotsOf(p);
      expect(a.length).toBeGreaterThan(0);
      expect(b.length).toBeGreaterThan(0);
      expect(neutral).toEqual([...a, ...b].sort((x, y) => x - y));
      expect(owners.filter((o) => o === 1).length).toBeGreaterThan(9);
      expect(owners.filter((o) => o === 2).length).toBeGreaterThan(9);
      for (let q = 0; q < board.length; q++) {
        if (!board[q]) continue;
        const libs = groupOf(board, q).liberties;
        expect(libs.length).toBeGreaterThan(0);
        if (libs.length === 1) expect([...a, ...b]).toContain(libs[0]);
      }
    },
  );

  it.each(rows(set))(
    "%s: 두 곳 안에서 끝까지 읽으면 흑의 가장 좋은 첫 수는 정답 하나뿐이고, 그림의 A·B 가운데 하나다",
    (_id, p) => {
      const state = puzzleState(p);
      const best = solveEndgame(state.board, endgameArea(p, state), 1).best;
      expect(best.map((m) => (m === null ? "쉬기" : name(m)))).toEqual([
        p.solution,
      ]);
      const marks = spotsOf(p).map((s) => spotMoveOf(state.board, s));
      expect(marks).toContain(solutionOf(p));
    },
  );
});

/** `side`가 `at`에 두면 상대 돌을 따내는지 */
const takes = (board: Board, at: number, side: 1 | 2) => {
  const placed = tryPlace(board, at, side);
  return placed.ok && placed.captured.length > 0;
};
/** 가장 가까운 판 끝 줄까지 몇 줄인지(끝 줄이면 0) */
const inward = (at: number) => {
  const [x, y] = [at % PUZZLE_SIZE, Math.floor(at / PUZZLE_SIZE)];
  return Math.min(x, y, PUZZLE_SIZE - 1 - x, PUZZLE_SIZE - 1 - y);
};
const empties = (board: Board, spot: readonly number[]) =>
  spot.filter((at) => board[at] === 0).length;

/** 크기도 선수도 세지 않고 두 곳의 겉모습만 보는 요령. 값이 큰 곳에 두고, 같으면 둘 가운데 하나를 찍는다 */
const LOOKS: Record<
  string,
  (board: Board, at: number, spot: readonly number[]) => number
> = {
  "백 돌을 따내는 곳": (b, at) => Number(takes(b, at, 1)),
  "단수인 돌이 걸린 곳": (b, at) => Number(takes(b, at, 1) || takes(b, at, 2)),
  "빈 점이 많은 곳": (b, _at, spot) => empties(b, spot),
  "빈 점이 적은 곳": (b, _at, spot) => -empties(b, spot),
  "위쪽 곳": (_b, at) => -Math.floor(at / PUZZLE_SIZE),
  "아래쪽 곳": (_b, at) => Math.floor(at / PUZZLE_SIZE),
  "왼쪽 곳": (_b, at) => -(at % PUZZLE_SIZE),
  "오른쪽 곳": (_b, at) => at % PUZZLE_SIZE,
  "가장자리에 가까운 곳": (_b, at) => -inward(at),
  "가장자리에서 먼 곳": (_b, at) => inward(at),
  "맨 끝 줄에 있는 곳": (_b, at) => Number(inward(at) === 0),
  "맨 끝 줄이 아닌 곳": (_b, at) => Number(inward(at) > 0),
  // 돌 하나가 2점이라 크기를 세는 일과 겹치지만, 빈 점까지 세지 않아도 풀리는지 본다
  "걸린 돌이 많은 곳": (b, _at, spot) => stakeOf(b, spot)?.stones.length ?? 0,
  // 위의 짝: 걸린 돌은 세지 않고 먼저 둔 쪽이 차지하는 빈 점만 센다
  "주인이 바뀌는 빈 점이 많은 곳": (b, _at, spot) =>
    empties(b, turnedPoints(b, spot)),
};

const lookHits = (
  set: readonly Endgame[],
  look: (board: Board, at: number, spot: readonly number[]) => number,
) =>
  set.reduce((sum, p) => {
    const { board } = puzzleState(p);
    const spots = spotsOf(p).map((spot) => {
      const at = spotMoveOf(board, spot);
      return { at, value: look(board, at, spot) };
    });
    const best = Math.max(...spots.map((s) => s.value));
    const picks = spots.filter((s) => s.value === best).map((s) => s.at);
    return sum + (picks.includes(solutionOf(p)) ? 1 / picks.length : 0);
  }, 0);

/**
 * 앞 문제의 정답만 보고 고르는 요령이 맞히는 수. 첫 문제는 볼 앞 문제가 없어 반으로 센다.
 * 값이 큰 곳에 두고, 같으면 둘 가운데 하나를 찍는다
 */
const PREVIOUS: Record<
  string,
  (at: number, label: number, before: { at: number; label: number }) => number
> = {
  "앞 문제와 같은 글자": (_at, label, before) => Number(label === before.label),
  "앞 문제와 다른 글자": (_at, label, before) => Number(label !== before.label),
  "앞 정답에 가까운 곳": (at, _label, before) => -stepsApart(at, before.at),
  "앞 정답에서 먼 곳": (at, _label, before) => stepsApart(at, before.at),
};
/** 두 자리 사이를 줄을 따라 걷는 칸 수 */
const stepsApart = (a: number, b: number) =>
  Math.abs((a % PUZZLE_SIZE) - (b % PUZZLE_SIZE)) +
  Math.abs(Math.floor(a / PUZZLE_SIZE) - Math.floor(b / PUZZLE_SIZE));

const previousHits = (
  set: readonly Endgame[],
  look: (typeof PREVIOUS)[string],
) =>
  set.reduce((sum, p, i) => {
    const last = set[i - 1];
    if (!last) return sum + 1 / 2;
    const before = {
      at: solutionOf(last),
      label: spotIndex(last, solutionOf(last)),
    };
    const { board } = puzzleState(p);
    const values = spotsOf(p).map((spot, label) =>
      look(spotMoveOf(board, spot), label, before),
    );
    const mine = values[spotIndex(p, solutionOf(p))] as number;
    const other = values[1 - spotIndex(p, solutionOf(p))] as number;
    return sum + (mine > other ? 1 : mine === other ? 1 / 2 : 0);
  }, 0);

/** 이름 붙은 예외: 문제의 3분의 2 넘게 맞히는 요령과 맞히는 수. 판을 바꿔 없앤다(docs/map.json 「바둑 수 배우기」 남은 일) */
const BIGGER_LOOKS: Record<string, number> = {
  "걸린 돌이 많은 곳": 4.5,
  "주인이 바뀌는 빈 점이 많은 곳": 3.5,
};
const SENTE_LOOKS: Record<string, number> = {};

describe.each([
  ["큰 끝내기부터", bigger, BIGGER_LOOKS],
  ["선수 끝내기부터", sente, SENTE_LOOKS],
] as const)("%s: 겉모습만 보는 요령", (_title, set, exceptions) => {
  it("3분의 2 넘게 맞히는 요령은 이름 붙은 예외뿐이고, 기준 안으로 들어오면 예외를 지운다", () => {
    const over = [
      ...Object.entries(LOOKS).map(
        ([look, value]) => [look, lookHits(set, value)] as const,
      ),
      ...Object.entries(PREVIOUS).map(
        ([look, value]) => [look, previousHits(set, value)] as const,
      ),
    ].filter(([, hits]) => hits > (set.length * 2) / 3);
    expect(Object.fromEntries(over)).toEqual(exceptions);
  });
});

describe("큰 끝내기부터", () => {
  it.each(rows(bigger))(
    "%s: 정답 곳이 더 크고, 두어도 백 돌이 새로 단수가 되지 않으며(후수), 작은 곳부터 두면 백이 큰 곳에 둔다",
    (_id, p) => {
      const state = puzzleState(p);
      const sizes = spotSizesOf(p);
      const mine = spotIndex(p, solutionOf(p));
      expect(sizes[mine]).toBeGreaterThan(sizes[1 - mine] as number);
      const after = play(state, solutionOf(p));
      expect(whiteInAtari(after.board)).toBeLessThanOrEqual(
        whiteInAtari(state.board),
      );
      const small = play(
        state,
        spotMoveOf(state.board, spotsOf(p)[1 - mine] as number[]),
      );
      const replies = solveEndgame(small.board, endgameArea(p, small), 2).best;
      expect(
        replies.some(
          (r) => r !== null && (spotsOf(p)[mine] as number[]).includes(r),
        ),
      ).toBe(true);
    },
  );

  it.each(rows(bigger))(
    "%s: 화면 흐름: 정답은 바로 푼 것이고, 작은 곳의 수는 틀린 것이다",
    (_id, p) => {
      const state = puzzleState(p);
      const mine = spotIndex(p, solutionOf(p));
      const small = spotMoveOf(state.board, spotsOf(p)[1 - mine] as number[]);
      expect(judgeMove(p, state, solutionOf(p), 0)).toBe("solved");
      expect(judgeMove(p, state, small, 0)).toBe("wrong");
      const lines = explainSolved(p, state.board, solutionOf(p), 1);
      const sizes = spotSizesOf(p);
      // 첫 문제는 두 곳 크기를 함께 알리고, 뒤 문제는 정답 곳의 크기와 작은 곳의 크기를 차례로 말한다(study-explain.ts)
      if (p === bigger[0])
        expect(lines[0]).toBe(
          `A는 ${sizes[0]}점짜리, B는 ${sizes[1]}점짜리 후수 끝내기예요.`,
        );
      else {
        const mine = sizes[spotIndex(p, solutionOf(p))] as number;
        const other = sizes[1 - spotIndex(p, solutionOf(p))] as number;
        expect(lines.join(" ")).toContain(`${mine}점짜리예요.`);
        // 걸린 돌 수가 같은 문제는 작은 곳만이 아니라 두 곳의 크기를 나란히 말한다
        const last = lines.at(-1) ?? "";
        if (last.startsWith("잡히거나 살아나는 돌은")) {
          const at = (i: number) => topic("AB"[i] as string);
          expect(last).toContain(`이라 ${at(spotIndex(p, solutionOf(p)))} `);
          expect(last).toMatch(
            new RegExp(` ${mine}점, \\S+ ${other}점짜리예요\\.$`),
          );
        } else expect(last).toContain(`= ${other}점짜리라 더 작아요.`);
      }
    },
  );
});

describe("선수 끝내기부터", () => {
  it("선수 자리 둘레 두 칸까지의 모양이 모두 다르다(판 대칭으로 돌린 같은 모양은 하나로 센다)", () => {
    const keys = sente.map((p) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p)),
    );
    expect(new Set(keys).size).toBe(sente.length);
  });

  it.each(rows(sente))(
    "%s: 처음 판에는 단수인 돌이 없다(흑·백 모두)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const inAtari = board.flatMap((c, q) =>
        c && groupOf(board, q).liberties.length === 1 ? [name(q)] : [],
      );
      expect(inAtari).toEqual([]);
    },
  );

  it.each(rows(sente))(
    "%s: 선수 곳은 다른 곳보다 크지 않고, 두면 백 돌이 새로 단수가 되며, 백은 그 돌을 이어 받는다",
    (_id, p) => {
      const state = puzzleState(p);
      const sizes = spotSizesOf(p);
      const mine = spotIndex(p, solutionOf(p));
      expect(sizes[mine]).toBeLessThanOrEqual(sizes[1 - mine] as number);
      const after = play(state, solutionOf(p));
      expect(whiteInAtari(after.board)).toBeGreaterThan(
        whiteInAtari(state.board),
      );
      // 백은 새로 단수가 된 무리의 활로에 이어 받는다(다른 곳에 두지 않는다)
      const libs = new Set<number>();
      for (let q = 0; q < after.board.length; q++)
        if (
          after.board[q] === 2 &&
          groupOf(after.board, q).liberties.length === 1 &&
          groupOf(state.board, q).liberties.length > 1
        )
          libs.add(groupOf(after.board, q).liberties[0] as number);
      const answers = solveEndgame(after.board, endgameArea(p, after), 2).best;
      expect(answers.length).toBeGreaterThan(0);
      for (const a of answers) expect(libs.has(a as number)).toBe(true);
    },
  );

  it.each(rows(sente))(
    "%s: 백이 받지 않고 남은 곳에 두면 흑이 단수인 백 돌을 따낸다",
    (_id, p) => {
      const state = puzzleState(p);
      const mine = spotIndex(p, solutionOf(p));
      const after = play(state, solutionOf(p));
      const elsewhere = play(
        after,
        spotMoveOf(after.board, spotsOf(p)[1 - mine] as number[]),
      );
      const lib = (() => {
        for (let q = 0; q < elsewhere.board.length; q++)
          if (elsewhere.board[q] === 2) {
            const g = groupOf(elsewhere.board, q);
            if (g.liberties.length === 1) return g.liberties[0] as number;
          }
        return null;
      })();
      expect(lib).not.toBeNull();
      const taken = tryPlace(elsewhere.board, lib as number, 1);
      expect(taken.ok && taken.captured.length).toBeGreaterThan(0);
    },
  );

  it.each(rows(sente))(
    "%s: 후수 곳부터 두면 백이 선수 곳에 먼저 둔다",
    (_id, p) => {
      const state = puzzleState(p);
      const mine = spotIndex(p, solutionOf(p));
      const gote = spotMoveOf(state.board, spotsOf(p)[1 - mine] as number[]);
      const after = play(state, gote);
      const replies = solveEndgame(after.board, endgameArea(p, after), 2).best;
      expect(
        replies.some(
          (r) => r !== null && (spotsOf(p)[mine] as number[]).includes(r),
        ),
      ).toBe(true);
    },
  );

  it.each(rows(sente))(
    "%s: 화면 흐름: 선수 → 백 받기 → 남은 곳으로 풀고, 후수 곳부터 두면 틀린 것이다",
    (_id, p) => {
      const state = puzzleState(p);
      const mine = spotIndex(p, solutionOf(p));
      const gote = spotMoveOf(state.board, spotsOf(p)[1 - mine] as number[]);
      expect(judgeMove(p, state, gote, 0)).toBe("wrong");
      expect(judgeMove(p, state, solutionOf(p), 0)).toBe("next");
      const after = play(state, solutionOf(p));
      const reply = defenseFor(p, after, 0);
      if (reply.type !== "place") throw new Error("백이 받지 않았다");
      const answered = play(after, reply.at);
      expect(judgeMove(p, answered, gote, 1)).toBe("solved");
      const lines = explainSolved(p, answered.board, gote, 2);
      expect(lines).toHaveLength(3);
      // 단수가 된 백 돌의 이름과 수는 둔 뒤의 판에서 활로가 하나뿐인 돌을 읽어 견준다. 뒤 문제는 백이 받는 자리까지 짚는다
      const hit = after.board.flatMap((c, q) =>
        c === 2 && groupOf(after.board, q).liberties.length === 1
          ? [name(q)]
          : [],
      );
      const count = ["", "한", "두", "세", "네"][hit.length];
      expect(lines[0]).toContain(
        `백 ${hit.join("·")} ${count} 점이 ${
          p === sente[0]
            ? "단수가 돼요."
            : `단수가 되어 백은 ${name(reply.at)}에 이어야 해요.`
        }`,
      );
      // 후수 곳이 왜 선수가 아닌지: 흑이 먼저 두어도 활로가 하나뿐인 백 돌이 없다. 끊겨서 받아야 하는 수가 아닌지는 endgame-cut.test.ts가 본다
      expect(whiteInAtari(play(state, gote).board)).toBe(0);
      const label = "AB"[1 - mine];
      expect(lines[1]).toContain(
        `두 곳 모두 2점짜리지만, ${topic(`${label}(${name(gote)})`)} 두어도 단수가 되는 백 돌이 없어 백이 받지 않아도 돼요. 그래서 후수예요.`,
      );
    },
  );
});
