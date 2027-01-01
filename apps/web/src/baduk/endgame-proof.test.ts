// 끝내기 정답을 확정하는 도구(endgame-proof-suite.ts)가 맞는지 본다: 작은 판에서 아무것도 기억하지 않는 읽기와 견주고,
// 손으로 센 패 모양과, 틀린 정답을 넣은 판을 본다. 문제마다의 결과는 기록(endgame-checked.json)을 endgame-cut.test.ts가 본다
import {
  areaScore,
  type Board,
  endgameReader,
  groupOf,
  pointAt,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import CHECKED from "./endgame-checked.json";
import { ENDGAMES } from "./endgame-checked-suite";
import { keepsWhole, movesIn, settleMoves } from "./endgame-proof-suite";
import {
  type Endgame,
  type EndgameCheck,
  keepsEdges,
  QUICK_WHOLE,
  READ_WHOLE,
} from "./endgame-settle-suite";
import { endgameArea, PUZZLE_SIZE, puzzleState, solutionOf } from "./study";

const LIMIT = 100_000;
const boardOf = (rows: readonly string[]) =>
  rows.flatMap((row) => [...row].map((c) => ".XO".indexOf(c))) as Board;
/** 5×5 판의 패 하나. 두 편 모두 눈이 둘이고, 남은 곳은 위에서 둘째 줄의 빈 점(7)뿐이다. 흑이 두면 왼쪽 백 한 점을 따낸다 */
const KO = boardOf(["XXOOO", "XO.O.", "XXOOO", ".XXOO", "X.XO."]);

/**
 * 지금까지 나온 판 모양을 모두 금지하고, 읽은 판을 하나도 기억하지 않는 읽기. 작은 판도 돌을 거듭 따내면 끝없이 길어져,
 * 장면 `room`개 안에 끝나지 않으면 null
 */
function readPlainly(start: Board, area: readonly number[], first: Stone) {
  let room = 3000;
  const moves = movesIn(area, Math.sqrt(start.length));
  const read = (
    board: Board,
    turn: Stone,
    passed: boolean,
    past: ReadonlySet<string>,
  ): { at: number | null; score: number }[] => {
    if (--room < 0) throw new RangeError("너무 길다");
    const next: Stone = turn === 1 ? 2 : 1;
    const after = (now: Board, been: ReadonlySet<string>) => {
      const scores = read(now, next, now === board, been).map((c) => c.score);
      return next === 1 ? Math.max(...scores) : Math.min(...scores);
    };
    const plays = moves(board, turn).flatMap((at) => {
      const placed = tryPlace(board, at, turn);
      const look = placed.ok ? placed.board.join("") : "";
      if (!placed.ok || past.has(look)) return [];
      return [{ at, score: after(placed.board, new Set([...past, look])) }];
    });
    const { black, white } = areaScore(board);
    return [
      ...plays,
      { at: null, score: passed ? black - white : after(board, past) },
    ];
  };
  try {
    return read(start, first, false, new Set([start.join("")]));
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** 씨앗으로 만든 4×4 판 가운데 빈 점이 둘이나 셋이고 두 편 돌이 모두 있는 것 */
function smallBoards(count: number): Board[] {
  let seed = 3;
  const pick = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  };
  const out: Board[] = [];
  while (out.length < count) {
    const board = Array.from(
      { length: 16 },
      () => [0, 1, 1, 2, 2][pick(5)],
    ) as Board;
    const empty = board.filter((c) => c === 0).length;
    if (empty < 2 || empty > 3 || !board.includes(1) || !board.includes(2))
      continue;
    if (board.some((c, p) => c && groupOf(board, p).liberties.length === 0))
      continue;
    out.push(board);
  }
  return out;
}

describe("표시된 곳 안에서 첫 수마다의 값을 확정한다", () => {
  it("작은 판에서 확정한 값은 아무것도 기억하지 않는 읽기와 같고, 나머지도 그 값이 두 값 사이에 있다", () => {
    let proven = 0;
    for (const board of smallBoards(60)) {
      const area = board.flatMap((c, p) => (c ? [] : [p]));
      for (const turn of [1, 2] as const) {
        const plain = readPlainly(board, area, turn);
        if (!plain) continue;
        const { rows } = settleMoves(board, area, turn, LIMIT);
        const text = `${board.join("")} ${turn}`;
        expect(rows.map((r) => r.at)).toEqual(plain.map((c) => c.at));
        rows.forEach((r, i) => {
          const score = plain[i]?.score as number;
          if (r.proven) {
            expect(r.low, text).toBe(score);
            expect(r.high, text).toBe(score);
            proven++;
          } else {
            expect(r.low, text).toBeLessThanOrEqual(score);
            expect(r.high, text).toBeGreaterThanOrEqual(score);
          }
        });
      }
    }
    expect(proven).toBeGreaterThan(200);
  });

  it("같은 판이 되풀이될 수 있는 수는 흑이 적어도 얻는 값과 많아야 얻는 값이 갈리고, 확정하지 않는다", () => {
    const board = boardOf(["O..O", "XOOO", "XOXO", "XXX."]);
    expect(settleMoves(board, [1, 2, 15], 1, LIMIT).rows).toEqual([
      { at: 1, low: 2, high: 8, proven: false },
      { at: 2, low: -16, high: -16, proven: true },
      { at: null, low: -16, high: -16, proven: true },
    ]);
  });

  it("둘 수 있는 자리가 엔진 끝내기 읽기와 같다", () => {
    const ids = [...QUICK_WHOLE, "endgame-sente-15"];
    for (const p of ENDGAMES.filter((x) => ids.includes(x.id))) {
      const { board } = puzzleState(p);
      const area = endgameArea(p);
      expect(
        settleMoves(board, area, 1, LIMIT)
          .rows.map((r) => r.at)
          .sort(),
      ).toEqual(
        endgameReader(board, area)
          .choose(board, 1)
          .choices.map((c) => c.at)
          .sort(),
      );
    }
  });

  it("패 하나: 흑이 따내면 백은 바로 되따내지 못해 흑이 13점 대 12점, 쉬면 백이 이어 11점 대 14점이다", () => {
    const { rows, lineFrom } = settleMoves(KO, [7], 1, LIMIT);
    expect(rows).toEqual([
      { at: 7, low: 1, high: 1, proven: true },
      { at: null, low: -3, high: -3, proven: true },
    ]);
    // 따낸 자리는 이미 흑 집이라 더 둘 것이 없다
    expect(lineFrom(7)).toEqual([7]);
  });

  it("수순은 받아들이는 수로만 잇는다. 값이 같은 다른 순서가 있으면 그것을, 없으면 오류를 낸다", () => {
    // 두 편 모두 눈이 둘이고, 가운데 줄에 한 점짜리 빈 점이 셋(3·17·31)이라 어느 차례로 두어도 값이 같다
    const board = boardOf([
      ".XX.OO.",
      "XXXOOOO",
      ".XX.OO.",
      "XXXOOOO",
      "XXX.OOO",
      "XXXOOOO",
      "XXXOOOO",
    ]);
    const { lineFrom } = settleMoves(board, [3, 17, 31], 1, LIMIT);
    expect(lineFrom(3)).toEqual([3, 17, 31]);
    expect(
      lineFrom(3, (_board, mover, at) => mover !== 2 || at !== 17),
    ).toEqual([3, 31, 17]);
    expect(() => lineFrom(3, () => false)).toThrow("수순이 없다");
  });

  it("장면이 상한을 넘으면 답을 내지 않고 멈춘다", () => {
    expect(() => settleMoves(KO, [7], 1, 3)).toThrow("장면이 3개를 넘는다");
  });
});

describe("상대가 판 어디에 두어도 정답이 그 값을 지키는지 본다", () => {
  const whole = ENDGAMES.filter((p) => READ_WHOLE.includes(p.id)).map(
    (p) => [p.id, p] as const,
  );

  type Claim = { best: number; score: number; rest: number };
  /** 지키지 못한 첫 수 */
  const lostOf = (p: Endgame, claim: Claim, limit = LIMIT) => {
    const { board } = puzzleState(p);
    const area = endgameArea(p);
    const { guide } = settleMoves(board, area, 1, LIMIT);
    return keepsWhole(board, area, claim, guide, limit).lost;
  };

  // 판 전체를 끝까지 읽은 값은 판 하나에 몇 초씩 걸려 기록에서 읽는다. 무거운 문제는 걸린 수도 기록에서 읽는다.
  // 판이나 읽는 소스가 바뀌었는데 기록이 옛것이면 endgame-cut.test.ts의 지문 시험이 실패한다
  it.each(whole)(
    "%s: 판 전체를 끝까지 읽은 값으로는 모두 지키고, 정답을 한 점 높이거나 나머지를 한 점 낮추면 그 수가 걸린다. 먼저 볼 수를 알려 주지 않아도 같다",
    (id, p) => {
      const read = (CHECKED.puzzles as EndgameCheck[]).find(
        (c) => c.id === id,
      )?.whole;
      const [top, second] = (read?.scores ?? "")
        .split(", ")
        .map((s) => s.split(" ")) as [string[], string[]];
      expect(top[0]).toBe(p.solution);
      const edges = QUICK_WHOLE.includes(id)
        ? keepsEdges(p, Number(top[1]), Number(second[1]), LIMIT)
        : read?.edges;
      expect(edges?.exact).toEqual(["", ""]);
      expect(edges?.higher).toEqual([p.solution, p.solution]);
      expect(edges?.lower.map((lost) => lost.split(" "))).toEqual([
        expect.arrayContaining([second[0]]),
        expect.arrayContaining([second[0]]),
      ]);
    },
  );

  it("「큰 끝내기부터」 9번: 정답이 흑 −3, 둘째가 −5이고, 어느 쪽이든 한 점만 틀려도 걸린다", () => {
    const p = ENDGAMES.find((x) => x.id === "endgame-bigger-9");
    if (!p) throw new Error("문제가 없다");
    const best = solutionOf(p);
    expect(lostOf(p, { best, score: -3, rest: -5 })).toEqual([]);
    expect(lostOf(p, { best, score: -2, rest: -5 })).toEqual([best]);
    expect(lostOf(p, { best, score: -3, rest: -6 })).toContain(
      pointAt("E3", PUZZLE_SIZE),
    );
  });

  it("틀린 정답을 넣으면 그 수와 진짜 정답이 함께 걸린다", () => {
    const p = ENDGAMES.find((x) => x.id === "endgame-bigger-9");
    if (!p) throw new Error("문제가 없다");
    const wrong = pointAt("E3", PUZZLE_SIZE);
    expect(lostOf(p, { best: wrong, score: -3, rest: -5 })).toEqual([
      solutionOf(p),
      wrong,
    ]);
  });

  it("장면이 상한을 넘으면 지킨다고도 못 지킨다고도 하지 않고 멈춘다", () => {
    const p = ENDGAMES.find((x) => x.id === "endgame-bigger-9");
    if (!p) throw new Error("문제가 없다");
    const claim = { best: solutionOf(p), score: -3, rest: -5 };
    expect(() => lostOf(p, claim, 1)).toThrow("장면을 1개 넘게 읽었다");
  });
});
