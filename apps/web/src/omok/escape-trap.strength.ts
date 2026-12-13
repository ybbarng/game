/*
 * 금지에서 빠져나오기(흑) 함정 증명(escape-trap-suite.ts). 함정마다 몇 초~몇 분이 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/escape-trap.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 study-escape.test.ts는 기록(escape-trap-proof.json)이 지금 문제 모두와 지금 소스 지문에 맞고
 * 모두 걸림이 없는지 본다.
 *
 * 기록 새로 만들기: 함정이나 결과를 정하는 소스를 바꾸면 `UPDATE=1`을 주고 돌린다(`ONLY=forbidden-escape-6`처럼 문제를 고를 수
 * 있다). 기록 파일은 `{ source, puzzles: [찍은 TRAP-PUZZLE 줄을 문제 차례로] }`이다.
 */
import { describe, expect, it } from "vitest";

import { trapSourceHash } from "./escape-hash-suite";
import PROOF from "./escape-trap-proof.json";
import { proveTraps, type TrapProof } from "./escape-trap-suite";
import { ESCAPE_PUZZLES } from "./puzzles";
import { puzzleState } from "./study";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

const prove = (p: (typeof ESCAPE_PUZZLES)[number]) =>
  proveTraps(
    {
      id: p.id,
      black: p.black,
      white: p.white,
      within: p.within,
      traps: p.traps,
    },
    puzzleState(p).board,
  );

const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
const rows = ESCAPE_PUZZLES.filter(
  (p) => only.length === 0 || only.includes(p.id),
).map((p) => [p.id, p] as const);

describe.runIf(!UPDATE)("금지에서 빠져나오기: 함정 증명 확인", () => {
  it("기록이 지금 소스로 만든 것이다", () => {
    expect(PROOF.source).toBe(trapSourceHash());
  });

  it.each(rows)("%s: 함정마다 다시 증명한 결과가 기록과 같다", (_id, p) => {
    const result = prove(p);
    expect(result.problems).toEqual([]);
    expect(
      (PROOF.puzzles as TrapProof[]).find((r) => r.key === result.key),
    ).toEqual(result);
  });
});

describe.runIf(UPDATE)("금지에서 빠져나오기: 함정 기록 만들기", () => {
  it("소스 지문을 찍는다", () => {
    console.log(`TRAP-SOURCE ${trapSourceHash()}`);
  });

  it.each(rows)("%s: 증명해 기록 한 줄을 찍는다", (_id, p) => {
    const started = performance.now();
    const result = prove(p);
    console.log(
      `${p.id}: 판 ${result.nodes}, ${Math.round(performance.now() - started)}ms, 걸림 ${result.problems.join(" / ") || "없음"}`,
    );
    console.log(`TRAP-PUZZLE ${JSON.stringify(result)}`);
    expect(result.problems).toEqual([]);
  });
});
