// 남은 평균 던지기(pieceDistance)가 지나온 길까지 보는지, 평가와 중수가 말의 지나온 길을 넘기는지 확인한다.
import { createRng } from "@game/mighty-engine";
import {
  createYutScenario,
  HOME,
  type Position,
  STANDARD_RULES,
  type ThrowValue,
  travel,
  viewOf,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { yutIntermediateBot } from "./bots";
import {
  evaluate,
  hitChance,
  pieceDistance,
  pieceProgress,
  sideProgress,
} from "./evaluate";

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

  it("중수는 걸 하나로 뒷모 지름길로 와 방에 선 말을 참먹이에 보내기보다 4번 칸 말을 7번 칸으로 민다(방 말의 지나온 길을 넘겨야 갈린다)", () => {
    // 방 말을 참먹이로: 2.044 → 1.045(0.999 나아감). 4번 칸 말을 7번 칸으로: 1.043 나아감.
    // 지나온 길을 빼고 방을 모 지름길 쪽(2.112)으로 재면 방 말이 1.067 나아가 그쪽을 고른다
    const center = arrive([4, 4, 2, 3]);
    const four = arrive([4]);
    const state = createYutScenario({
      pieces: [
        { side: 0, point: four.point, trail: four.trail },
        { side: 0, point: center.point, trail: center.trail },
      ],
      pending: [3],
    });
    const action = yutIntermediateBot.decide(viewOf(state, 0), createRng(1));
    expect(action).toEqual({ type: "move", value: 3, from: four.point });
  });

  it("평가의 잡힐 위험은 묶음의 지나온 길로 잃을 몫을 잰다", () => {
    // 뒷모 지름길로 와 방에 선 내 말을, 뒷모 지름길 첫 칸의 상대 말이 개로 잡을 수 있다. 다음은 내 차례라 상대 무게 0.3
    const mine = arrive([4, 4, 2, 3]);
    const theirs = arrive([4, 4, 2, 1]);
    const state = {
      pieces: [
        { side: 0, point: mine.point, trail: mine.trail },
        { side: 1, point: theirs.point, trail: theirs.trail },
      ],
      rules: RULES,
      turn: 0,
    };
    const risk = hitChance(state.pieces, 1, mine.point, RULES);
    expect(risk).toBeGreaterThan(0);
    expect(evaluate(state, 0)).toBeCloseTo(
      sideProgress(state.pieces, 0, RULES) -
        sideProgress(state.pieces, 1, RULES) -
        0.3 * risk * pieceProgress(state.pieces[0] as Position, RULES),
      9,
    );
    // 지나온 길을 빼고 재면 값이 다르다(이 시험이 지나온 길을 넘기는지 가른다)
    expect(
      pieceProgress(state.pieces[0] as Position, RULES) -
        pieceProgress({ point: mine.point }, RULES),
    ).toBeGreaterThan(0.05);
  });

  it("지나온 길이 없는 말(장면의 말)은 그 점의 지나온 길 없는 자리로, 판에 없는 말은 처음 값으로 잰다", () => {
    expect(pieceDistance({ point: 10 }, RULES)).toBe(
      pieceDistance({ point: 10, trail: [] }, RULES),
    );
    expect(pieceProgress({ point: HOME }, RULES)).toBe(0);
    expect(pieceDistance({ point: HOME }, RULES)).toBeCloseTo(7.537, 3);
  });
});
