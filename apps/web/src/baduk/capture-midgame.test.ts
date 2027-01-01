// @vitest-environment node
/*
 * 따내기 문제의 첫 판과, 화면의 백 응수로 두어 가며 만나는 도중 판마다 맞고 틀림이 백의 응수를 돌에 닿은 모든 빈자리로
 * 넓혀 읽어도 그대로인지 본다(docs/25 7절 「정한 자리 밖의 단수」). 첫 판에서는 정답 하나만 맞는 수다.
 * 축은 단수에 몰린 백이 달리 둘 것이 없어 race-outside.test.ts가 첫 수만 본다
 */
import {
  type BadukState,
  boardHash,
  legalPoints,
  pointAt,
  pointName,
  step,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  type Capture,
  captureReader,
  capturesWithin,
} from "./race-outside-suite";
import { defenseFor, judgeMove, PUZZLE_SIZE, puzzleState } from "./study";

const LADDER_THEMES: readonly string[] = ["ladder", "long-ladder", "breaker"];
const captures = BADUK_PUZZLE_SETS.flatMap(
  (s): readonly BadukPuzzle[] => s.puzzles,
)
  .filter((p): p is Capture => p.kind === "capture")
  .filter((p) => !LADDER_THEMES.includes(p.theme));

/** 판정이 넓은 읽기와 다른 수. 「둔 차례 → 수: 화면 판정」 */
function wrongVerdicts(p: Capture): string[] {
  const reads = captureReader(p);
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (state: BadukState, turn: number, line: string) => {
    const key = `${boardHash(state.board)}:${turn}`;
    if (seen.has(key)) return;
    seen.add(key);
    for (const at of legalPoints(state)) {
      const verdict = judgeMove(p, state, at, turn);
      const name = `${line}${pointName(at, PUZZLE_SIZE)}`;
      if (reads(state.board, at, p.within - turn) !== (verdict !== "wrong"))
        out.push(`${name}: ${verdict}`);
      if (verdict !== "next") continue;
      const mine = step(state, 0, { type: "place", at });
      if (!mine.ok) throw new Error(mine.error);
      const theirs = step(mine.state, 1, defenseFor(p, mine.state, turn));
      if (!theirs.ok) throw new Error(theirs.error);
      walk(theirs.state, turn + 1, `${name} → `);
    }
  };
  walk(puzzleState(p), 0, "");
  return out;
}

describe("따내기 문제의 첫 판과 도중 판", () => {
  it.each(captures.map((p) => [p.id, p]))(
    "%s: 백이 어디로 받아도 맞고 틀림이 그대로다",
    (_id, p) => {
      expect(wrongVerdicts(p)).toEqual([]);
    },
  );
});

describe("장문 net-9를 놓기 전의 판(net-7)", () => {
  const at = (name: string) => pointAt(name, PUZZLE_SIZE);
  const base = captures.find((p) => p.id === "net-9");
  if (!base) throw new Error("net-9 문제가 없다");
  const old: Capture = {
    ...base,
    black: ["G8", "H7"],
    white: ["H8", "J7", "J5"],
    target: "H8",
    solution: "H6",
  };

  it("백이 J6으로 떨어진 두 돌을 이을 수 있어 H6으로는 못 따낸다", () => {
    expect(capturesWithin(old, at("H6"), 4)).toBe(false);
  });

  it("화면의 백은 H6 뒤에 흑이 남은 세 번 안에 따낼 수 없는 수로 받는다", () => {
    const mine = step(puzzleState(old), 0, { type: "place", at: at("H6") });
    if (!mine.ok) throw new Error(mine.error);
    const theirs = step(mine.state, 1, defenseFor(old, mine.state, 0));
    if (!theirs.ok) throw new Error(theirs.error);
    const reads = captureReader(old);
    expect(
      legalPoints(theirs.state).filter((m) => reads(theirs.state.board, m, 3)),
    ).toEqual([]);
  });
});
