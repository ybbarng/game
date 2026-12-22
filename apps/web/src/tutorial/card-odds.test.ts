// 카드 확률 도우미(card-odds.ts)의 분수를, 작은 경우를 모두 늘어놓아 센 값과 견준다.
import { describe, expect, it } from "vitest";

import {
  anyIn,
  choose,
  noneIn,
  not,
  type Odds,
  odds,
  oddsValue,
  percentText,
  plus,
  splitAs,
  splitShape,
  times,
} from "./card-odds";

/** `all`장에서 `k`장을 고르는 묶음을 모두 늘어놓는다 */
function pick(all: number, k: number, from = 0): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i < all; i++)
    for (const rest of pick(all, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}

/** 찾는 카드 `wanted`장이 놓일 자리를 모두 늘어놓고, 묶음마다 몇 장인지로 센다 */
function countDeals(
  piles: readonly number[],
  wanted: number,
  ok: (counts: number[]) => boolean,
): Odds {
  const pileOf = piles.flatMap((size, i) => Array<number>(size).fill(i));
  const deals = pick(pileOf.length, wanted);
  const hits = deals.filter((slots) =>
    ok(piles.map((_, i) => slots.filter((s) => pileOf[s] === i).length)),
  );
  return odds(hits.length, deals.length);
}

describe("작은 경우를 모두 늘어놓아 센 값과 같다", () => {
  it("고르는 가짓수", () => {
    for (let all = 0; all <= 7; all++)
      for (let k = 0; k <= all + 1; k++)
        expect(choose(all, k)).toBe(BigInt(pick(all, k).length));
  });

  const PILES = [
    [2, 2],
    [2, 2, 2, 2],
    [3, 2, 1],
    [3, 3, 3],
    [2, 2, 3],
  ];
  const SHAPES = [[1], [1, 1], [2], [1, 1, 1], [2, 1], [3], [2, 2]];

  it.each(PILES.map((p) => [p.join("·"), p] as const))(
    "묶음 %s장: 갈린 모양마다의 확률",
    (_n, piles) => {
      for (const shape of SHAPES) {
        const wanted = shape.reduce((a, b) => a + b, 0);
        const sorted = (ns: readonly number[]) =>
          [...ns]
            .filter((n) => n > 0)
            .sort()
            .join();
        expect(splitShape(piles, shape), shape.join("·")).toEqual(
          countDeals(piles, wanted, (c) => sorted(c) === sorted(shape)),
        );
      }
    },
  );

  it("묶음마다 정한 장수대로 갈릴 확률", () => {
    expect(splitAs([3, 2, 1], [1, 2, 0])).toEqual(
      countDeals([3, 2, 1], 3, ([a, b, c]) => a === 1 && b === 2 && c === 0),
    );
  });

  it("한 묶음에 하나도 없을 확률과 하나라도 있을 확률", () => {
    for (const wanted of [1, 2, 3]) {
      const none = countDeals([3, 5], wanted, ([a]) => a === 0);
      expect(noneIn(3, 8, wanted)).toEqual(none);
      expect(anyIn(3, 8, wanted)).toEqual(not(none));
    }
  });
});

describe("분수", () => {
  it("더하고 곱하면 기약 분수가 된다", () => {
    expect(plus(odds(1, 6), odds(1, 3))).toEqual(odds(1, 2));
    expect(times(odds(2, 3), odds(3, 4))).toEqual(odds(1, 2));
    expect(oddsValue(odds(3, 12))).toBe(0.25);
  });

  it("0보다 작거나 분모가 0인 값은 받지 않는다", () => {
    expect(() => odds(-1, 2)).toThrow();
    expect(() => odds(1, 0)).toThrow();
  });

  it("큰 수에서도 갈린 모양을 모두 더하면 1이다", () => {
    const hands = [10, 10, 10, 10];
    const shapes = [[4], [3, 1], [2, 2], [2, 1, 1], [1, 1, 1, 1]];
    expect(plus(...shapes.map((s) => splitShape(hands, s)))).toEqual(
      odds(1, 1),
    );
  });

  it("퍼센트는 반올림하고, 1%보다 적으면 소수 한 자리까지 적는다", () => {
    expect(percentText(1 / 3)).toBe("33%");
    expect(percentText(0.0092)).toBe("0.9%");
  });
});
