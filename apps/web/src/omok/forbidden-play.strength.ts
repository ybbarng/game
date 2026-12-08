/*
 * 금지로 이기기(백)·금지에서 빠져나오기(흑) 증명(forbidden-play-proof-suite.ts). 판마다 몇 초~몇십 초가 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/forbidden-play.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 study-forbidden-play.test.ts는 기록(forbidden-play-proof.json)이 지금 문제 모두와 지금 소스
 * 지문에 맞고 모두 걸림이 없는지 본다.
 *
 * 기록 새로 만들기: 문제나 결과를 정하는 소스(엔진 금지 판정·몰아붙이기 읽기, 문제 판정·응수·해설, 증명)를 바꾸면
 * `UPDATE=1`을 주고 돌린다. 문제마다 증명해 새 기록 JSON을 찍으니 그것으로 기록 파일을 바꾼다.
 * 그냥 돌리면 문제마다 다시 증명해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";

import { forbiddenPlaySourceHash } from "./forbidden-play-hash-suite";
import PROOF from "./forbidden-play-proof.json";
import {
  type ForbiddenPlayProof,
  proveForbiddenPlay,
} from "./forbidden-play-proof-suite";
import { FORBIDDEN_PLAY_PUZZLES } from "./puzzles";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe.runIf(!UPDATE)("금지로 이기기·빠져나오기: 증명 확인", () => {
  it("기록이 지금 소스로 만든 것이다", () => {
    expect(PROOF.source).toBe(forbiddenPlaySourceHash());
  });

  it.each(FORBIDDEN_PLAY_PUZZLES.map((p) => [p.id, p] as const))(
    "%s: 상대의 모든 응수에 실패가 없고, 기록과 같다",
    (_id, p) => {
      const started = performance.now();
      const result = proveForbiddenPlay(p);
      console.log(
        `${p.id}: 판 ${result.nodes}, ${Math.round(performance.now() - started)}ms`,
      );
      expect(result.problems).toEqual([]);
      expect(PROOF.puzzles.find((r) => r.key === result.key)).toEqual(result);
    },
  );
});

describe.runIf(UPDATE)("금지로 이기기·빠져나오기: 증명 기록 만들기", () => {
  it("문제마다 증명해 기록 JSON을 찍는다", () => {
    const puzzles: ForbiddenPlayProof[] = FORBIDDEN_PLAY_PUZZLES.map((p) => {
      const started = performance.now();
      const result = proveForbiddenPlay(p);
      console.log(
        `${p.id}: 판 ${result.nodes}, ${Math.round(performance.now() - started)}ms, 걸림 ${result.problems.join(" / ") || "없음"}`,
      );
      return result;
    });
    console.log(
      `PROOF-JSON ${JSON.stringify({ source: forbiddenPlaySourceHash(), puzzles })}`,
    );
    expect(puzzles.every((r) => r.problems.length === 0)).toBe(true);
  });
});
