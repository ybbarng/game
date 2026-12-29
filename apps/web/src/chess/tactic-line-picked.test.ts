// 자료가 정한 해설 수순(`picked`)을 받아들이는 조건. 문제 묶음의 다섯은 오래 걸려 bench(tactics-material.strength.ts)가 보고,
// 여기서는 기물이 적은 판으로 받아들이는 것과 거절하는 것을 하나씩 본다. 한 번 셈하는 데 1초가 넘는 둘은 파일을 나눴다
// (tactic-line-retake.test.ts, tactic-line-others.test.ts).
import { parseFen, sanToMove } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { lineMore, tacticLine } from "./tactic-gain";
import type { MainLine } from "./tactics";

function board(fen: string, san: string) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanToMove(pos, san);
  if (!move) throw new Error(`${san}을 둘 수 없다`);
  return { pos, move };
}

describe("자료가 정한 해설 수순(picked)", () => {
  // 퀸이 킹(h8)과 비숍(f1)을 함께 노린다. 흑이 어떻게 받아도 값이 같아, 스스로 고르면 Kg7 Qxf1이다
  const { pos, move } = board("7k/8/8/P2Q4/8/1K6/8/5b2", "Qh1+");

  it("값이 가장 크지 않아도 함께 노린 기물을 잡아 이득이 남는 백 수면 받아들인다", () => {
    // 룩이 킹(g2)과 비숍(g8)·나이트(e5)를 함께 노린다. 스스로 고르면 더 비싼 비숍을 잡는 Rxg8이다
    const three = board("6b1/8/3K4/4n2R/8/7P/6k1/8", "Rg5+");
    const { line } = tacticLine(three.pos, three.move, "fork", [
      "Kxh3",
      "Rxe5",
    ]);
    expect(line).toEqual(["Kxh3", "Rxe5"]);
  });

  it("전술이 말하는 수가 아니어도 그 받기 뒤 값이 가장 큰 백 수면 받아들인다", () => {
    // 비숍을 바로 잡지 않고 체크부터 해도 다음 수에 잡는다
    const { line } = tacticLine(pos, move, "fork", ["Kg8", "Qg1+"]);
    expect(line).toEqual(["Kg8", "Qg1+", "every"]);
  });

  it("둘 수 있지만 흑이 더 잃고 되잡기도 아닌 받기면 받아들이지 않고 스스로 고른 수순을 쓴다", () => {
    // Kh2는 폰(h3)을 잡지 않아 Kxh3보다 더 잃는다
    const three = board("6b1/8/3K4/4n2R/8/7P/6k1/8", "Rg5+");
    const { line } = tacticLine(three.pos, three.move, "fork", ["Kh2", "Rxg8"]);
    expect(line).toEqual(["Kxh3", "Rxg8"]);
  });

  it("노린 비숍을 잡지 않아 값이 떨어지는 백 수면 받아들이지 않고 스스로 고른 수순을 쓴다", () => {
    const { line } = tacticLine(pos, move, "fork", ["Kg8", "Qd5+"]);
    expect(line).toEqual(["Kg7", "Qxf1", "every"]);
  });
});

describe("자료가 정한 되찾기(picked의 regain)", () => {
  const { pos, move } = board("7k/8/8/8/6RB/5K2/7q/8", "Bf6+");
  const line: MainLine = ["Kh7", "Rh4+"];

  it("탐색이 고른 수순을 흑의 수에서 멈춘 것은 받아들인다", () => {
    expect(
      lineMore(pos, move, line, "fork", { regain: ["Qxh4"] }).regain,
    ).toEqual(["Qxh4"]);
  });

  it("탐색이 고른 것과 다른 수순은 받아들이지 않는다", () => {
    expect(
      lineMore(pos, move, line, "fork", { regain: ["Kg8"] }).regain,
    ).toEqual(["Qxh4", "Bxh4"]);
  });
});
