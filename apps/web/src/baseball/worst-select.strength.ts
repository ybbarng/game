/*
 * 숫자야구 고급 「평균과 최악」 문제 장면 고르기(worst-select-suite.ts). 세 컴퓨터가 둔 판 1,512개의 장면마다 모든 수(504개)의
 * 가장 큰 묶음과 평균 남는 후보를 세고 지름길 수천 가지를 견주며 바꿔 끼우느라 몇 초 넘게 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baseball/worst-select.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 worst-lessons.test.ts는 기록(worst-bench.json)이 지금 소스 지문에 맞는지, 기록의 문제가 기준을
 * 지나는지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터·셈·고르기를 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다(그 뒤
 * `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { worstSourceHash } from "./question-hash-suite";
import RECORD from "./worst-bench.json";
import { selectWorstProblems, WORST_SELECT } from "./worst-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("숫자야구 고급 「평균과 최악」 문제 장면 고르기", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const problems = selectWorstProblems((line) => console.log(line));
    console.log(
      `문제 ${problems.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({ source: worstSourceHash(), ...WORST_SELECT, problems }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./worst-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
