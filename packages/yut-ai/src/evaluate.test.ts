// 남은 평균 던지기(pieceDistance)가 지나온 길까지 보는지 확인한다.
import {
  HOME,
  type Position,
  STANDARD_RULES,
  type ThrowValue,
  travel,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { pieceDistance, pieceProgress } from "./evaluate";

const RULES = STANDARD_RULES;

/** 판에 없는 말에서 결과를 차례로 써서 닿은 자리(지나온 길까지 엔진 그대로) */
function arrive(via: readonly ThrowValue[]): Position {
  let pos: Position = { point: HOME, trail: [] };
  for (const value of via) {
    const moved = travel(pos, value, RULES.landOnHome);
    if (!moved || moved.finished) throw new Error(`닿을 수 없는 길: ${via}`);
    pos = moved.to;
  }
  return pos;
}

describe("pieceDistance는 지나온 길까지 본다", () => {
  it("같은 방이라도 뒷모 지름길로 온 말과 모 지름길로 온 말은 빽도로 돌아가는 곳이 달라 값이 다르다", () => {
    const viaBackMo = arrive([4, 4, 2, 3]);
    const viaMo = arrive([5, 3]);
    expect(viaBackMo.point).toBe(viaMo.point);
    // 뒷모 쪽에서 왔으면 빽도로 뒷모 지름길 칸에 서고, 그 칸에서는 다시 방을 지나 참먹이로 곧장 간다
    expect(pieceDistance(viaBackMo, RULES)).toBeCloseTo(2.044, 3);
    expect(pieceDistance(viaMo, RULES)).toBeCloseTo(2.112, 3);
  });

  it("바깥 길로 와 뒷모 칸에 멈춘 말은 빽도로 9번 칸에 가는 길까지 넣어 3.303번이다", () => {
    expect(pieceDistance(arrive([4, 4, 2]), RULES)).toBeCloseTo(3.303, 3);
  });

  it("지나온 길이 없는 말(장면의 말)은 그 점의 지나온 길 없는 자리로, 판에 없는 말은 처음 값으로 잰다", () => {
    expect(pieceDistance({ point: 10 }, RULES)).toBe(
      pieceDistance({ point: 10, trail: [] }, RULES),
    );
    expect(pieceProgress({ point: HOME }, RULES)).toBe(0);
    expect(pieceDistance({ point: HOME }, RULES)).toBeCloseTo(7.537, 3);
  });
});
