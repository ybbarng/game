/*
 * 하트 초급 1 「무엇을 넘길까」 장면 고르기(pass-select-suite.ts). 고수 컴퓨터가 장면마다 추측 판을 끝까지 둬 보느라 무거워
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/hearts/pass-select.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 pass-lessons.test.ts는 기록(pass-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면이 정석으로
 * 닫히는지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터·정석 술어·고르기를 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다(그 뒤
 * `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import RECORD from "./pass-bench.json";
import { passSourceHash } from "./pass-hash-suite";
import { PASS_SELECT, selectPass } from "./pass-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("하트 초급 1 장면 고르기", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const picked = selectPass((line) => console.log(line));
    console.log(
      `장면 ${picked.picks.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    console.log(JSON.stringify(picked.survey));
    console.log(JSON.stringify(picked.shortcuts));
    const record = JSON.parse(
      JSON.stringify({ source: passSourceHash(), ...PASS_SELECT, ...picked }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./pass-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
