// 세 자리·1~9의 비밀 수 504개를 컴퓨터 세 단계가 모두 풀어, 맞히기까지 물은 횟수의 평균·가장 많은 수를 잰다.
// 난수(입문·중수의 고르기, 고수의 첫 수)는 비밀 수마다 씨앗을 정해 늘 같은 결과가 나온다.
// 잰 값은 docs/60-curriculum-baseball.md 1절 「컴퓨터 단계」 줄에 옮겨 둔 것이다. 컴퓨터를 바꿔 값이 달라지면 문서도 고친다.
import {
  allNumbers,
  cluesOf,
  createBaseballScenario,
  PUZZLE_RULES,
  pendingSeats,
  step,
  viewOf,
} from "@game/baseball-engine";
import { createRng } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  type BaseballBot,
  baseballBeginnerBot,
  baseballExpertBot,
  baseballIntermediateBot,
} from "./bots";

/** 비밀 수를 정해 둔 퍼즐 한 판을 `bot`이 풀기까지 물은 횟수 */
function solve(bot: BaseballBot, secret: string, seed: number): number {
  let state = createBaseballScenario({ rules: PUZZLE_RULES, secret });
  const rng = createRng(seed);
  for (let guard = 0; guard < 1000; guard++) {
    // 묻기(play)와 답하기(answer)를 오가다 맞히면 공개·판 끝으로 넘어간다
    if (state.phase !== "play" && state.phase !== "answer")
      return cluesOf(state, 0).length;
    const seat = pendingSeats(state)[0];
    if (seat === undefined) throw new Error("둘 자리가 없다");
    const result = step(state, seat, bot.decide(viewOf(state, seat), rng));
    if (!result.ok) throw new Error(`${bot.name}: ${result.error}`);
    state = result.state;
  }
  throw new Error("판이 끝나지 않는다");
}

/** 504개 모두 풀어 평균(소수 둘째 자리)과 가장 많이 물은 횟수 */
function measure(bot: BaseballBot) {
  const secrets = allNumbers(PUZZLE_RULES);
  const counts = secrets.map((secret, i) => solve(bot, secret, i + 1));
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  return { mean: mean.toFixed(2), max: Math.max(...counts) };
}

describe("세 자리·1~9 비밀 수 504개를 모두 푼 횟수(문서 1절 값)", () => {
  it("입문은 평균 5.23번, 가장 많이 10번", () => {
    expect(measure(baseballBeginnerBot)).toEqual({ mean: "5.23", max: 10 });
  });

  it("중수는 평균 4.81번, 가장 많이 8번", () => {
    expect(measure(baseballIntermediateBot)).toEqual({ mean: "4.81", max: 8 });
  });

  it("고수는 평균 4.67번, 가장 많이 6번", () => {
    expect(measure(baseballExpertBot)).toEqual({ mean: "4.67", max: 6 });
  });
});
