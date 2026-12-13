/*
 * 고스톱 「폭탄 뒤 더미만 뒤집을까」 장면 고르기(flip-select-suite.ts). 판을 수천 번 두고 장면마다 굴려 보느라 이 맥에서 약
 * 6초 걸려 단위 시험 묶음(파일 하나 2초 안쪽)에 두지 않고 `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/gostop/learn/flip.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 flip-lessons.test.ts는 기록(flip-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려 보기
 * 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다(그 뒤
 * `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./flip-bench.json";
import { flipSourceHash } from "./flip-hash-suite";
import { FLIP_SELECT, selectFlip } from "./flip-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("고스톱 폭탄 뒤 더미만 뒤집을까 장면 고르기(컴퓨터 중수 둘이 둔 맞고 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const problems = selectFlip(FLIP_SELECT, (line) => console.log(line));
    console.log(
      `문제 ${problems.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({ source: flipSourceHash(), ...FLIP_SELECT, problems }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./flip-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
