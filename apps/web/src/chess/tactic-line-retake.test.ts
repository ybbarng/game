// 자료가 정한 해설 수순(`picked`) 가운데 정답 칸을 되잡는 받기. 판 하나를 읽는 데 1초가 넘어 `tactic-line-picked.test.ts`와
// 나눠 동시에 돈다.
import { parseFen, sanToMove } from "@game/chess-engine";
import { expect, it } from "vitest";

import { tacticLine } from "./tactic-gain";

it("정답 칸을 되잡는 받기는 흑에게 가장 좋은 받기가 아니어도 받아들인다", () => {
  // 백 비숍이 d5의 나이트를 잡는다. 흑은 Nd6+로 받는 편이 낫지만, 과부하는 룩이 되잡고 b7을 내주는 수순에서 보인다
  const pos = parseFen("1R6/1n3K1k/8/1r1n4/8/8/6B1/8 w - - 0 30");
  const move = sanToMove(pos, "Bxd5");
  if (!move) throw new Error("Bxd5를 둘 수 없다");
  // 가장 좋은 받기가 아니라 「여럿 가운데 하나」(some)라고도 하지 않는다
  expect(tacticLine(pos, move, "overload", ["Rxd5", "Rxb7"]).line).toEqual([
    "Rxd5",
    "Rxb7",
  ]);
});
