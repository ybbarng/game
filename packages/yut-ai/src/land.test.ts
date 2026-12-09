// 한 차례 안에 설 확률(land.ts)을 실제 차례 규칙(엔진 step·legalMoves)과 docs/60-curriculum-yut.md 1절 잡힐 확률 표로 확인한다.
import {
  createYutScenario,
  DONE,
  HOME,
  isBonusThrow,
  legalMoves,
  type Piece,
  type Position,
  STANDARD_RULES,
  step,
  type ThrowValue,
  travel,
  type YutRules,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import {
  applyMove,
  captureRisk,
  landChance,
  landChanceByGroups,
  landChanceBySearch,
  turnBags,
} from "./land";

const RULES = STANDARD_RULES;
const EVEN: YutRules = { ...RULES, flatPercent: 50 };

/** 판에 없는 말에서 결과를 차례로 써서 닿은 자리(지나온 길까지 엔진 그대로) */
function arrive(via: readonly ThrowValue[]): Position {
  let pos: Position = { point: HOME, trail: [] };
  for (const value of via) {
    const moved = travel(pos, value, RULES.landOnHome);
    if (!moved || moved.finished) throw new Error(`닿을 수 없는 길: ${via}`);
    pos = moved.to;
  }
  return pos;
}

const at = (side: number, via: ThrowValue[]): Piece => ({
  side,
  ...arrive(via),
});
const done = (side: number): Piece => ({ side, point: DONE, trail: [] });
const pct = (x: number) => Number((x * 100).toFixed(1));

/** 바깥 길 n번 칸(1~19)으로 가는 길: 4칸씩 가다 나머지(모·뒷모 칸에 멈추지 않는다) */
function outer(n: number): ThrowValue[] {
  const via: ThrowValue[] = [];
  let point = 0;
  while (n - point > 4) {
    via.push(4);
    point += 4;
  }
  via.push((n - point) as ThrowValue);
  return via;
}

/** 11번 칸 상대 말 하나와 내 말 하나만 판에 있다(다른 말은 모두 났다). 내 말은 상대 말에서 `gap`칸 앞(-1은 한 칸 뒤) */
function lineBoard(gap: number): Piece[] {
  return [at(1, outer(11)), done(1), done(1), done(1), at(0, outer(11 + gap))];
}

describe("한 차례에 모이는 결과", () => {
  it("묶음마다 윷·모가 아닌 결과가 하나뿐이고, 확률을 더하면 1에 1e-7 안으로 닿는다", () => {
    for (const rules of [RULES, EVEN]) {
      const bags = turnBags(rules);
      expect(
        bags.every(
          (b) => b.values.filter((v) => !isBonusThrow(v)).length === 1,
        ),
      ).toBe(true);
      const mass = bags.reduce((s, b) => s + b.chance, 0);
      expect(1 - mass).toBeLessThan(1e-7);
      expect(1 - mass).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("곧은 길에서 상대 말 하나가 내 말을 잡을 확률(docs/60 1절 표)", () => {
  const gaps = [1, 2, 3, 4, 5, 6, 7, 8];
  it("「실제 윷처럼」(60%): 1~8칸 앞 13.6·40.9·41.5·13.4·4.7·5.8·6.7·2.9%, 한 칸 뒤 4.5%", () => {
    expect(
      gaps.map((g) =>
        pct(captureRisk({ pieces: lineBoard(g), rules: RULES }, 0)),
      ),
    ).toEqual([13.6, 40.9, 41.5, 13.4, 4.7, 5.8, 6.7, 2.9]);
    expect(pct(captureRisk({ pieces: lineBoard(-1), rules: RULES }, 0))).toBe(
      4.5,
    );
  });

  it("「고르게」(50%): 1~8칸 앞 21.4·42.9·29.0·7.1·7.9·4.3·4.8·2.4%, 한 칸 뒤 7.1%", () => {
    expect(
      gaps.map((g) =>
        pct(captureRisk({ pieces: lineBoard(g), rules: EVEN }, 0)),
      ),
    ).toEqual([21.4, 42.9, 29.0, 7.1, 7.9, 4.3, 4.8, 2.4]);
    expect(pct(captureRisk({ pieces: lineBoard(-1), rules: EVEN }, 0))).toBe(
      7.1,
    );
  });

  it("한 번 더를 빼면 1칸 앞은 도 한 번의 확률과 같다(윷·모 뒤에 나온 도가 그 차이다)", () => {
    const onlyOnce = turnBags(RULES)
      .filter((b) => b.values.length === 1)
      .reduce((s, b) => s + (b.values[0] === 1 ? b.chance : 0), 0);
    expect(pct(onlyOnce)).toBe(11.5);
    expect(
      captureRisk({ pieces: lineBoard(1), rules: RULES }, 0),
    ).toBeGreaterThan(onlyOnce + 0.02);
  });
});

/** 장면: 판에 없는 말은 적지 않는다(엔진 장면 그대로 처음에 있다) */
function scene(pieces: Piece[]): Piece[] {
  return createYutScenario({ pieces }).pieces;
}

const BOARDS: { name: string; pieces: Piece[] }[] = [
  {
    name: "상대 말 둘이 같은 내 말을 노린다",
    pieces: scene([at(1, [4, 4, 3]), at(1, [4, 4, 4, 2]), at(0, [4, 4, 4, 4])]),
  },
  {
    name: "모 칸에 멈춘 상대 말과 지름길 위 내 말",
    // 상대 말 넷: 모 칸, 판에 없음 하나, 나머지는 났다
    pieces: [
      at(1, [5]),
      { side: 1, point: HOME, trail: [] },
      done(1),
      done(1),
      at(0, [5, 3]),
      at(0, [4, 3]),
    ],
  },
  {
    name: "업힌 상대 말과 방에 선 상대 말, 빽도가 닿는 내 말",
    pieces: scene([
      at(1, [4, 2]),
      at(1, [4, 2]),
      at(1, [5, 3]),
      at(0, [4, 1]),
      at(0, [5, 3, 1]),
    ]),
  },
];

describe("셈은 엔진의 실제 차례 규칙과 같다", () => {
  it("수 하나를 두는 것(applyMove)이 엔진 step과 같다: 잡기·업기·새 말 내기", () => {
    for (const { name, pieces } of BOARDS)
      for (const value of [-1, 1, 2, 3, 4, 5] as ThrowValue[]) {
        const state = createYutScenario({
          pieces: pieces.filter((p) => p.point !== HOME),
          pending: [value],
          turn: 1,
        });
        for (const move of legalMoves(state)) {
          const engine = step(state, 1, { type: "move", ...move });
          if (!engine.ok) throw new Error(engine.error);
          const mine = applyMove(state.pieces, 1, move, RULES);
          expect(mine.pieces, `${name} ${value} ${move.from}`).toEqual(
            engine.state.pieces,
          );
        }
      }
  });

  it("잡는 순간이 곧 서는 순간이면 말 묶음마다 따로 보는 빠른 셈이 온전한 셈과 같다", () => {
    for (const { name, pieces } of BOARDS) {
      const mine = pieces
        .filter((p) => p.side === 0 && p.point >= 0)
        .map((p) => p.point);
      for (const rules of [RULES, EVEN])
        expect(
          landChanceByGroups({ pieces, rules }, 1, mine),
          name,
        ).toBeCloseTo(landChanceBySearch({ pieces, rules }, 1, mine), 12);
    }
  });

  it("정해진 씨앗으로 만든 판 200개에서도 빠른 셈이 온전한 셈과 같다", () => {
    // 판에 없는 말에서 닿는 모든 자리(지나온 길까지)
    const spots: Position[] = [];
    const seen = new Set<string>();
    const queue: Position[] = [{ point: HOME, trail: [] }];
    while (queue.length > 0) {
      const pos = queue.shift() as Position;
      for (const v of [-1, 1, 2, 3, 4, 5] as ThrowValue[]) {
        const moved = travel(pos, v, RULES.landOnHome);
        if (!moved || moved.finished) continue;
        const k = `${moved.to.point}|${moved.to.trail.join(",")}`;
        if (seen.has(k)) continue;
        seen.add(k);
        spots.push(moved.to);
        queue.push(moved.to);
      }
    }
    // mulberry32: 씨앗이 같으면 늘 같은 판
    let seed = 20261209;
    const random = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(list: readonly T[]) =>
      list[Math.floor(random() * list.length)] as T;
    for (let n = 0; n < 200; n++) {
      // 상대 말 넷: 판 위 하나나 둘, 나머지는 났다. 내 말: 판 위 하나나 둘.
      // 판에 없는 말이 낀 판은 온전한 셈이 느려 위 「잡는 순간이 곧 서는 순간이면…」의 고정 판이 맡는다
      const used = new Set<number>();
      const place = (side: number): Piece => {
        let at = pick(spots);
        while (used.has(at.point)) at = pick(spots);
        used.add(at.point);
        return { side, point: at.point, trail: [...at.trail] };
      };
      const theirs = Array.from({ length: 1 + Math.floor(random() * 2) }, () =>
        place(1),
      );
      while (theirs.length < 4) theirs.push(done(1));
      const mine = Array.from({ length: 1 + Math.floor(random() * 2) }, () =>
        place(0),
      );
      const pieces = [...theirs, ...mine];
      const targets = mine.map((p) => p.point);
      const rules = random() < 0.5 ? RULES : EVEN;
      expect(
        landChanceByGroups({ pieces, rules }, 1, targets),
        JSON.stringify(pieces),
      ).toBeCloseTo(landChanceBySearch({ pieces, rules }, 1, targets), 12);
    }
  });

  it("다른 말을 잡고 한 번 더 던져 겨냥한 점에 닿는 길도 센다", () => {
    // 12번 칸 상대 말, 13번 칸 내 말(겨냥하지 않음), 19번 칸(7칸 앞)을 겨냥한다
    const alone = [at(1, [4, 4, 4]), done(1), done(1), done(1)];
    const withPrey = [...alone, at(0, [4, 4, 4, 1])];
    const target = [arrive([4, 4, 4, 4, 3]).point];
    const without = landChance({ pieces: alone, rules: RULES }, 1, target);
    const withBonus = landChance({ pieces: withPrey, rules: RULES }, 1, target);
    // 도로 잡고 다시 던져 걸·윷+개 등으로 6칸을 더 가는 길이 늘어난다
    expect(withBonus - without).toBeGreaterThan(0.005);
  });

  it("상대 말이 둘이면 한 차례에 모은 결과 묶음마다 한 번만 센다: 두 말 모두에게 닿는 묶음이 있으면 더한 것보다 작다", () => {
    // 16번 칸 내 말을 11번 칸(5칸 뒤)과 14번 칸(2칸 뒤) 상대 말이 노린다. 다른 말은 모두 났다.
    // 모 + 개처럼 두 말 모두에게 닿는 묶음이 있다
    const mine = at(0, outer(16));
    const first = at(1, outer(11));
    const second = at(1, outer(14));
    const chance = (pieces: Piece[]) =>
      landChance({ pieces, rules: RULES }, 1, [mine.point]);
    const a = chance([first, mine]);
    const b = chance([second, mine]);
    const both = chance([first, second, mine]);
    expect([pct(a), pct(b), pct(both)]).toEqual([4.7, 40.9, 44.4]);
    expect(both).toBeLessThan(a + b - 0.01);
  });
});
