// @vitest-environment node
/*
 * 단원 「끝내기 기초」의 설명 쪽 셋(「곳이 넷이면」·「선수를 두고 받으면」·「백의 선수 자리를 후수로 세면」, endgame-note.ts).
 * - 그림 판: 단수인 돌이 없고, 누구 것도 아닌 빈 점은 곳에만 있고, 곳을 합친 자리에서 패가 생기지 않는다
 * - 끝내기 셈(endgame-count.ts)이 엔진 끝내기 읽기와 첫 수마다 같은 점수 차를 낸다(흑의 선수를 주고받은 뒤 남은 세 곳도)
 * - 글 속 숫자(크기 합·점수 차)와 주장(첫 수, 후수로 친 셈의 첫 수, 백이 받는 자리)이 엔진으로 센 값과 같다
 * - 「곳이 넷이면 후수처럼 세도 첫 수가 바뀌지 않는 경우가 많다」·「셋이면 후수처럼 센 셈이 비긴다」를 크기 조합으로 센다
 */
import {
  areaOwners,
  type Board,
  endgameReader,
  groupOf,
  pointName,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import {
  bestSpots,
  type CountSpot,
  countWithout,
  firstValues,
} from "./endgame-count";
import {
  FOUR_NOTE,
  FOUR_NOTE_BOARD,
  naiveBlackSums,
  noteSpots,
  SENTE_NOTE,
  SENTE_NOTE_BOARD,
} from "./endgame-note";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { PUZZLE_SIZE, puzzleState, spotsOf } from "./study";
import { COMPARE_STORY } from "./study-lessons";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;
const COMPARE = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
  (p) => p.id === "endgame-compare-1",
) as Endgame;

/** 흑이 둘 차례인 판에서 곳마다 그곳의 첫 수로 둔 엔진 점수 차(흑 − 백) */
function engineFirst(board: Board, area: readonly number[], moves: number[]) {
  const choice = endgameReader(board, area).choose(board, 1);
  return {
    best: choice.best,
    scores: moves.map(
      (m) => choice.choices.find((c) => c.at === m)?.score as number,
    ),
    all: choice.choices,
  };
}

/** 셈 값(크기 합 차이)과 엔진 점수 차가 곳마다 같은 기준에서 맞는가: 점수 차 × 2 − 셈 값이 모두 같다 */
const sameBase = (scores: readonly number[], vals: readonly number[]) =>
  new Set(scores.map((s, i) => s * 2 - (vals[i] as number))).size;

function boardChecks(p: Endgame) {
  const { board } = puzzleState(p);
  const owners = areaOwners(board);
  const neutral = board
    .map((c, i) => (c === 0 && owners[i] === 0 ? i : -1))
    .filter((i) => i >= 0);
  expect(neutral).toEqual(
    spotsOf(p)
      .flat()
      .sort((a, b) => a - b),
  );
  for (let q = 0; q < board.length; q++)
    if (board[q]) expect(groupOf(board, q).liberties.length).toBeGreaterThan(1);
}

