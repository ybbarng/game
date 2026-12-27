/*
 * 민화투 「마지막 두 장」 장면 고르기와 규칙마다 맞힌 비율(last-select-suite.ts). 자리마다 못 본 카드의 모든 경우를 끝까지 둬
 * 2~4분 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/last.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 last-lessons.test.ts는 기록(last-bench.json)이 지금 소스 지문에 맞는지, 기록 문제의 정답을 다시
 * 구해도 같은지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  candidateOf,
  LAST_SELECT,
  measure,
  selectLast,
} from "./last-select-suite";
import { lastSourceHash } from "./strategy-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 마지막 두 장 장면 고르기(컴퓨터 중수끼리 둔 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", async () => {
    const runs = ([2, 3] as const).map((n) =>
      measure(n, LAST_SELECT.games, LAST_SELECT.seedStart),
    );
    for (const { table } of runs) console.log(JSON.stringify(table));
    const more = ([2, 3] as const).map((n) =>
      measure(
        n,
        LAST_SELECT.moreGames,
        LAST_SELECT.seedStart + LAST_SELECT.games,
      ),
    );
    const pool = [...runs, ...more].flatMap((r) =>
      r.clear.flatMap((p) => candidateOf(p) ?? []),
    );
    const problems = selectLast(pool, (line) => console.log(line));
    if (!problems) throw new Error("묶음 검사를 지나는 조합이 없다");
    const record = JSON.parse(
      JSON.stringify({
        source: lastSourceHash(),
        tables: runs.map((r) => r.table),
        candidates: pool.length,
        problems,
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./last-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual((await import("./last-bench.json")).default);
  });
});
