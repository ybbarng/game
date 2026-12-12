/*
 * 「스테일메이트로 비기는 수비」: 문제마다 흑의 모든 수를 증명한다(draw-defense-check-suite.ts).
 * 퀸 대 폰 판은 기물 넷 표(승급 뒤 짜임까지)를 만들어 몇 분 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/draw-defense.strength.ts`로 돈다(단위 시험 밖).
 * 단위 시험 draw-defense-quiz.test.ts는 기록(draw-defense-checked.json)이 지금 소스 지문에 맞는지와 정답·오답이 기록과 같은지 본다.
 *
 * 기록 새로 만들기: 증명 탐색·표·문제 판·확인 도구를 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 그냥 돌리면 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";

import { DD_CASES } from "./draw-defense-cases";
import { checkDdCase } from "./draw-defense-check-suite";
import CHECKED from "./draw-defense-checked.json";
import { drawDefenseSourceHash } from "./draw-defense-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록 한 벌(지문, 문제마다 수마다 결과) */
function record() {
  const started = performance.now();
  const cases = DD_CASES.map((c) => {
    const t = performance.now();
    const moves = checkDdCase(c);
    console.log(
      `${c.id}: ${((performance.now() - t) / 1000).toFixed(1)}초 ${moves.map((m) => `${m.san}=${m.result}`).join(" ")}`,
    );
    return { id: c.id, moves };
  });
  console.log(
    `스테일메이트로 비기는 수비 확인: ${((performance.now() - started) / 1000).toFixed(1)}초`,
  );
  return { source: drawDefenseSourceHash(), cases };
}

describe.runIf(!UPDATE)("스테일메이트로 비기는 수비: 증명", () => {
  it("기록이 지금 소스로 만든 것이고, 다시 증명한 값과 같다", () => {
    expect(CHECKED.source).toBe(drawDefenseSourceHash());
    expect(record()).toEqual(CHECKED);
  });
});

describe.runIf(UPDATE)("스테일메이트로 비기는 수비: 확인 기록 만들기", () => {
  it("증명해 기록 JSON을 찍는다", () => {
    const now = record();
    console.log(`CHECKED ${JSON.stringify(now)}`);
    expect(now.cases.length).toBe(DD_CASES.length);
  });
});