describe("곳이 넷이면", () => {
  const spots = noteSpots(FOUR_NOTE_BOARD);
  const counts = spots.map((s) => s.count);
  const { board } = puzzleState(FOUR_NOTE_BOARD);
  const area = spotsOf(FOUR_NOTE_BOARD).flat();
  const label = (l: string) => spots.findIndex((s) => s.label === l);

  it("그림 판은 단수인 돌이 없고 빈 점은 네 곳에만 있다", () => {
    expect(spots).toHaveLength(4);
    boardChecks(FOUR_NOTE_BOARD);
  });

  it("셈 값과 엔진 점수 차가 첫 수마다 같은 기준에서 맞고, 엔진의 가장 좋은 첫 수는 글의 곳 하나다", () => {
    const e = engineFirst(
      board,
      area,
      spots.map((s) => s.at),
    );
    expect(sameBase(e.scores, firstValues(counts))).toBe(1);
    expect(e.best).toEqual([spots[label(FOUR_NOTE.best)]?.at]);
    // 글의 「점수 차가 n점 커요」
    expect(
      (e.scores[label(FOUR_NOTE.best)] as number) -
        (e.scores[label(FOUR_NOTE.rev)] as number),
    ).toBe(FOUR_NOTE.gap);
    expect(FOUR_NOTE.gap).toBeGreaterThan(0);
    // 글은 흑이 먼저 두는 곳의 크기 합끼리 견준다: 그 차이가 점수 차 차이다(곳 크기 합이 정해져 있어서)
    expect(FOUR_NOTE.bestFirst.blackSum - FOUR_NOTE.revFirst.blackSum).toBe(
      FOUR_NOTE.gap,
    );
  });

  it("두 차례마다 엔진이 끝까지 둔 수순에서 흑·백이 먼저 둔 곳이 글과 같다", () => {
    const reader = endgameReader(board, area);
    for (const [first, side] of [
      [FOUR_NOTE.rev, FOUR_NOTE.revFirst],
      [FOUR_NOTE.best, FOUR_NOTE.bestFirst],
    ] as const) {
      const at = spots[label(first)]?.at as number;
      const placed = tryPlace(board, at, 1);
      if (!placed.ok) throw new Error(placed.error);
      const moves = [at, ...reader.line(placed.board, 2).moves];
      // 수순은 흑부터 번갈아 둔다(받는 수도 한 수). 곳마다 처음 둔 편
      const byFirst = new Map<string, 1 | 2>();
      moves.forEach((m, k) => {
        const s = spotsOf(FOUR_NOTE_BOARD).findIndex((sp) => sp.includes(m));
        const l = spots[s]?.label;
        if (l && !byFirst.has(l)) byFirst.set(l, k % 2 === 0 ? 1 : 2);
      });
      const of = (who: 1 | 2) =>
        [...byFirst]
          .filter(([, w]) => w === who)
          .map(([l]) => l)
          .sort();
      expect(of(1)).toEqual([...side.black].sort());
      expect(of(2)).toEqual([...side.white].sort());
      const sum = (ls: readonly string[]) =>
        ls.reduce((a, l) => a + (counts[label(l)]?.size ?? 0), 0);
      expect(sum(side.black)).toBe(side.blackSum);
      expect(sum(side.white)).toBe(side.whiteSum);
    }
  });

  it("백의 선수 자리를 후수로 친 셈도 같은 첫 수를 고른다(글의 「첫 수는 같아요」)", () => {
    expect(bestSpots(counts, countWithout("reverse"))).toEqual([
      label(FOUR_NOTE.best),
    ]);
    expect(FOUR_NOTE.naive).toBe(FOUR_NOTE.best);
  });
});

describe("선수를 두고 받으면", () => {
  const spots = noteSpots(SENTE_NOTE_BOARD);
  const counts = spots.map((s) => s.count);
  const { board } = puzzleState(SENTE_NOTE_BOARD);
  const area = spotsOf(SENTE_NOTE_BOARD).flat();
  const label = (l: string) => spots.findIndex((s) => s.label === l);

  it("그림 판은 단수인 돌이 없고 빈 점은 네 곳에만 있다", () => {
    expect(spots).toHaveLength(4);
    boardChecks(SENTE_NOTE_BOARD);
  });

  it("첫 수마다 셈 값과 엔진 점수 차가 같은 기준에서 맞는다", () => {
    const e = engineFirst(
      board,
      area,
      spots.map((s) => s.at),
    );
    expect(sameBase(e.scores, firstValues(counts))).toBe(1);
  });

  it("흑이 선수에 두면 엔진의 백은 글의 자리에 받고, 남은 세 곳에서 엔진의 가장 좋은 수와 점수 차가 글과 같다", () => {
    const sente = spots[label(SENTE_NOTE.sente.label)];
    if (!sente) throw new Error("흑의 선수가 없다");
    expect(sente.count.blackSente).toBe(true);
    const one = tryPlace(board, sente.at, 1);
    if (!one.ok) throw new Error(one.error);
    const reply = endgameReader(one.board, area).choose(one.board, 2).best;
    expect(reply).toHaveLength(1);
    const two = tryPlace(one.board, reply[0] as number, 2);
    if (!two.ok) throw new Error(two.error);
    // 받는 자리는 단수가 된 백 돌의 활로(글의 자리)이고, 곳 밖이다
    expect(pointName(reply[0] as number, PUZZLE_SIZE)).toBe(
      SENTE_NOTE.sente.reply,
    );
    expect(area).not.toContain(reply[0]);
    const rest = spots.filter((s) => s !== sente);
    const e = engineFirst(
      two.board,
      area,
      rest.map((s) => s.at),
    );
    const restCounts = rest.map((s) => s.count);
    expect(sameBase(e.scores, firstValues(restCounts))).toBe(1);
    const restLabel = (l: string) => rest.findIndex((s) => s.label === l);
    expect(e.best).toEqual([rest[restLabel(SENTE_NOTE.best)]?.at]);
    const other =
      SENTE_NOTE.best === SENTE_NOTE.rev.label
        ? SENTE_NOTE.big.label
        : SENTE_NOTE.rev.label;
    expect(
      (e.scores[restLabel(SENTE_NOTE.best)] as number) -
        (e.scores[restLabel(other)] as number),
    ).toBe(SENTE_NOTE.gap);
    // 글의 크기와 종류
    expect(rest[restLabel(SENTE_NOTE.rev.label)]?.count).toEqual({
      size: SENTE_NOTE.rev.size,
      blackSente: false,
      whiteSente: true,
    });
    expect(rest[restLabel(SENTE_NOTE.big.label)]?.count.size).toBe(
      SENTE_NOTE.big.size,
    );
    expect(rest[restLabel(SENTE_NOTE.small.label)]?.count.size).toBe(
      SENTE_NOTE.small.size,
    );
  });
});

