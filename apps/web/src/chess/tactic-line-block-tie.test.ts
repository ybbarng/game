// 끼어든 기물을 잡는 받기의 수순(`LineMore.block`)을 두 수 더 이을 때, 값이 같은 흑의 수 가운데 끼운 칸에서 되잡는 수를 든다.
// 되잡기 때문에 잇는데 다른 수를 보이면 왜 잇는지 알 수 없다(2026-12-30 리뷰). 나머지 규칙은 tactic-line-block.test.ts
import { parseFen, sanToMove } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { lineMore } from "./tactic-gain";
import type { MainLine } from "./tactics";

function block(fen: string, san: string, line: MainLine) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanToMove(pos, san);
  if (!move) throw new Error(`${san}을 둘 수 없다`);
  return lineMore(pos, move, line, "interference").block;
}

describe("값이 같은 흑의 수가 여럿이면 끼운 칸에서 되잡는 수를 든다", () => {
  it("나이트(f5)를 피하는 수가 먼저 나와도 킹으로 되잡는다", () => {
    expect(
      block("8/3B4/8/q4n2/Nk6/8/7K/6B1", "Bc5+", ["Kc4", "Be6+", "some"]),
    ).toEqual(["Qxc5", "Nxc5", "Kxc5", "Bxf5"]);
  });

  it("더 비싼 룩(a6)을 잡는 수와 값이 같아도 되잡는 수가 먼저다", () => {
    expect(
      block("6B1/7K/R7/Nk6/q4n2/6B1/1r6/8", "Bc4+", ["Kc5", "Bxf4", "some"]),
    ).toEqual(["Qxc4", "Nxc4", "Kxc4", "Bxf4"]);
  });
});
