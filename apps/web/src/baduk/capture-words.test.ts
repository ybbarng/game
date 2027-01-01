/**
 * 따내기 문제의 글이 판에서 참인지. 정답 줄과 화면의 백 응수로 닿는 판마다 흑의 틀린 수를 모두 두어, 화면이 말한
 * 까닭을 엔진과 다른 읽기(`race-outside-suite.ts`, 둘레 약한 흑 돌의 활로까지 봄)로 다시 본다
 */
import {
  type BadukState,
  groupOf,
  legalPoints,
  neighbors,
  pointAt,
  pointName,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import {
  type CaptureWrong,
  captureMidHint,
  capturePrompt,
  captureWrong,
  captureWrongText,
  isLadder,
} from "./capture-words";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import {
  type Capture,
  capturesWithin,
  laddersFrom,
} from "./race-outside-suite";
import {
  defenseFor,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  targetOf,
  targetsOf,
} from "./study";

const captures = BADUK_PUZZLE_SETS.flatMap((s) =>
  s.puzzles.filter((p): p is Capture => p.kind === "capture"),
);
const find = (id: string) => {
  const p = captures.find((c) => c.id === id);
  if (!p) throw new Error(`${id} 문제가 없다`);
  return p;
};
const at = (name: string) => pointAt(name, PUZZLE_SIZE);

/** 말한 까닭이 `now`(그 차례의 판)에서 참인가. `left`는 남은 횟수 */
function honest(now: Capture, move: number, kind: CaptureWrong, left: number) {
  switch (kind) {
    case "noAtari": {
      const placed = tryPlace(puzzleState(now).board, move, 1);
      return (
        placed.ok && groupOf(placed.board, targetOf(now)).liberties.length > 1
      );
    }
    case "noLadder":
      return !laddersFrom(now, move);
    case "lateLadder":
      return laddersFrom(now, move);
    case "notInTime":
      return !capturesWithin(now, move, left);
    case "lateCapture":
      return (
        capturesWithin(now, move, left + 1) && !capturesWithin(now, move, left)
      );
  }
}

/** 둘레의 돌에도 닿지 않는 자리는 차례마다 하나만 본다(나머지도 손을 뺀 것과 같다) */
function wrongMoves(state: BadukState) {
  const legal = legalPoints(state);
  const near = (p: number) => {
    const row = Math.floor(p / PUZZLE_SIZE);
    const col = p % PUZZLE_SIZE;
    return state.board.some(
      (c, q) =>
        c !== 0 &&
        Math.abs(Math.floor(q / PUZZLE_SIZE) - row) +
          Math.abs((q % PUZZLE_SIZE) - col) <=
          1,
    );
  };
  return [...legal.filter(near), ...legal.filter((p) => !near(p)).slice(0, 1)];
}

function dishonest(p: Capture): string[] {
  const found: string[] = [];
  const walk = (state: BadukState, line: readonly string[]) => {
    const stones = (color: number) =>
      state.board.flatMap((c, q) =>
        c === color ? [pointName(q, PUZZLE_SIZE)] : [],
      );
    const now: Capture = { ...p, black: stones(1), white: stones(2) };
    const left = p.within - line.length;
    let next: number | null = null;
    for (const move of wrongMoves(state)) {
      const verdict = judgeMove(p, state, move, line.length);
      if (verdict === "next") next ??= move;
      if (verdict !== "wrong") continue;
      const kind = captureWrong(p, state, move, line.length);
      if (!honest(now, move, kind, left))
        found.push([...line, pointName(move, PUZZLE_SIZE), kind].join(" "));
    }
    if (next === null) return;
    const mine = step(state, 0, { type: "place", at: next });
    if (!mine.ok) throw new Error(mine.error);
    const theirs = step(mine.state, 1, defenseFor(p, mine.state, line.length));
    if (!theirs.ok) throw new Error(theirs.error);
    walk(theirs.state, [...line, pointName(next, PUZZLE_SIZE)]);
  };
  walk(puzzleState(p), []);
  return found;
}

describe("따내기의 틀린 수 글", () => {
  it.each(captures.map((p) => [p.id, p]))(
    "%s: 틀린 수마다 화면이 말한 까닭이 참이다",
    (_id, p) => {
      expect(dishonest(p)).toEqual([]);
    },
  );

  it.each([
    ["atari-1", "G1", "그 수로는 두 번 만에 따낼 수 없어요."],
    ["atari-7", "J1", "그 수로도 따낼 수 있지만 더 늦어요."],
    ["ladder-6", "F3", "그 수로는 축으로 잡을 수 없어요."],
    ["ladder-6", "A9", "그 수는 △ 백 돌을 단수로 몰지 않아요."],
  ])("%s에서 %s에 두면 「%s」", (id, move, text) => {
    const p = find(id);
    const kind = captureWrong(p, puzzleState(p), at(move), 0);
    expect(captureWrongText(kind, p.within)).toBe(text);
  });

  it("마지막 한 번을 남기고 틀리면 「한 번에」라고 한다", () => {
    expect(captureWrongText("notInTime", 1)).toBe(
      "그 수로는 한 번에 따낼 수 없어요.",
    );
  });
});

/** 둘째 수부터의 판 `state`에서 도움말이 참이고, 그대로 두면 맞는 수가 나오는가 */
function hintHolds(p: Capture, state: BadukState, played: number): boolean {
  const solution = solutionOf(p);
  const libsOf = (board: BadukState["board"], t: number) =>
    groupOf(board, t).liberties;
  const targets = targetsOf(p);
  const right = (move: number) => judgeMove(p, state, move, played) !== "wrong";
  const own = libsOf(state.board, targets[0] as number);
  switch (captureMidHint(p, state)) {
    case "take":
      return targets
        .map((t) => libsOf(state.board, t))
        .filter((libs) => libs.length === 1)
        .every((libs) => right(libs[0] as number));
    case "otherLiberty":
      return (
        own.length === 2 &&
        own.includes(solution) &&
        own.filter((l) => l !== solution).every(right)
      );
    case "keepTwo": {
      const good = own.filter(right);
      return (
        own.length === 2 &&
        good.length > 0 &&
        good.every((l) => {
          const hit = tryPlace(state.board, l, 1);
          if (!hit.ok) return false;
          const [exit] = libsOf(hit.board, targets[0] as number);
          const ran = exit === undefined ? null : tryPlace(hit.board, exit, 2);
          return (
            !ran?.ok || libsOf(ran.board, targets[0] as number).length <= 2
          );
        })
      );
    }
  }
}

/** 화면의 백 응수로 닿는 둘째 수부터의 판 가운데 도움말이 맞지 않는 것 */
function badMidHints(p: Capture): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  const walk = (state: BadukState, played: number, line: string) => {
    const key = `${played} ${state.board.join("")}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (played > 0 && !hintHolds(p, state, played)) bad.push(line);
    const libs = targetsOf(p).flatMap((t) => groupOf(state.board, t).liberties);
    const near = libs.flatMap((l) => [l, ...neighbors(l, PUZZLE_SIZE)]);
    for (const move of played === 0 ? [solutionOf(p)] : new Set(near)) {
      if (judgeMove(p, state, move, played) !== "next") continue;
      const mine = step(state, 0, { type: "place", at: move });
      if (!mine.ok) throw new Error(mine.error);
      const theirs = step(mine.state, 1, defenseFor(p, mine.state, played));
      if (!theirs.ok) throw new Error(theirs.error);
      walk(theirs.state, played + 1, `${line} ${pointName(move, PUZZLE_SIZE)}`);
    }
  };
  walk(puzzleState(p), 0, p.id);
  return bad;
}

describe("둘째 수부터 틀렸을 때의 도움말", () => {
  it("화면에서 닿는 도중 판마다 참이고, 그대로 두면 맞는 수다", () => {
    expect(captures.flatMap(badMidHints)).toEqual([]);
  });

  it("먹여치기는 이미 둔 첫 수를 권하지 않는다", () => {
    const p = find("throw-in-1");
    const mine = step(puzzleState(p), 0, {
      type: "place",
      at: solutionOf(p),
    });
    if (!mine.ok) throw new Error(mine.error);
    const theirs = step(mine.state, 1, defenseFor(p, mine.state, 0));
    if (!theirs.ok) throw new Error(theirs.error);
    expect(captureMidHint(p, theirs.state)).toBe("otherLiberty");
  });
});

describe("따내기의 물음과 도움말", () => {
  it("축이 아닌 문제는 흑이 두는 횟수를 묻는다", () => {
    expect(capturePrompt(find("atari-1"))).toBe(
      "두 번 두어 △ 백 돌을 따내세요.",
    );
    expect(capturePrompt(find("net-5"))).toBe(
      "장문으로 네 번 만에 △ 백 돌을 따내세요.",
    );
    const silent = captures.filter(
      (p) => isLadder(p) === /번/.test(capturePrompt(p)),
    );
    expect(silent.map((p) => p.id)).toEqual([]);
  });

  it("장문·먹여치기에서 바로 단수를 치면 백이 뻗어 활로가 둘 넘게 된다", () => {
    const shut: string[] = [];
    for (const p of captures) {
      if (!["net", "blocked-net", "throw-in"].includes(p.theme)) continue;
      const { board } = puzzleState(p);
      const target = targetOf(p);
      for (const side of groupOf(board, target).liberties) {
        if (side === solutionOf(p)) continue;
        const hit = tryPlace(board, side, 1);
        if (!hit.ok) continue;
        const [exit] = groupOf(hit.board, target).liberties;
        const out = exit === undefined ? null : tryPlace(hit.board, exit, 2);
        if (!out?.ok || groupOf(out.board, target).liberties.length < 2)
          shut.push(`${p.id} ${pointName(side, PUZZLE_SIZE)}`);
      }
    }
    expect(shut).toEqual([]);
  });
});
