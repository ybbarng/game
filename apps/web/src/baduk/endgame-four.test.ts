// 네 곳 끝내기(docs/25 7절): 네 곳 안에서 끝까지 읽어 정답이 하나뿐이고, 「양선수 → 흑의 선수 → 큰 후수」 차례와 같은지,
// 판 모양(누구 것도 아닌 빈 점은 네 곳에만, 처음 판에 단수인 돌 없음)과 화면 판정 흐름을 엔진으로 본다.
import {
  areaOwners,
  groupOf,
  pointName,
  solveEndgame,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { koFree } from "./ko-free";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  defenseFor,
  endgameArea,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";
import { endgameSpots, explainSolved } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

const set = (BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-four")?.puzzles ??
  []) as Endgame[];
const rows = set.map((p) => [p.id, p] as const);
const name = (at: number) => pointName(at, PUZZLE_SIZE);

describe("네 곳 끝내기: 판 모양", () => {
  it("문제가 여섯 개이고, 정답 둘레 모양이 판 대칭으로도 모두 다르며, 양선수부터·선수부터인 판이 둘 이상씩 섞였다", () => {
    expect(set).toHaveLength(6);
    const keys = set.map((p) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p)),
    );
    expect(new Set(keys).size).toBe(set.length);
    const kinds = set.map((p) => {
      const mine = endgameSpots(p).find((s) => s.spot.includes(solutionOf(p)));
      return mine?.blackSente && mine.whiteSente
        ? "double"
        : mine?.blackSente
          ? "sente"
          : "gote";
    });
    expect(kinds.filter((k) => k === "double").length).toBeGreaterThanOrEqual(
      2,
    );
    expect(kinds.filter((k) => k === "sente").length).toBeGreaterThanOrEqual(2);
  });

  it.each(rows)(
    "%s: 누구 것도 아닌 빈 점은 네 곳에만 있고, 흑 땅·백 땅이 따로 있으며, 처음 판에 단수인 돌이 없다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const owners = areaOwners(board);
      const neutral = board
        .map((c, i) => (c === 0 && owners[i] === 0 ? i : -1))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      const spots = spotsOf(p);
      expect(spots).toHaveLength(4);
      expect(neutral).toEqual(spots.flat().sort((a, b) => a - b));
      expect(owners.filter((o) => o === 1).length).toBeGreaterThan(9);
      expect(owners.filter((o) => o === 2).length).toBeGreaterThan(9);
      for (let q = 0; q < board.length; q++)
        if (board[q])
          expect(groupOf(board, q).liberties.length).toBeGreaterThan(1);
    },
  );

  it.each(rows)(
    "%s: 흑의 가장 좋은 첫 수는 정답 하나뿐이고, 양선수 → 흑의 선수 → 큰 후수 차례로 고른 곳과 같다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(
        solveEndgame(board, endgameArea(p), 1).best.map((m) =>
          m === null ? null : name(m),
        ),
      ).toEqual([p.solution]);
      const spots = endgameSpots(p);
      const double = spots.filter((s) => s.blackSente && s.whiteSente);
      const sente = spots.filter((s) => s.blackSente && !s.whiteSente);
      const pick =
        double.length > 0
          ? double
          : sente.length > 0
            ? sente
            : [...spots].sort((a, b) => b.size - a.size).slice(0, 1);
      expect(pick).toHaveLength(1);
      expect(pick[0]?.spot).toContain(solutionOf(p));
      // 선수가 없는 판은 백의 선수 자리도 없다(역끝내기 셈이 끼지 않는다)
      if (double.length + sente.length === 0)
        expect(spots.some((s) => s.whiteSente)).toBe(false);
    },
  );

  it.each(rows)(
    "%s: 흑이 선수(양선수)를 두면 백의 가장 좋은 수는 모두 단수가 된 돌을 잇는 자리다(해설의 「백이 받은 뒤 다시 흑 차례」)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const mine = endgameSpots(p).find((s) => s.spot.includes(solutionOf(p)));
      if (!mine?.blackSente) return;
      const placed = tryPlace(board, solutionOf(p), 1);
      if (!placed.ok) throw new Error(placed.error);
      const best = solveEndgame(placed.board, endgameArea(p), 2).best;
      expect(best.length).toBeGreaterThan(0);
      for (const m of best) expect(mine.mine.replies).toContain(m);
    },
  );

  it.each(rows)(
    "%s: 곳마다 그 안에서 어떤 차례로 두어도 패 모양이 생기지 않는다",
    (_id, p) => {
      const { board } = puzzleState(p);
      for (const spot of spotsOf(p)) expect(koFree(board, spot)).toBe(true);
    },
  );
});

describe("네 곳 끝내기: 화면 판정", () => {
  it.each(rows)(
    "%s: 정답을 두고 백이 받은 뒤 흑의 가장 좋은 수를 두면 풀리고 해설이 나온다. 다른 첫 수는 틀린 것이다",
    (_id, p) => {
      let state = puzzleState(p);
      const wrong = spotsOf(p)
        .flat()
        .find((at) => at !== solutionOf(p)) as number;
      expect(judgeMove(p, state, wrong, 0)).toBe("wrong");
      expect(judgeMove(p, state, solutionOf(p), 0)).toBe("next");
      const mine = step(state, 0, { type: "place", at: solutionOf(p) });
      if (!mine.ok) throw new Error(mine.error);
      const theirs = step(mine.state, 1, defenseFor(p, mine.state, 0));
      if (!theirs.ok) throw new Error(theirs.error);
      state = theirs.state;
      const next = solveEndgame(state.board, endgameArea(p), 1).best.find(
        (m) => m !== null,
      );
      if (next === undefined || next === null) throw new Error("둘 곳이 없다");
      expect(judgeMove(p, state, next, 1)).toBe("solved");
      expect(explainSolved(p, state.board, next, 2).length).toBeGreaterThan(2);
    },
  );
});
