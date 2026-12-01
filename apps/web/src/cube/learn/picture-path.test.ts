import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { centerTwistAlgorithm } from "@game/cube-scramble";
import { describe, expect, it } from "vitest";

import { centerTurnsToFix, pictureSolved } from "../picture/centers";
import {
  CENTER_ADJACENT,
  CENTER_ADJACENT_BACK,
  CENTER_HALF,
  CENTER_OPPOSITE,
  CENTER_OPPOSITE_BACK,
  centerRuleMoves,
  SWAP_LAYERS,
  turnCount,
} from "./picture-path";
import { CENTER_RULE_TURNS } from "./solve-map";

const at = (alg: string) => applyMoves(3, solvedCube(3), parseMoves(3, alg));

/** 조각은 맞고 센터만 `turns`(시계 방향 90° 횟수, U R F D L B)만큼 돈 상태 */
const twisted = (turns: number[]) => at(centerTwistAlgorithm(turns));

/** 짝 조건(합이 짝수)을 채우는 센터 방향 2048가지 */
function allCenterStates(): number[][] {
  const out: number[][] = [];
  for (let k = 0; k < 4 ** 6; k++) {
    const t = [0, 1, 2, 3, 4, 5].map((i) => Math.floor(k / 4 ** i) % 4);
    if (t.reduce((a, b) => a + b, 0) % 2 === 0) out.push(t);
  }
  return out;
}

describe("강이 가르치는 공식(조각은 제자리, 센터만 돈다)", () => {
  // 고칠 양 = 공식이 돌린 양의 반대(시계 방향 횟수, U R F D L B)
  it.each([
    ["반 바퀴: 윗면 반 바퀴", CENTER_HALF, [2, 0, 0, 0, 0, 0]],
    [
      "맞은편: 윗면 시계, 아랫면 시계 반대",
      CENTER_OPPOSITE,
      [3, 0, 0, 1, 0, 0],
    ],
    ["맞은편 거꾸로", CENTER_OPPOSITE_BACK, [1, 0, 0, 3, 0, 0]],
    ["이웃: 앞면 시계, 윗면 시계 반대", CENTER_ADJACENT, [1, 0, 3, 0, 0, 0]],
    ["이웃 거꾸로", CENTER_ADJACENT_BACK, [3, 0, 1, 0, 0, 0]],
  ])("%s", (_, alg, fix) => {
    expect(centerTurnsToFix(at(alg))).toEqual(fix);
  });

  it("맞은편 공식의 여섯 수는 두 번 치면 제자리이고, 사이에 U를 끼우면 조각만 보면 D와 같다(강 글)", () => {
    expect(pictureSolved(at(`${SWAP_LAYERS} ${SWAP_LAYERS}`))).toBe(true);
    expect(at(`${SWAP_LAYERS} U ${SWAP_LAYERS}`).perm).toEqual(at("D").perm);
  });
});

describe("강 규칙으로 센터 방향 맞추기", () => {
  it("센터 방향 2048가지를 모두 맞춘다", () => {
    let total = 0;
    const states = allCenterStates();
    expect(states).toHaveLength(2048);
    for (const t of states) {
      const s = twisted(t);
      const moves = centerRuleMoves(s);
      expect(
        pictureSolved(applyMoves(3, s, parseMoves(3, moves.join(" ")))),
      ).toBe(true);
      total += turnCount(moves);
    }
    // 지도 고리에 붙인 잰 평균 수(센터 방향은 조각을 맞춘 뒤 2048가지가 고르게 나온다)
    expect(Math.round(total / states.length)).toBe(CENTER_RULE_TURNS);
  });

  it("다 맞은 큐브에는 아무것도 치지 않는다", () => {
    expect(centerRuleMoves(solvedCube(3))).toEqual([]);
  });
});
