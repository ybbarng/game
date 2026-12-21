// 엑스레이 주된 수순 기준 가운데 탐색이 오래 걸리는 것(tactic-line-rule.test.ts에서 나눠 동시에 돈다)
import {
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { lineProblems, tacticLine } from "./tactic-gain";
import { type Tactic, tacticsOf } from "./tactics";

const sanMove = (pos: Position, san: string) =>
  legalMoves(pos).find((m) => moveToSan(pos, m) === san) as Move;

function lineOf(fen: string, san: string, tactic: Tactic) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanMove(pos, san);
  expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain(tactic);
  return tacticLine(pos, move, tactic);
}

describe("끌어들이기·엑스레이의 주된 수순 기준: 폰을 잡은 엑스레이", () => {
  it("엑스레이: 잡은 기물이 폰이라 받기 직후 폰 둘에 못 미치면 되잡지 않는 받기도 따로 세지 않는다", () => {
    const fen = "4R3/4r2k/8/R3p3/8/8/8/7K";
    const found = lineOf(fen, "Rxe5", "xray");
    expect(found.missing).toContain("Kg6");
    // 어긋남 글은 되잡지 않는 받기에서 「줄 너머 백 기물의 되잡기」가 아니라 받기 직후 기물 셈을 가리킨다
    const pos = parseFen(`${fen} w - - 0 30`);
    const problems = lineProblems(
      pos,
      sanMove(pos, "Rxe5"),
      "xray",
      found.line ?? undefined,
      found,
    );
    expect(problems).toContain(
      "Kg6 뒤 받기 직후 기물 셈이 처음 판보다 폰 둘에 못 미침",
    );
  });
});
