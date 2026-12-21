// 엑스레이 주된 수순 기준 가운데 탐색이 오래 걸리는 둘(tactic-line-rule.test.ts에서 나눠 동시에 돈다)
import {
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { tacticLine } from "./tactic-gain";
import { type Tactic, tacticsOf } from "./tactics";

const sanMove = (pos: Position, san: string) =>
  legalMoves(pos).find((m) => moveToSan(pos, m) === san) as Move;

function lineOf(fen: string, san: string, tactic: Tactic) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanMove(pos, san);
  expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain(tactic);
  return tacticLine(pos, move, tactic);
}

describe("끌어들이기·엑스레이의 주된 수순 기준: 엑스레이 받기 세기", () => {
  it("엑스레이: 흑이 e5를 되잡지 않고 킹을 옮기면 백은 잡은 나이트를 그대로 가져(받기 직후 폰 둘 넘게 앞섬) 그 받기는 따로 센다", () => {
    const found = lineOf("4R3/4r2k/8/R3n3/8/8/8/7K", "Rxe5", "xray");
    expect(found.missing).toEqual([]);
    expect(found.line?.slice(0, 2)).toEqual(["Rxe5", "Rxe5"]);
  });
});
