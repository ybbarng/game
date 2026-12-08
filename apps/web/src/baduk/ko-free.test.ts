// 판 되풀이 검사(ko-free.ts)가 패 모양을 잡고, 되풀이가 없는 자리는 통과시키는지 본다.
import { pointAt } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { koFree } from "./ko-free";

const SIZE = 9;
const boardOf = (black: string[], white: string[]) => {
  const b = new Array(SIZE * SIZE).fill(0);
  for (const s of black) b[pointAt(s, SIZE)] = 1;
  for (const s of white) b[pointAt(s, SIZE)] = 2;
  return b;
};
const at = (names: string[]) => names.map((n) => pointAt(n, SIZE));

describe("판 되풀이 검사", () => {
  it("패 모양(서로 한 점씩 되따낼 수 있는 자리)이 생기는 자리는 걸린다", () => {
    // 흑 C4·D3·D5에 둘러싸인 백 D4를 흑이 E4에 두어 따내면, 백이 D4에 다시 두어 E4 한 점을 되따낼 수 있다
    const board = boardOf(["C4", "D3", "D5"], ["D4", "E3", "E5", "F4"]);
    expect(koFree(board, at(["E4", "D4"]))).toBe(false);
  });

  it("두 편이 어떤 차례로 두어도 같은 판이 다시 나오지 않는 자리는 통과한다", () => {
    const board = boardOf(["A2", "B2"], ["A3", "B3", "C3"]);
    expect(koFree(board, at(["A1", "B1"]))).toBe(true);
  });
});
