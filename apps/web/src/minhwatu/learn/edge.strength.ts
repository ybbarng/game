/*
 * 민화투 「나누기와 뒤집기의 여러 경우」·「약 알아보기」 문제 고르기(edge-select-suite.ts). 컴퓨터끼리 판을 두고 조합을 찾느라
 * 단위 시험 밖에서 `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/edge.strength.ts`로
 * 돈다. 단위 시험(turn-lessons.test.ts·yakname-lessons.test.ts)은 기록(edge-problems.json)의 문제가 엔진 정답·개념 짝·지름길·
 * 장면 판정을 지나는지 본다.
 *
 * 기록 새로 만들기: 고르는 셈이나 판정을 바꾸면 `UPDATE=1`을 주고 돌린다(그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다).
 * 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import RECORD from "./edge-problems.json";
import { selectTurn, selectYak } from "./edge-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 나누기와 뒤집기·약 알아보기 문제 고르기", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const record = JSON.parse(
      JSON.stringify({ turn: selectTurn(), yak: selectYak() }),
    );
    console.log(
      `나누기와 뒤집기 ${record.turn.length}문제, 약 알아보기 ${record.yak.length}문제, ${Math.round(performance.now() - started)}ms`,
    );
    if (UPDATE)
      writeFileSync(
        new URL("./edge-problems.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
