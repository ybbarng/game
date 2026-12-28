/*
 * 마이티 고급 5 「내 판 복기하기」가 말하는 「다시 추측하면 얼마나 바뀌는가」 재기(재는 법은 review-again-suite.ts). 코어 하나로 7분쯤 걸린다:
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/review-again.strength.ts`
 * 그냥 돌리면 다시 재서 기록 `review-again.json`(시험만 읽는다)과 같은지 보고, `UPDATE=1`을 주면 기록을 새로 쓴다. 엔진·컴퓨터·재는
 * 법의 소스가 바뀌면 단위 시험이 지문이 다르다고 실패한다. 그때 이 재기를 다시 돌린다. 단원 글과 docs/60 고급 5의 표가 기록과
 * 맞는지는 `review-lessons.test.ts`가 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { reviewAgainSourceHash } from "./review-again-hash-suite";
import { measureReviewAgain } from "./review-again-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const HOUR = 3_600_000;

it(
  UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
  () => {
    const bands = measureReviewAgain((row) => console.log(JSON.stringify(row)));
    const record = { source: reviewAgainSourceHash(), bands };
    const file = new URL("./review-again.json", import.meta.url);
    if (UPDATE) writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
  },
  HOUR,
);
