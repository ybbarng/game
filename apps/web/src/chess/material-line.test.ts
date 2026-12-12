// @vitest-environment node
// 기물 값만 세는 탐색(material-line.ts): 체크를 받은 편은 잡기만 이어 보는 끝 탐색에서도 그 자리에서 멈추지 않고 모든 받기를 본다.
import { parseFen, sanToMove } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { MATERIAL_MATE, materialGain, materialValue } from "./material-line";

describe("기물 값만 세는 탐색", () => {
  it("체크를 받은 편은 끝 탐색에서 멈춰 기물 값을 받지 않는다: 하나뿐인 막기 Qb8 뒤 Rxb8이 메이트라 흑 값은 메이트다", () => {
    // 흑 차례, 룩 a8의 체크. 흑은 Qb8로 막을 수밖에 없고 백이 Rxb8로 잡으면 메이트다(넉 수 앞이 아니라 끝 탐색에서 생기는 메이트)
    const pos = parseFen("R6k/6pp/8/8/8/8/1q6/6K1 b - - 0 1");
    expect(materialValue(pos, 0)).toBeLessThanOrEqual(-MATERIAL_MATE / 2);
  });

  it("지키는 이 없는 퀸을 잡는 수는 퀸 값(900)을 얻는다", () => {
    const pos = parseFen("7k/8/8/3q4/8/8/8/3RK3 w - - 0 1");
    const move = sanToMove(pos, "Rxd5");
    expect(move).not.toBeNull();
    expect(materialGain(pos, move as NonNullable<typeof move>)).toBe(900);
  });
});
