/*
 * 민화투 「약 막기와 죽은 약」 장면 고르기와 컴퓨터 비교(yak-select-suite.ts·yak-rollout-suite.ts). 수천 판을 둬 장면을 모으고
 * 고른 장면마다 모든 수를 굴려 보고 고수 컴퓨터를 돌리느라 몇 분이 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/yak.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 yak-lessons.test.ts는 기록(yak-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과
 * 굴려 보기 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다
 * (그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./yak-bench.json";
import { yakSourceHash } from "./yak-hash-suite";
import type { Move } from "./yak-quiz";
import {
  expertAgrees,
  type Picked,
  QUIZ_GAMES,
  selectProblems,
  selectStatusQuizzes,
  YAK_SELECT,
} from "./yak-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 약 막기와 죽은 약 장면 고르기(컴퓨터 중수 셋이 둔 셋이서 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const problems = selectProblems(YAK_SELECT, (line) => console.log(line));
    const quizzes = selectStatusQuizzes(QUIZ_GAMES, YAK_SELECT.seedStart);
    console.log(
      `문제 ${problems.length}개, 퀴즈 ${quizzes.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: yakSourceHash(),
        ...YAK_SELECT,
        // 문제를 다 고를 때까지 둔 판 수(가장 늦게 고른 판 번호 + 1)
        gamesUsed: Math.max(...problems.map((p) => p.game)) + 1,
        quizGames: QUIZ_GAMES,
        problems,
        quizzes,
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./yak-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });

  it("기록의 문제마다 고수 컴퓨터(한 수에 1,000판 둬 보기)가 두 씨앗 모두 정답과 같은 수를 고른다", () => {
    const problems = (RECORD as unknown as { problems: Picked[] }).problems;
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems)
      expect(expertAgrees(p.scene, p.options[0] as Move)).toBe(true);
  });
});
