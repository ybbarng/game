/*
 * 민화투 「복기」 장면 고르기와 컴퓨터 비교(review-select-suite.ts, review-verdict-suite.ts). 셋이서 판을 둬 장면을 모으고,
 * 「나쁜 수 찾기」는 다 찬 조합의 후보만 모든 수를 굴려 보고 고수 컴퓨터를 돌리며, 「해설 평가 읽기」는 쓸 만한 장면마다 고수
 * 컴퓨터를 다시 보기 걸음 번호 0~20에 해당하는 씨앗마다 돌려 몇 분 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/review.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 review-lessons.test.ts는 기록(review-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려 보기
 * 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다
 * (그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 * 조합 찾기는 볼 부분 조합 수에 상한(`REVIEW_SELECT.searchLimit`)을 두고 진행 줄을 찍는다. 찾지 못하면 그 까닭(상한을 넘음,
 * 모든 조합을 봤지만 없음)을 메시지에 담아 실패한다.
 */
import { appendFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./review-bench.json";
import { REVIEW_CONCEPTS } from "./review-quiz";
import {
  expertAvoids,
  REVIEW_SELECT,
  type ReviewPicked,
  selectReview,
} from "./review-select-suite";
import type { VerdictCase } from "./review-verdict";
import {
  explainAgrees,
  selectVerdict,
  VERDICT_SELECT,
} from "./review-verdict-suite";
import { reviewSourceHash } from "./strategy-hash-suite";
import type { Move } from "./yak-quiz";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 복기 장면 고르기(컴퓨터 중수 셋이 둔 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    // vitest는 시험이 끝날 때 출력을 모아 보이니, `BENCH_LOG`를 주면 진행 줄을 그 파일에도 바로 쓴다
    const log = (line: string) => {
      const text = `${Math.round(performance.now() - started)}ms ${line}`;
      console.log(text);
      if (process.env.BENCH_LOG)
        appendFileSync(process.env.BENCH_LOG, `${text}\n`);
    };
    const {
      pool,
      problems,
      checks,
      leaves,
      stopped,
      screened,
      rolled,
      passed,
    } = selectReview(REVIEW_SELECT, log);
    const counts = `판정 후보 ${pool.length}, 거르기 지남 ${screened}, 600번 굴린 장면 ${rolled}, 기준 넘음 ${passed}`;
    if (!problems)
      throw new Error(
        stopped
          ? `조합 찾기 상한(부분 조합 ${REVIEW_SELECT.searchLimit}개)을 넘어 멈춤: 다 찬 조합 ${leaves}개, ${counts}`
          : `묶음 검사를 지나는 조합이 없다(부분 조합 ${checks}개를 모두 봄, 다 찬 조합 ${leaves}개, ${counts})`,
      );
    const verdict = selectVerdict(VERDICT_SELECT, log);
    if (!verdict.problems)
      throw new Error(
        `해설 평가 읽기: 묶음 검사를 지나는 조합이 없다(후보 ${verdict.pool.length}개, 고수를 돌린 장면 ${verdict.counts.experts}, 걸음 번호에 따라 고수가 달라 뺀 장면 ${verdict.counts.unsteady}, 고수의 수 어림 값이 정수가 아니어서 뺀 장면 ${verdict.counts.noExpert})`,
      );
    const candidates = Object.fromEntries(
      REVIEW_CONCEPTS.map((c) => [
        c,
        pool.filter((x) => x.concept === c).length,
      ]),
    );
    log(
      `나쁜 수 찾기 ${counts}, 개념마다 ${JSON.stringify(candidates)}, 문제 ${problems.length}개 · 해설 평가 후보 ${verdict.pool.length}개, 문제 ${verdict.problems.length}개`,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: reviewSourceHash(),
        ...REVIEW_SELECT,
        candidates,
        screened,
        rolled,
        passed,
        problems,
        verdict: {
          ...VERDICT_SELECT,
          candidates: verdict.pool.length,
          problems: verdict.problems,
        },
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./review-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });

  it("기록의 「나쁜 수 찾기」 문제마다 고수 컴퓨터(한 수에 1,000판 둬 보기)가 두 씨앗 모두 그 나쁜 수를 고르지 않는다", () => {
    const problems = (RECORD as unknown as { problems: ReviewPicked[] })
      .problems;
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems)
      expect(expertAvoids(p.scene, p.options[0] as Move)).toBe(true);
  });

  it("기록의 「해설 평가 읽기」 문제마다 실제 다시 보기 해설(explainMinhwatu)이 걸음 번호 0~20 모두에서 같은 고수의 수를 들고 같은 평가를 붙인다", () => {
    const cases = (
      RECORD as unknown as { verdict: { problems: VerdictCase[] } }
    ).verdict.problems;
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(explainAgrees(c), `${c.game}`).toBe(true);
  });
});
