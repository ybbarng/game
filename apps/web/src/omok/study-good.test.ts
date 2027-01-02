// 「좋은 수 고르기」 묶음: 고르기 문제의 정답이 뜻(reason)에 맞는 자리 전부인지, 먼저 이기기 문제에 백의 위협이 있는지 엔진으로 본다.
import {
  blockFor,
  type Cell,
  fivePoints,
  fourMoves,
  indexOf,
  legalMoves,
  pointAt,
  pointName,
  type Stone,
  threatWinFirstMoves,
  winningFirstMoves,
  winsByFours,
  xyOf,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { PICK_WRONG, pickHint } from "./pick-words";
import { OMOK_PUZZLE_SETS, type OmokPuzzle } from "./puzzles";
import {
  blockingMoves,
  blocksThree,
  buildsThree,
  explainSolved,
  judgeMove,
  puzzleState,
  variantOf,
} from "./study";
import { OMOK_OPENINGS } from "./tutorial";

type Pick = Extract<OmokPuzzle, { kind: "pick" }>;

const good = OMOK_PUZZLE_SETS.find((s) => s.id === "good")?.puzzles ?? [];
const picks = good.filter((p): p is Pick => p.kind === "pick");
const rows = <T extends { id: string }>(ps: T[]) =>
  ps.map((p) => [p.id, p] as const);
const sorted = (ps: string[]) => [...ps].sort();

/** H8을 가운데로 판을 돌리고 뒤집는 여덟 방향(화면 좌표, 위가 +) */
const SYMMETRIES: ((x: number, y: number) => [number, number])[] = [
  (x, y) => [x, y],
  (x, y) => [-y, x],
  (x, y) => [-x, -y],
  (x, y) => [y, -x],
  (x, y) => [-x, y],
  (x, y) => [x, -y],
  (x, y) => [y, x],
  (x, y) => [-y, -x],
];
const off = (name: string) => {
  const [x, y] = xyOf(pointAt(name));
  return [x - 7, 7 - y] as const;
};
const nameOf = ([x, y]: [number, number]) =>
  `${String.fromCharCode(65 + 7 + x)}${8 + y}`;

describe("좋은 수 고르기 묶음", () => {
  it("초반 넷, 막으며 키우기 셋, 먼저 이기기 셋, 물음은 같지만 막아야 하는 판 하나", () => {
    expect(good).toHaveLength(11);
    const stops = picks.filter((p) => p.reason === "stop");
    expect(stops).toHaveLength(1);
    const races = good.filter((p) => p.kind === "attack");
    expect(new Set([...stops, ...races].map((p) => p.goal)).size).toBe(1);
    expect(picks.filter((p) => p.reason === "opening")).toHaveLength(4);
    expect(picks.filter((p) => p.reason === "build")).toHaveLength(3);
    expect(
      good.filter((p) => p.kind === "attack" && p.race === true),
    ).toHaveLength(3);
  });

  it.each(rows(picks.filter((p) => p.reason === "opening")))(
    "%s: 정답은 이 백 자리에서의 화월(직접)·포월(간접) 두 자리를 판을 돌려 맞춘 것이다",
    (_id, p) => {
      expect(p.black).toEqual(["H8"]);
      const white = p.white[0] as string;
      const [wx, wy] = off(white);
      const direct = wx === 0 || wy === 0;
      // 출처 기준 방향: 직접은 백 H9, 간접은 백 I9. 맞은편 대칭 자리까지 둘
      const base = direct
        ? { white: OMOK_OPENINGS.kagetsu.white, thirds: ["I9", "G9"] }
        : { white: OMOK_OPENINGS.hogetsu.white, thirds: ["I7", "G9"] };
      expect(base.thirds).toContain(
        direct ? OMOK_OPENINGS.kagetsu.third : OMOK_OPENINGS.hogetsu.third,
      );
      const [bx, by] = off(base.white);
      const turn = SYMMETRIES.find((f) => {
        const [x, y] = f(bx, by);
        return x === wx && y === wy;
      });
      if (!turn) throw new Error("백 자리가 붙지 않았다");
      const expected = base.thirds.map((t) => nameOf(turn(...off(t))));
      expect(sorted([...p.answers])).toEqual(sorted(expected));
      const board = puzzleState(p).board;
      for (const a of p.answers)
        expect(legalMoves(board, 1, variantOf(p))).toContain(pointAt(a));
    },
  );

  it.each(rows(picks.filter((p) => p.reason === "build")))(
    "%s: 백에게 열린 셋이 있고 흑은 몰아 이길 길이 없으며, 막으면서 흑 셋도 생기는 자리는 정답뿐이다(막는 자리는 둘 이상)",
    (_id, p) => {
      const board = puzzleState(p).board;
      const v = variantOf(p);
      expect(winningFirstMoves(board, 2, v, 2).length).toBeGreaterThan(0);
      expect(winningFirstMoves(board, 1, v, 4)).toEqual([]);
      const blocking = blockingMoves(board, v);
      const best = blocking.filter((at) => buildsThree(board, at, v));
      expect(best.map(pointName)).toEqual([...p.answers]);
      expect(blocking.length).toBeGreaterThanOrEqual(2);
    },
  );

  describe.each(rows(picks.filter((p) => p.reason === "stop")))(
    "막아야 하는 판 %s",
    (_id, p) => {
      const board = puzzleState(p).board;
      const v = variantOf(p);
      const put = (b: readonly Cell[], at: number, stone: Stone) =>
        b.map((c, i): Cell => (i === at ? stone : c));
      const answers = p.answers.map(pointAt);
      /** 백이 다음 수에 다섯 자리를 둘 이상 만드는 수 */
      const doubles = (b: readonly Cell[]) =>
        fourMoves(b, 2, v).filter(
          (at) => fivePoints(put(b, at, 2), 2, v).length > 1,
        );

      it("흑은 넷으로 여러 번 몰 수 있지만 끝까지 몰아도, 열린 셋까지 써서 다섯 번 안에도 이기지 못한다", () => {
        expect(fourMoves(board, 1, v).length).toBeGreaterThan(1);
        expect(winsByFours(board, 1, v, 20)).toBe(false);
        expect(threatWinFirstMoves(board, 1, v, 5)).toEqual([]);
      });

      it("정답은 백 셋의 두 끝이고, 둘 가운데 어디를 막아도 백은 다섯 자리를 두 곳 만들지 못한다", () => {
        expect(doubles(board)).toEqual(answers);
        const [a, b] = answers.map(xyOf) as [
          [number, number],
          [number, number],
        ];
        const between = [1, 2, 3].map(
          (k) =>
            board[
              indexOf(
                a[0] + ((b[0] - a[0]) * k) / 4,
                a[1] + ((b[1] - a[1]) * k) / 4,
              )
            ],
        );
        expect(between).toEqual([2, 2, 2]);
        for (const at of answers) {
          const after = put(board, at, 1);
          expect(doubles(after), pointName(at)).toEqual([]);
          expect(winsByFours(after, 2, v, 20), pointName(at)).toBe(false);
        }
      });

      it("다른 수는 백 셋을 막지 못한다: 넷을 두어도 백이 막고 나면 그 셋이 그대로다", () => {
        const fours = fourMoves(board, 1, v);
        const others = legalMoves(board, 1, v).filter(
          (at) => !answers.includes(at),
        );
        for (const at of others) {
          const after = put(board, at, 1);
          const block = fours.includes(at) ? blockFor(after, 1, v) : null;
          const now = block === null ? after : put(after, block, 2);
          expect(doubles(now).length, pointName(at)).toBeGreaterThan(0);
        }
        expect(PICK_WRONG.stop).toBe(
          "그 수로는 이기지도, 백의 열린 셋을 막지도 못해요.",
        );
        expect(pickHint(p)).toBe(
          "이 판에는 흑이 넷으로 몰아 이기는 길이 없어요. 백 돌 셋이 나란하고 양쪽 끝이 빈 줄을 찾아 막아요.",
        );
      });

      it("백 돌 셋이 나란하고 양쪽 끝이 빈 줄은 판에 하나뿐이고, 그 두 끝이 정답이다", () => {
        const at = (x: number, y: number) =>
          x < 0 || x > 14 || y < 0 || y > 14 ? null : board[indexOf(x, y)];
        const ends: number[][] = [];
        for (let y = 0; y < 15; y++)
          for (let x = 0; x < 15; x++)
            for (const [dx, dy] of [
              [1, 0],
              [0, 1],
              [1, 1],
              [1, -1],
            ] as const) {
              const line = [0, 1, 2, 3, 4].map((k) =>
                at(x + k * dx, y + k * dy),
              );
              if (line.join() === "0,2,2,2,0")
                ends.push([indexOf(x, y), indexOf(x + 4 * dx, y + 4 * dy)]);
            }
        expect(ends).toHaveLength(1);
        expect(new Set(ends[0])).toEqual(new Set(answers));
      });

      it("넷을 어떤 차례로 몰아도 백이 짝을 막으면 그것으로 끝이고, 새로 넷을 만들 자리는 생기지 않는다", () => {
        const first = fourMoves(board, 1, v);
        let lines = 0;
        const drive = (b: readonly Cell[], left: readonly number[]) => {
          const fours = fourMoves(b, 1, v);
          expect(new Set(fours)).toEqual(new Set(left));
          if (fours.length === 0) lines++;
          for (const at of fours) {
            const four = put(b, at, 1);
            expect(fivePoints(four, 1, v)).toHaveLength(1);
            const block = blockFor(four, 1, v) as number;
            expect(left).toContain(block);
            const next = put(four, block, 2);
            // 백이 막으면서 넷이 되지도 않아 흑의 차례가 이어진다
            expect(fivePoints(next, 2, v)).toEqual([]);
            drive(
              next,
              left.filter((x) => x !== at && x !== block),
            );
          }
        };
        drive(board, first);
        // 세 짝의 차례 6가지 × 짝마다 어느 쪽에 두나 8가지
        expect(lines).toBe(48);
      });

      it("해설은 흑이 넷을 만들 짝, 백이 노리는 두 자리, 막을 자리를 말한다", () => {
        expect(explainSolved(p)).toEqual([
          "흑은 D14·E13, J12·I11, B8·C8에서 넷을 만들 수 있어요. 하지만 한쪽에 두면 백이 그 짝을 막고, 그 뒤로 새로 넷을 만들 자리가 생기지 않아요.",
          "이렇게 넷으로 몰아 이길 길이 없으면 백의 열린 셋부터 막아요.",
          "그냥 두면 백이 I10·E6 가운데 한 곳에 두어 다섯이 되는 자리를 두 곳 만들어요. 흑은 한 곳만 막을 수 있어요.",
          "I10 또는 E6: 열린 셋의 한쪽 끝을 막아요. 백이 다음에 넷을 만들어도 다섯이 되는 자리가 한 곳뿐이라 흑이 막을 수 있어요.",
        ]);
      });
    },
  );

  it("좁혀 찾은 막는 자리(blockingMoves)는 둘 수 있는 모든 빈칸을 다 해 본 것과 같다", () => {
    const p = picks.find((q) => q.reason === "build");
    if (!p) throw new Error("막으며 키우기 문제가 없다");
    const board = puzzleState(p).board;
    const v = variantOf(p);
    const all = legalMoves(board, 1, v).filter((at) =>
      blocksThree(board, at, v),
    );
    expect(blockingMoves(board, v)).toEqual(all);
  });

  it.each(rows(good.filter((p) => p.kind === "attack")))(
    "%s: 백에게 막을 수 없는 넷을 만드는 수가 있다(흑이 그래도 먼저 이기는 것은 공격 문제 시험이 본다)",
    (_id, p) => {
      const board = puzzleState(p).board;
      expect(
        winningFirstMoves(board, 2, variantOf(p), 2).length,
      ).toBeGreaterThan(0);
    },
  );

  it.each(rows(picks))(
    "%s: 정답이면 푼 것, 다른 빈칸이면 틀린 것, 해설이 있다",
    (_id, p) => {
      const board = puzzleState(p).board;
      for (const a of p.answers)
        expect(judgeMove(p, board, pointAt(a), 0)).toBe("solved");
      const wrong = board.findIndex(
        (c, at) => c === 0 && !p.answers.map(pointAt).includes(at),
      );
      expect(judgeMove(p, board, wrong, 0)).toBe("wrong");
      expect(explainSolved(p).length).toBeGreaterThan(0);
    },
  );
});
