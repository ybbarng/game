// 양쪽 모든 수 읽기(forced-win-suite.ts)를 출처 판으로 본다.
// 판: Nosovsky·Sokolsky 『Renju for Beginners』 2.3절 그림 8 왼쪽 아래(흑 c4·e4·e3·f2·d1, 백 d5·d3·d2, 판의 나머지는 비움).
// 출처 글: 백은 d6(C)에 두어 d4(Z)를 다섯 자리로 하는 넷을 노리고, d4는 흑에게 3·3 금지라 막을 수 없다.
// 흑은 노린 자리 d6을 먼저 차지하거나(첫째 방법), A 자리에 두어 d4를 4·3으로 바꾸거나(둘째),
// B(a7)에 두어 대각선 셋을 장목밖에 안 되는 거짓 셋으로 바꿔(셋째) 빠져나온다.
import {
  type Cell,
  emptyBoard,
  forbiddenReason,
  pointAt,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { forcedWin, forcedWinAfter, playable } from "./forced-win-suite";

function boardOf(black: readonly string[], white: readonly string[]): Cell[] {
  const b = emptyBoard();
  for (const p of black) b[pointAt(p)] = 1;
  for (const p of white) b[pointAt(p)] = 2;
  return b;
}

const FIG8 = boardOf(["C4", "E4", "E3", "F2", "D1"], ["D5", "D3", "D2"]);
const placed = (b: readonly Cell[], at: string, s: 1 | 2): Cell[] => {
  const next = [...b];
  next[pointAt(at)] = s;
  return next;
};

/** 출처가 든 빠져나오는 자리: 노린 자리 C, 4·3으로 바꾸는 A 여섯, 거짓 셋으로 바꾸는 B */
const ESCAPES = ["D6", "A4", "B4", "F4", "G4", "B6", "C5", "G1", "A7"];

describe("출처 그림 8 왼쪽 아래", () => {
  it("d4는 지금 흑에게 3·3 금지다", () => {
    expect(forbiddenReason(FIG8, pointAt("D4"), 1, "renju")).toBe("3·3");
  });

  it("백이 둘 차례라면 렌주에서는 두 수(d6, d4) 안에 이기고, 흑에게 금지가 없는 자유 규칙에서는 못 이긴다", () => {
    expect(forcedWin(FIG8, 2, "renju", 2).wins).toBe(true);
    expect(forcedWin(FIG8, 2, "free", 2).wins).toBe(false);
    expect(forcedWin(FIG8, 2, "free", 3).wins).toBe(false);
  });

  it.each(ESCAPES)(
    "흑이 %s에 두면 백은 무엇을 두어도 세 수 안에 이기지 못한다",
    (at) => {
      expect(forcedWin(placed(FIG8, at, 1), 2, "renju", 3).wins).toBe(false);
    },
  );

  it("흑이 A·B 자리에 두면 d4는 더 이상 금지가 아니다(4·3, 거짓 셋)", () => {
    for (const at of ESCAPES.filter((p) => p !== "D6"))
      expect(
        forbiddenReason(placed(FIG8, at, 1), pointAt("D4"), 1, "renju"),
      ).toBeNull();
  });

  it("흑이 먼 곳(o15)이나 d4 둘레의 다른 자리(e5)에 두면 백이 두 수 안에 이긴다", () => {
    for (const at of ["O15", "E5"])
      expect(forcedWin(placed(FIG8, at, 1), 2, "renju", 2).wins).toBe(true);
  });

  it("흑이 둘 수 있는 자리마다 따져도, 백이 세 수 안에 못 이기게 하는 자리는 출처가 든 아홉뿐이다", () => {
    const holds = playable(FIG8, 1, "renju").filter(
      (at) => !forcedWin(placedAt(FIG8, at), 2, "renju", 3).wins,
    );
    expect(holds.sort((p, q) => p - q)).toEqual(
      ESCAPES.map(pointAt).sort((p, q) => p - q),
    );
  });
});

describe("둘 수 있는 자리(금지 판정을 건너뛰는 거르기가 금지를 놓치지 않는다)", () => {
  /** 가운데 줄(8)에 글자 그림을 놓는다. X 흑, O 백, ? 물을 자리 */
  function line(pattern: string): { board: Cell[]; at: number } {
    const board = emptyBoard();
    let at = -1;
    [...pattern.replaceAll(" ", "")].forEach((ch, i) => {
      const q = 7 * 15 + 3 + i;
      if (ch === "X") board[q] = 1;
      if (ch === "O") board[q] = 2;
      if (ch === "?") at = q;
    });
    return { board, at };
  }

  // 엔진 시험(board.test.ts)과 출처 정의의 한 줄 4·4 꼴, 그리고 장목
  it.each([
    ["X . X X ? . X", "4·4"],
    ["X X X . ? . X X X", "4·4"],
    ["X X ? X X X", "장목"],
  ])("%s: 흑에게 %s 금지라 둘 수 있는 자리에서 빠진다", (pattern, reason) => {
    const { board, at } = line(pattern);
    expect(forbiddenReason(board, at, 1, "renju")).toBe(reason);
    expect(playable(board, 1, "renju")).not.toContain(at);
    expect(playable(board, 1, "free")).toContain(at);
  });
});

describe("읽기의 기본", () => {
  it("다섯 자리가 있으면 한 수, 열린 셋이면 두 수(열린 넷, 다섯)로 이기고 한 수로는 못 이긴다", () => {
    const b = boardOf(["E8", "F8", "G8", "H8"], ["E9", "F9", "G9"]);
    expect(forcedWin(b, 1, "renju", 1).wins).toBe(true);
    const c = boardOf(["E8", "F8", "G8"], ["A1", "B1", "C1"]);
    expect(forcedWin(c, 1, "renju", 1).wins).toBe(false);
    expect(forcedWin(c, 1, "renju", 2).wins).toBe(true);
  });

  it("막는 쪽이 먼저 다섯을 만들 수 있으면 공격하는 쪽은 진다", () => {
    // 흑 열린 셋(두 수면 이긴다)이지만, 백에게 다섯 자리가 있어 흑은 그 자리를 막아야 한다
    const b = boardOf(["E8", "F8", "G8", "A15"], ["B2", "C2", "D2", "E2"]);
    expect(forcedWin(b, 1, "renju", 2).wins).toBe(false);
  });

  it("이미 다섯 자리가 있는 판: 그 자리에 두면 바로 이기고, 다른 곳에 두면 상대가 그 자리를 막는다", () => {
    const b = boardOf(["A8", "B8", "C8", "D8"], ["A1", "B1", "C1"]);
    expect(forcedWinAfter(b, 1, "free", pointAt("E8"), 1).wins).toBe(true);
    expect(forcedWinAfter(b, 1, "free", pointAt("O15"), 2).wins).toBe(false);
    // 다른 곳에 둔 수가 다섯 자리를 하나 더 만들면(아래가 백 G9로 막힌 세로 G10·G11·G12 + G13, 다섯 자리 G14 하나)
    // 앞서 있던 E8과 함께 둘이라 상대는 둘 다 막지 못한다
    const c = boardOf(
      ["A8", "B8", "C8", "D8", "G10", "G11", "G12"],
      ["G9", "A1", "B1"],
    );
    expect(forcedWinAfter(c, 1, "free", pointAt("G13"), 2).wins).toBe(true);
  });

  it("흑이 둔 뒤 백의 모든 응수를 따진다: 흑의 4·3은 두 수 뒤 이긴다", () => {
    // 흑 h8에 두면 가로 넷(e8·f8·g8·h8, d8 백)과 세로 열린 셋(h9·h10)이 함께 생긴다
    const b = boardOf(["E8", "F8", "G8", "H9", "H10"], ["D8", "A1", "B1"]);
    expect(forcedWinAfter(b, 1, "renju", pointAt("H8"), 3).wins).toBe(true);
    expect(forcedWinAfter(b, 1, "renju", pointAt("H8"), 2).wins).toBe(false);
  });
});

function placedAt(b: readonly Cell[], at: number): Cell[] {
  const next = [...b];
  next[at] = 1;
  return next;
}
