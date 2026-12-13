// @vitest-environment node
/*
 * 수읽기와 맥에 더한 묶음(docs/25 7-1, 2026-12-08 둘째 묶음): 양단수·촉촉수.
 * 정답이 하나뿐인지는 study.test.ts가 잡기 문제와 함께 본다(양단수는 두 무리를 함께 넘긴 `captureMoves`).
 * 여기서는 첫 수가 그 맥의 모양인지와, 해설이 말하는 사실이 판마다 맞는지 엔진으로 본다
 */
import {
  captureMoves,
  groupOf,
  pointAt,
  pointName,
  snapbackGain,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { captureRepeats } from "./capture-repeats";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  targetOf,
  targetsOf,
} from "./study";
import { explainSolved } from "./study-explain";

type Capture = Extract<BadukPuzzle, { kind: "capture" }>;

const setOf = (id: string) =>
  (BADUK_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []) as Capture[];
const doubles = setOf("double-atari");
const connects = setOf("connect-die");
const rows = (ps: Capture[]) => ps.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const at = (n: string) => pointAt(n, PUZZLE_SIZE);

describe.each([
  ["양단수", doubles],
  ["촉촉수", connects],
] as const)("%s: 묶음", (_title, set) => {
  it("문제가 여덟 개이고, 정답 둘레 모양이 가까이(두 칸)도 넓게(세 칸)도 판 대칭으로 모두 달라 거의 같은 판이 없다", () => {
    expect(set).toHaveLength(8);
    for (const radius of [2, 3]) {
      const keys = set.map((p) =>
        shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p), radius),
      );
      expect(new Set(keys).size).toBe(set.length);
    }
    expect(new Set(set.map((p) => p.solution)).size).toBe(set.length);
  });

  it.each(rows([...set]))(
    "%s: 판 전체 첫 수부터 잡기 읽기가 훑는 모든 수순에서 길에 나온 판이 다시 나오는 수가 0번이다(정답 하나뿐에 패가 끼지 않는다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(captureRepeats(board, 1, targetsOf(p), p.within)).toBe(0);
    },
  );
});

describe("양단수", () => {
  it.each(rows(doubles))(
    "%s: 첫 수는 아무것도 따내지 않고, 활로 둘이던 서로 다른 백 무리 둘이 함께 단수가 된다. 어느 한 무리만 노리면 두 수 안에 못 따낸다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const [a, b] = targetsOf(p) as [number, number];
      expect(groupOf(board, a).stones).not.toContain(b);
      const placed = tryPlace(board, solutionOf(p), 1);
      if (!placed.ok) throw new Error(placed.error);
      expect(placed.captured).toEqual([]);
      expect(
        groupOf(placed.board, solutionOf(p)).liberties.length,
      ).toBeGreaterThan(1);
      expect(groupOf(placed.board, a).liberties).toHaveLength(1);
      expect(groupOf(placed.board, b).liberties).toHaveLength(1);
      expect(captureMoves(board, 1, a, p.within)).toEqual([]);
      expect(captureMoves(board, 1, b, p.within)).toEqual([]);
    },
  );

  it("첫 문제 해설: 두 무리의 남은 활로, 한쪽만 노리면 못 따낸다, 백이 살린 쪽 말고 남은 쪽을 따낸다", () => {
    const p = doubles[0] as Capture;
    const { board } = puzzleState(p);
    // 백이 E4 쪽을 살리려고 F4로 뻗은 뒤 흑이 F2에 두어 E2를 따낸 판
    const placed = tryPlace(board, solutionOf(p), 1);
    if (!placed.ok) throw new Error(placed.error);
    const saved = tryPlace(placed.board, at("F4"), 2);
    if (!saved.ok) throw new Error(saved.error);
    expect(explainSolved(p, saved.board, at("F2"), 2)).toEqual([
      "E3에 두면 E4 백 돌은 F4, E2 백 돌은 F2에만 활로가 남아 둘 다 단수가 돼요.",
      "E4 백 돌이나 E2 백 돌 한쪽만 노리면 흑이 두 수를 두어도 따낼 수 없어요.",
      "백은 한쪽만 살릴 수 있어요. 흑이 F2에 두어 남은 쪽 E2 백 돌을 따냈어요.",
    ]);
  });
});

describe("촉촉수", () => {
  it.each(rows(connects))(
    "%s: 첫 수는 한 점을 내주지 않는 단수이고, 백이 단수된 곳에 이으면 다른 백 돌과 이어진 무리도 활로가 하나뿐이다. 반대쪽 단수는 정답이 아니다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const target = targetOf(p);
      const right = solutionOf(p);
      expect(snapbackGain(board, 1, target, right)).toBe(0);
      const placed = tryPlace(board, right, 1);
      if (!placed.ok) throw new Error(placed.error);
      expect(placed.captured).toEqual([]);
      expect(groupOf(placed.board, right).liberties.length).toBeGreaterThan(1);
      const g = groupOf(placed.board, target);
      expect(g.liberties).toHaveLength(1);
      const exit = g.liberties[0] as number;
      const joined = tryPlace(placed.board, exit, 2);
      if (!joined.ok) throw new Error(joined.error);
      const j = groupOf(joined.board, exit);
      expect(j.liberties).toHaveLength(1);
      // 이으면 처음 단수된 돌과 이은 돌 말고도 다른 백 돌이 붙는다(이어서 더 많이 잡힌다)
      expect(j.stones.length).toBeGreaterThan(g.stones.length + 1);
      const [other] = groupOf(board, target).liberties.filter(
        (l) => l !== right,
      );
      if (other === undefined) throw new Error("반대쪽 활로가 없다");
      expect(captureMoves(board, 1, target, p.within).map(name)).not.toContain(
        name(other),
      );
    },
  );

  it("첫 문제 해설: 단수 뒤 하나뿐인 활로, 이으면 이어진 무리도 단수, 반대쪽에서 치면 활로가 는다", () => {
    const p = connects[0] as Capture;
    const { board } = puzzleState(p);
    const placed = tryPlace(board, solutionOf(p), 1);
    if (!placed.ok) throw new Error(placed.error);
    // 백이 받지 않고 다른 곳에 둔 판: 흑이 B1에 두어 따낸다
    const lines = explainSolved(p, placed.board, at("B1"), 2);
    expect(lines.slice(0, 2)).toEqual([
      "B2에서 단수를 치면 A2·A1 백 두 점의 활로는 B1 하나예요.",
      "백이 B1에 이으면 C2·D2·C1 백 세 점과 이어져 백 여섯 점이 되지만, 활로가 D1 하나뿐이라 다시 단수예요.",
    ]);
  });
});
