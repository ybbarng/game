/*
 * 고스톱 「복기」 「나쁜 수 찾기」 장면 고르기(review-select-suite.ts). 판을 수만 번 두고 후보마다 굴려 보느라 몇 분 넘게 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/gostop/learn/review.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 review-lessons.test.ts는 기록(review-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려
 * 보기 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다(그 뒤 `pnpm exec biome format --write`).
 * 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./review-bench.json";
import { reviewSourceHash } from "./review-hash-suite";
import { byConcept, REVIEW_SELECT, selectReview } from "./review-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("고스톱 복기 나쁜 수 찾기 장면 고르기(컴퓨터 중수 둘이 둔 맞고 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const r = selectReview(REVIEW_SELECT, (line) => console.log(line));
    console.log(
      `문제 ${r.problems?.length ?? 0}개, ${Math.round(performance.now() - started)}ms`,
    );
    if (!r.problems) throw new Error("기준을 지키는 문제 조합을 찾지 못했다");
    const record = JSON.parse(
      JSON.stringify({
        source: reviewSourceHash(),
        ...REVIEW_SELECT,
        candidates: byConcept(r.pool),
        screened: r.screened,
        rolled: r.rolled,
        passed: r.passed,
        passing: byConcept(r.passing),
        problems: r.problems,
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./review-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
