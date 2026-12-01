import {
  applyMoves,
  invertMoves,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { PLL_CASES } from "./algs-pll";
import { LL_CASES, type LlCase } from "./full-ll-picks";
import {
  type ArrowLine,
  arrowControl,
  arrowLines,
  crossesMiddle,
  gridOf,
  type PllArrow,
  pllArrows,
  slotCenters,
  turnSlot,
} from "./pll-arrows";

const n = 3;
const PLLS = LL_CASES.filter((c) => c.id.startsWith("pll-"));
const SLOTS = [0, 1, 2, 3, 5, 6, 7, 8];
const CORNERS = [0, 2, 6, 8];
const TURNS = ["", "U", "U2", "U'"];

/** 열람 표가 그리는 모양: z2로 쥐고 그림 공식의 거꾸로, 그다음 쥐는 법대로 윗면 돌리기 */
function shown(c: LlCase): PuzzleState {
  return applyMoves(n, solvedCube(n), [
    ...parseMoves(n, "z2"),
    ...invertMoves(parseMoves(n, c.picture)),
    ...parseMoves(n, c.auf),
  ]);
}

const sameSet = (a: number[], b: number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * 엔진으로 따라가기: 윗면 칸 k의 스티커가 공식을 돌린 뒤 놓인 칸. 공식 안에 큐브 전체 돌리기(y)가 있어도 되게, 놓인 칸을
 * 옆 센터 색으로 불러 처음 쥔 방향의 칸으로 되짚는다
 */
function tracked(state: PuzzleState, alg: string): Map<number, number> {
  const end = applyMoves(n, state, parseMoves(n, alg));
  const out = new Map<number, number>();
  for (const k of SLOTS) {
    const j = end.perm.indexOf(state.perm[k] as number);
    expect(j, `윗면 스티커가 윗면에 남는다 ${k}`).toBeLessThan(9);
    const at = SLOTS.find((s) =>
      sameSet(slotCenters(state, s), slotCenters(end, j)),
    );
    out.set(k, at as number);
  }
  return out;
}

/** 화살표를 모든 칸의 갈 곳으로(화살표가 없는 칸은 제자리) */
function moveMap(arrows: PllArrow[]): Map<number, number> {
  const m = new Map(SLOTS.map((k) => [k, k]));
  for (const a of arrows) m.set(a.from, a.to);
  return m;
}

/** 공식이 옮긴 자리와 화살표가 끝의 윗면 돌리기 하나만큼만 다른가 */
function sameUpToTurn(alg: Map<number, number>, arrows: PllArrow[]): boolean {
  const want = moveMap(arrows);
  return TURNS.some((t) =>
    SLOTS.every((k) => turnSlot(alg.get(k) as number, t) === want.get(k)),
  );
}

/** 경우마다 움직이는 코너·엣지 수(PLL 이름이 정한 짜임) */
function expectedMoving(id: string): [number, number] {
  const name = id.slice(4);
  if (["ua", "ub"].includes(name)) return [0, 3];
  if (["h", "z"].includes(name)) return [0, 4];
  if (["aa", "ab"].includes(name)) return [3, 0];
  if (name === "e") return [4, 0];
  if (name.startsWith("g")) return [3, 3];
  return [2, 2];
}

describe("PLL 화살표", () => {
  it("PLL 21 모두: 화살표는 고른 공식이 실제로 조각을 옮기는 자리와 같다(끝의 윗면 돌리기만 다를 수 있다)", () => {
    expect(PLLS).toHaveLength(21);
    for (const c of PLLS) {
      const s = shown(c);
      expect(sameUpToTurn(tracked(s, c.alg), pllArrows(s)), c.id).toBe(true);
    }
  });

  it("PLL 21 모두: 사이트 대표 공식으로 만든 그림에서도 대표 공식이 옮기는 자리와 같다", () => {
    for (const c of PLL_CASES) {
      const alg = c.algs[0] as string;
      const s = applyMoves(n, solvedCube(n), [
        ...parseMoves(n, "z2"),
        ...invertMoves(parseMoves(n, alg)),
      ]);
      expect(sameUpToTurn(tracked(s, alg), pllArrows(s)), c.id).toBe(true);
    }
  });

  it("움직이는 조각 수가 그 PLL의 짜임과 같다(Ua 엣지 셋, Aa 코너 셋, T 코너 둘·엣지 둘, G 셋·셋 …)", () => {
    for (const c of PLLS) {
      const arrows = pllArrows(shown(c));
      const corners = arrows.filter((a) => CORNERS.includes(a.from)).length;
      expect([corners, arrows.length - corners], c.id).toEqual(
        expectedMoving(c.id),
      );
    }
  });

  it("맞바꾸는 두 칸은 양쪽 머리 한 줄, 셋이 도는 것은 한쪽 머리 셋", () => {
    const t = PLLS.find((c) => c.id === "pll-t") as LlCase;
    const tl = arrowLines(pllArrows(shown(t)));
    expect(tl).toHaveLength(2);
    expect(tl.every((l) => l.both)).toBe(true);
    const ua = PLLS.find((c) => c.id === "pll-ua") as LlCase;
    const ul = arrowLines(pllArrows(shown(ua)));
    expect(ul).toHaveLength(3);
    expect(ul.every((l) => !l.both)).toBe(true);
  });

  it("줄마다 옮기는 조각 종류가 붙는다: T퍼뮤는 코너 한 줄·엣지 한 줄, G퍼뮤는 코너 셋·엣지 셋", () => {
    const kinds = (id: string) =>
      arrowLines(pllArrows(shown(PLLS.find((c) => c.id === id) as LlCase)))
        .map((l) => l.piece)
        .sort();
    expect(kinds("pll-t")).toEqual(["corner", "edge"]);
    for (const id of ["pll-ga", "pll-gb", "pll-gc", "pll-gd"])
      expect(kinds(id), id).toEqual([
        "corner",
        "corner",
        "corner",
        "edge",
        "edge",
        "edge",
      ]);
  });

  /** 줄의 가운데 점(2차 곡선의 t = 1/2)이 평면도 가운데 칸 (1,1)에서 떨어진 거리 */
  const middleGap = (l: ArrowLine) => {
    const a = gridOf(l.a);
    const b = gridOf(l.b);
    const k = arrowControl(l);
    const x = (a.x + 2 * k.x + b.x) / 4;
    const y = (a.y + 2 * k.y + b.y) / 4;
    return Math.hypot(x - 1, y - 1);
  };

  it("맞바꾸는 줄과 가장자리 줄은 곧고, 셋이 도는 고리에서 가운데를 지나는 줄만 고리 바깥으로 휜다", () => {
    let bent = 0;
    for (const c of PLLS) {
      const arrows = pllArrows(shown(c));
      for (const l of arrowLines(arrows)) {
        if (l.both || !crossesMiddle(l.a, l.b)) {
          expect(l.bend, `${c.id} ${l.a}→${l.b}`).toBe(0);
          continue;
        }
        bent++;
        const ring = [l.a];
        let at = l.b;
        while (at !== l.a) {
          ring.push(at);
          at = arrows.find((x) => x.from === at)?.to as number;
        }
        const cx = ring.reduce((s, k) => s + gridOf(k).x, 0) / ring.length;
        const cy = ring.reduce((s, k) => s + gridOf(k).y, 0) / ring.length;
        const k = arrowControl(l);
        // 조절점이 고리 가운데에서 가운데 칸 (1,1)보다 멀다 = 바깥으로 휨
        expect(
          Math.hypot(k.x - cx, k.y - cy),
          `${c.id} ${l.a}→${l.b}`,
        ).toBeGreaterThan(Math.hypot(1 - cx, 1 - cy));
      }
    }
    // Ua·Ub·Aa·Ab 한 줄씩, G 넷 두 줄씩
    expect(bent).toBe(12);
  });

  it("G퍼뮤 넷은 가운데 칸 가까이(칸 너비의 0.2 안)를 지나는 줄이 없다(코너 줄과 엣지 줄이 가운데 한 점에서 겹치지 않는다)", () => {
    for (const id of ["pll-ga", "pll-gb", "pll-gc", "pll-gd"]) {
      const lines = arrowLines(
        pllArrows(shown(PLLS.find((c) => c.id === id) as LlCase)),
      );
      // 휘기 전에는 두 줄이 가운데를 지났다
      expect(
        lines.filter((l) => crossesMiddle(l.a, l.b)),
        id,
      ).toHaveLength(2);
      for (const l of lines)
        expect(middleGap(l), `${id} ${l.a}→${l.b}`).toBeGreaterThan(0.2);
    }
  });

  it("다 맞은 윗층, 윗면만 돌린 윗층, 윗면이 덜 맞은 상태는 화살표가 없다", () => {
    const solved = applyMoves(n, solvedCube(n), parseMoves(n, "z2"));
    expect(pllArrows(solved)).toEqual([]);
    expect(pllArrows(applyMoves(n, solved, parseMoves(n, "U")))).toEqual([]);
    const oll = applyMoves(n, solved, parseMoves(n, "R U R' U R U2 R'"));
    expect(pllArrows(oll)).toEqual([]);
  });

  it("T퍼뮤는 오른쪽 코너 둘과 왼쪽·오른쪽 엣지를 맞바꾼다", () => {
    const t = PLLS.find((c) => c.id === "pll-t") as LlCase;
    expect([...pllArrows(shown(t))].sort((a, b) => a.from - b.from)).toEqual([
      { from: 2, to: 8 },
      { from: 3, to: 5 },
      { from: 5, to: 3 },
      { from: 8, to: 2 },
    ]);
  });
});
