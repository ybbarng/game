/*
 * 숫자야구 「고수와 한 판」 미션: ③대로 두는 사람이 공정 규칙으로 컴퓨터 고수와 1,000판(씨앗 1~1,000)을 끝까지 두어 이김·비김·짐을
 * 센다(duel-expert-suite.ts). 7초쯤 걸려 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baseball/duel-expert.strength.ts`로
 * 돈다. 센 값이 `EXPERT_DUEL_FACTS`(docs/60 「고수와 겨루기」 세부)와 같은지 본다. 엔진·컴퓨터·③ 셈을 바꿔 값이 달라지면 그 값과
 * 문서를 함께 고친다.
 *
 * 이 값으로 미션 성공 조건을 「지지 않으면」으로 정했다(2026-12-13 HQ): 이김 27.1%는 대부분 운이고, 지지 않음 70.1%가 셈을 잘
 * 쓰는지에 더 가깝다.
 */
import { describe, expect, it } from "vitest";

import {
  type DuelResult,
  EXPERT_DUEL_FACTS,
  playExpertDuel,
} from "./duel-expert-suite";

declare const console: { log(...args: unknown[]): void };

describe("숫자야구 「고수와 한 판」: ③대로 두면 고수와 몇 판을 이기고 비기고 지나", () => {
  it(`씨앗 1~${EXPERT_DUEL_FACTS.games} 판의 이김·비김·짐이 문서 값과 같다`, () => {
    const started = performance.now();
    const tally: Record<DuelResult, number> = { win: 0, draw: 0, lose: 0 };
    let notLose = 0;
    for (let seed = 1; seed <= EXPERT_DUEL_FACTS.games; seed++) {
      const { result, status } = playExpertDuel(seed);
      tally[result]++;
      // 미션 판정은 지지 않으면 성공이다
      expect(status).toBe(result === "lose" ? "fail" : "success");
      if (status === "success") notLose++;
    }
    console.log(
      `이김 ${tally.win}·비김 ${tally.draw}·짐 ${tally.lose}(미션 성공 ${notLose}), ${Math.round(performance.now() - started)}ms`,
    );
    expect(tally).toEqual({
      win: EXPERT_DUEL_FACTS.win,
      draw: EXPERT_DUEL_FACTS.draw,
      lose: EXPERT_DUEL_FACTS.lose,
    });
  });
});
