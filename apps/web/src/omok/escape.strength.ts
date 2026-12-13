/*
 * 금지에서 빠져나오기(흑) 증명(escape-proof-suite.ts). 판마다 몇 초~몇 분이 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/escape.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 study-escape.test.ts는 기록(escape-proof.json)이 지금 문제 모두와 지금 소스 지문에 맞고
 * 모두 걸림이 없는지 본다.
 *
 * 기록 새로 만들기: 문제나 결과를 정하는 소스(엔진 금지 판정, 양쪽 모든 수 읽기, 증명)를 바꾸면 `UPDATE=1`을 주고 돌린다.
 * 문제마다 증명해 새 기록 JSON을 찍으니 그것으로 기록 파일을 바꾼다. 그냥 돌리면 문제마다 다시 증명해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";

import { escapeScene } from "./escape";
import { escapeSourceHash } from "./escape-hash-suite";
import PROOF from "./escape-proof.json";
import { type EscapeProof, proveEscape } from "./escape-proof-suite";
import { ESCAPE_PUZZLES } from "./puzzles";
import { puzzleState } from "./study";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

const prove = (p: (typeof ESCAPE_PUZZLES)[number]) =>
  proveEscape(escapeScene(p), puzzleState(p).board);

describe.runIf(!UPDATE)("금지에서 빠져나오기: 증명 확인", () => {
  it("기록이 지금 소스로 만든 것이다", () => {
    expect(PROOF.source).toBe(escapeSourceHash());
  });

  it.each(ESCAPE_PUZZLES.map((p) => [p.id, p] as const))(
    "%s: 흑의 모든 첫 수를 가른 결과가 기록과 같고 걸림이 없다",
    (_id, p) => {
      const started = performance.now();
      const result = prove(p);
      console.log(
        `${p.id}: 판 ${result.nodes}, ${Math.round(performance.now() - started)}ms`,
      );
      expect(result.problems).toEqual([]);
      expect(
        (PROOF.puzzles as EscapeProof[]).find((r) => r.key === result.key),
      ).toEqual(result);
    },
  );
});

// 문제 하나가 수십 분 걸릴 수 있어(다섯 수 증명) 문제마다 시험 하나로 나눠 기록 한 줄씩 찍는다(시험 하나 상한 1시간).
// 기록 파일은 `{ source, puzzles: [찍은 줄을 문제 차례로] }`이다.
describe.runIf(UPDATE)("금지에서 빠져나오기: 증명 기록 만들기", () => {
  it("소스 지문을 찍는다", () => {
    console.log(`PROOF-SOURCE ${escapeSourceHash()}`);
  });

  // `ONLY=forbidden-escape-6`처럼 주면 그 문제만 증명한다(한 문제의 정답만 바꿨을 때)
  const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
  it.each(
    ESCAPE_PUZZLES.filter((p) => only.length === 0 || only.includes(p.id)).map(
      (p) => [p.id, p] as const,
    ),
  )("%s: 증명해 기록 한 줄을 찍는다", (_id, p) => {
    const started = performance.now();
    const result: EscapeProof = prove(p);
    console.log(
      `${p.id}: 판 ${result.nodes}, ${Math.round(performance.now() - started)}ms, 걸림 ${result.problems.join(" / ") || "없음"}`,
    );
    console.log(`PROOF-PUZZLE ${JSON.stringify(result)}`);
    expect(result.problems).toEqual([]);
  });
});
