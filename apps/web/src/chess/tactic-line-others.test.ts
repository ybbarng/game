// 자료가 정한 다른 받기의 백 수(`picked`의 `others`)를 받아들이는 조건. 한 번 셈하는 데 1초가 넘어 파일을 따로 둔다.
import { type Move, parseFen, sanToMove } from "@game/chess-engine";
import { expect, it } from "vitest";

import { lineMore } from "./tactic-gain";

it("다른 받기의 백 수는 기물 셈으로 값이 같은 수로만 바꾼다", () => {
  // Bf3+에 흑이 Rxf3으로 받은 수순. 스스로 고르면 Rg2에는 Bxg2+, Kg1에는 Bxe3+다. Rb2는 비숍을 잡지 않아 값이 작다
  const pos = parseFen("8/8/1B6/1R2K3/8/4b1r1/8/3B3k w - - 0 30");
  const move = sanToMove(pos, "Bf3+") as Move;
  const { others } = lineMore(pos, move, ["Rxf3", "Ke4"], "interference", {
    others: [
      ["Rg2", "Bxe3"],
      ["Kg1", "Rb2"],
    ],
  });
  expect(others).toEqual([
    ["Rg2", "Bxe3"],
    ["Kg1", "Bxe3+"],
    ["Kh2", "Bxe3"],
  ]);
});
