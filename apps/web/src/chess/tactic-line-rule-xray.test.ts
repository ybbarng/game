// 엑스레이 주된 수순 기준 가운데 흑의 모든 받기를 탐색하는 것(나머지는 tactic-line-rule.test.ts).
// 받기 × 백의 수마다 탐색해 판의 기물이 갈 수 있는 칸 수가 시간을 정하므로, 룩 대신 비숍을 쓰고 백 킹을 구석에 둔 작은 판으로 본다.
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
    // 흑 비숍 c7이 e5를 지키고, 그 너머 b8 백 비숍이 되잡는다. 흑이 e5 대신 b8을 잡으면 그 직후에는 백이 앞서지
    // 않지만, 백이 그 비숍을 되잡아 폰 둘 넘게 앞선다. 이렇게 옮긴 기물을 되잡는 받기도 백이 앞선 것으로 세는지 함께 본다
    const found = lineOf("KB6/2b4k/8/4n3/8/2B5/8/8", "Bxe5", "xray");
    expect(found.missing).toEqual([]);
    expect(found.line?.slice(0, 2)).toEqual(["Bxe5", "Bxe5"]);
  });
});
