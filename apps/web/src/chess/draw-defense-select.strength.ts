/*
 * 「스테일메이트로 비기는 수비」 문제 판 고르기(draw-defense-select-suite.ts)를 다시 센다. 구석 갈래 후보는 기물 넷 표(승급 뒤
 * 짜임까지)를 만들어 몇 분 걸려 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/draw-defense-select.strength.ts`로 돈다.
 * 후보 수, 문제 수마다 가장 많이 맞히는 지름길의 기대값, 고른 판이 `DD_CASES`와 같은지 본다(이 맥에서 5분쯤).
 */
import { describe, expect, it } from "vitest";

import { DD_CASES } from "./draw-defense-cases";
import {
  ddCandidates,
  mirrorFen,
  selectDdCases,
} from "./draw-defense-select-suite";

declare const console: { log(...args: unknown[]): void };

describe("스테일메이트로 비기는 수비: 문제 판 고르기", () => {
  it("후보를 세고, 문제 수마다 가장 센 지름길을 재며, 고른 판이 문제 판과 같다", () => {
    const { corner, promo } = ddCandidates();
    const all = [...corner, ...promo];
    console.log(`후보: 구석 ${corner.length}, 승급 칸 ${promo.length}`);
    // 지금 문제 판(다섯)과 그 가운데 넷을 시작점으로도 해 본다
    const fens = DD_CASES.map((c) => c.fen);
    const starts = [
      fens,
      ...fens.map((_, k) => fens.filter((__, q) => q !== k)),
    ];
    const run = (n: number, noMirror: boolean) => {
      const r = selectDdCases(all, n, { noMirror, starts });
      console.log(
        `${n}문제 ${noMirror ? "거울 없이" : "거울 포함"}: ${r ? r.worst.toFixed(2) : "고를 수 없음"} (기준 ${((n * 2) / 3).toFixed(2)} 미만) ${r ? r.cases.map((c) => `${c.concept} ${c.fen}`).join(" | ") : ""}`,
      );
      return r;
    };
    const results = {
      sixMirror: run(6, false),
      fiveMirror: run(5, false),
      sixNoMirror: run(6, true),
      fiveNoMirror: run(5, true),
      fourNoMirror: run(4, true),
    };
    const chosen = new Set(DD_CASES.map((c) => c.fen));
    const mirrors = DD_CASES.filter((c) => chosen.has(mirrorFen(c.fen))).length;
    console.log(`문제 판 가운데 거울 쌍에 든 판: ${mirrors}`);
    const worst = (r: ReturnType<typeof run>) => r?.worst.toFixed(2);
    expect([corner.length, promo.length]).toEqual([108, 48]);
    // 거울 판을 함께 골라도 되면 다섯 문제가 기준(3.33 미만) 아래이고, 고른 판이 문제 판 다섯이다
    expect(worst(results.fiveMirror)).toBe("3.00");
    expect(new Set(results.fiveMirror?.cases.map((c) => c.fen))).toEqual(
      chosen,
    );
    // 여섯은 거울을 써도 기준(4 미만)을 넘고, 거울 판을 빼면 넷·다섯·여섯 모두 기준을 넘는다
    expect(worst(results.sixMirror)).toBe("4.00");
    expect([
      worst(results.sixNoMirror),
      worst(results.fiveNoMirror),
      worst(results.fourNoMirror),
    ]).toEqual(["4.00", "4.00", "3.00"]);
    // 문제 다섯 가운데 넷이 거울 쌍 둘(1↔4, 2↔3)이다
    expect(mirrors).toBe(4);
  });
});
