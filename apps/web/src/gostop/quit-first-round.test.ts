// @vitest-environment node
/** 고스톱 암호화방: 첫 판 도중에 방장이 그만두면, 참가자는 끝 화면의 점수를 게임을 시작할 때의 점수와 견준다 */
import {
  createMatch,
  GOSTOP3_RULES,
  type GostopRules,
  MATGO_RULES,
} from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { STANDING_MISMATCH, standingProblem } from "@/net/fair-verify";

import { gostopRoomKit } from "./fair-table";

/** 시작 점수를 만드는 데는 참가자 기기의 판이 쓰이지 않는다 */
const game = gostopRoomKit.fairTable.replay({
  kit: gostopRoomKit,
  seat: {},
  verifyContext: {},
} as never);

const problem = (rules: GostopRules, seed: number, scores: number[]) =>
  standingProblem({
    game,
    rules,
    seed,
    seat: 1,
    verified: undefined,
    finalView: { scores, history: [] },
  });

/** 엔진이 이 시드로 섞은 패는 총통이라 나누자마자 점수가 난다. 암호화방의 진짜 패와는 다른 패다 */
describe.each([
  { name: "맞고", rules: MATGO_RULES, seed: 17, start: [0, 0] },
  { name: "셋이 하는 판", rules: GOSTOP3_RULES, seed: 179, start: [0, 0, 0] },
])("$name: 엔진이 시드로 섞은 패가 총통이어도", ({ rules, seed, start }) => {
  it("정직한 방장의 0점을 틀렸다고 하지 않는다", () => {
    expect(createMatch(rules, seed).state.history).toHaveLength(1);
    expect(problem(rules, seed, start)).toBeNull();
  });

  it("부풀린 점수는 짚는다", () => {
    expect(problem(rules, seed, start.with(0, 50))).toBe(STANDING_MISMATCH);
  });
});
