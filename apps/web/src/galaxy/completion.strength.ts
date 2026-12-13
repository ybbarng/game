/*
 * 중급 「별자리 완성이 승부」 설명 글의 bench 숫자(completion-bench-suite.ts). 1,000판에 약 18초(2026-12-09 이 맥에서 잼)가 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/galaxy/completion.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 tutorial-complete.test.ts는 기록(completion-bench.json)이 지금 소스 지문에 맞는지,
 * 설명 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·bench 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 새 기록 JSON을 찍으니 그것으로
 * 기록 파일을 바꾼다. 그냥 돌리면 다시 재어 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";

import RECORD from "./completion-bench.json";
import {
  COMPLETION_GAMES,
  COMPLETION_SEED,
  measureCompletion,
} from "./completion-bench-suite";
import { completionSourceHash } from "./completion-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("별자리 완성과 1등(컴퓨터 중수 넷, 기본 판)", () => {
  it(UPDATE ? "기록 JSON을 찍는다" : "다시 재면 기록과 같다", () => {
    const started = performance.now();
    const result = measureCompletion(COMPLETION_GAMES, COMPLETION_SEED);
    console.log(
      `${COMPLETION_GAMES}판, ${Math.round(performance.now() - started)}ms`,
    );
    const record = { source: completionSourceHash(), ...result };
    if (UPDATE) console.log(`COMPLETION-JSON ${JSON.stringify(record)}`);
    else expect(record).toEqual(RECORD);
  });
});
