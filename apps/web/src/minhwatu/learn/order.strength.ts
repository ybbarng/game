/*
 * 민화투 「광 먼저냐 약 먼저냐」 장면 고르기와 컴퓨터 비교(order-select-suite.ts). 셋이서 판을 4만 판 둬 장면을 모으고 기준을
 * 넘는 장면마다 모든 수를 굴려 보고 고수 컴퓨터를 돌리느라 몇 분 걸려(이 맥에서 약 6분 반)
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/order.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 order-lessons.test.ts는 기록(order-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려 보기
 * 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다
 * (그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 * 조합 찾기는 볼 부분 조합 수에 상한(`ORDER_SELECT.searchLimit`)을 두고 진행 줄을 찍는다. 찾지 못하면 그 까닭(상한을 넘음,
 * 모든 조합을 봤지만 없음)을 메시지에 담아 실패한다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./order-bench.json";
import { ORDER_CONCEPTS } from "./order-quiz";
import {
  ORDER_SELECT,
  type OrderPicked,
  selectOrder,
} from "./order-select-suite";
import { orderSourceHash } from "./strategy-hash-suite";
import type { Move } from "./yak-quiz";
import { expertAgrees } from "./yak-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 광 먼저냐 약 먼저냐 장면 고르기(컴퓨터 중수 셋이 둔 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const { pool, clashed, problems, checks, leaves, stopped } = selectOrder(
      ORDER_SELECT,
      (line) =>
        console.log(`${Math.round(performance.now() - started)}ms ${line}`),
    );
    if (!problems)
      throw new Error(
        stopped
          ? `조합 찾기 상한(부분 조합 ${ORDER_SELECT.searchLimit}개)을 넘어 멈춤: 다 찬 조합 ${leaves}개`
          : `묶음 검사를 지나는 조합이 없다(부분 조합 ${checks}개를 모두 봄, 다 찬 조합 ${leaves}개)`,
      );
    const candidates = Object.fromEntries(
      ORDER_CONCEPTS.map((c) => [
        c,
        pool.filter((x) => x.concept === c).length,
      ]),
    );
    console.log(
      `후보 ${JSON.stringify(candidates)}, 부딪혀 빠짐 ${JSON.stringify(clashed)}, 문제 ${problems.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: orderSourceHash(),
        ...ORDER_SELECT,
        candidates,
        clashed,
        problems,
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./order-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });

  it("기록의 문제마다 고수 컴퓨터(한 수에 1,000판 둬 보기)가 두 씨앗 모두 정답과 같은 수를 고른다", () => {
    const problems = (RECORD as unknown as { problems: OrderPicked[] })
      .problems;
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems)
      expect(expertAgrees(p.scene, p.options[0] as Move)).toBe(true);
  });
});