describe("백의 선수 자리를 후수로 세면", () => {
  const spots = noteSpots(COMPARE);
  const counts = spots.map((s) => s.count);
  const { board } = puzzleState(COMPARE);
  const area = spotsOf(COMPARE).flat();

  it("「역끝내기냐 큰 후수냐」 그림은 첫 수마다 셈 값과 엔진 점수 차가 같은 기준에서 맞는다", () => {
    const e = engineFirst(
      board,
      area,
      spots.map((s) => s.at),
    );
    expect(sameBase(e.scores, firstValues(counts))).toBe(1);
  });

  it("후수로 친 셈은 세 곳 모두 흑이 먼저 두는 곳의 크기 합이 같고 첫 수를 가르지 못하지만, 바른 셈과 엔진은 역끝내기를 고른다", () => {
    const sums = naiveBlackSums(spots);
    expect(new Set(sums).size).toBe(1);
    expect(bestSpots(counts, countWithout("reverse"))).toEqual([0, 1, 2]);
    const rev = spots.findIndex((s) => s.label === COMPARE_STORY.rev.label);
    expect(bestSpots(counts)).toEqual([rev]);
    expect(COMPARE_STORY.big.size).toBe(COMPARE_STORY.small.size);
  });
});

describe("크기 조합으로 센 주장", () => {
  /** 백의 선수 자리 하나와 후수 여럿(크기 2·4·6점)의 모든 조합에서, 바른 셈의 첫 수가 하나인 것 */
  function combos(spotsCount: number): CountSpot[][] {
    const out: CountSpot[][] = [];
    const sizes = [2, 4, 6];
    const rec = (acc: number[]) => {
      if (acc.length === spotsCount - 1) {
        for (const r of sizes) {
          const s: CountSpot[] = [
            { size: r, blackSente: false, whiteSente: true },
            ...acc.map((g) => ({
              size: g,
              blackSente: false,
              whiteSente: false,
            })),
          ];
          if (bestSpots(s).length === 1) out.push(s);
        }
        return;
      }
      for (const g of sizes)
        if (acc.length === 0 || g <= (acc[acc.length - 1] as number))
          rec([...acc, g]);
    };
    rec([]);
    return out;
  }
  const naiveSame = (s: CountSpot[]) =>
    JSON.stringify(bestSpots(s, countWithout("reverse"))) ===
    JSON.stringify(bestSpots(s));

  it("곳이 넷이면 후수로 친 셈의 첫 수가 바른 셈과 같은 조합이 반을 넘는다(글의 「경우가 많아요」)", () => {
    const all = combos(4);
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter(naiveSame).length * 2).toBeGreaterThan(all.length);
  });

  it("곳이 셋이면 후수로 친 셈이 역끝내기와 다른 곳을 비기는 조합이 있다(글의 「셈이 다시 필요해요」)", () => {
    expect(combos(3).some((s) => !naiveSame(s))).toBe(true);
  });

  it("선수 없이 네 곳이면 「백의 선수 자리 + 둘째로 큰 후수」와 「가장 큰 후수 + 셋째로 큰 후수」를 견준 쪽이 셈의 첫 수다(「어디부터 둘까」 ③)", () => {
    for (const s of combos(4)) {
      const [r, ...gotes] = s;
      const [g1, g2, g3] = gotes.map((g) => g.size).sort((a, b) => b - a);
      const rev = (r?.size ?? 0) + (g2 ?? 0);
      const big = (g1 ?? 0) + (g3 ?? 0);
      if (rev === big) continue;
      const first = bestSpots(s)[0] as number;
      if (rev > big) expect(first).toBe(0);
      else expect(s[first]?.size).toBe(g1);
    }
  });
});
