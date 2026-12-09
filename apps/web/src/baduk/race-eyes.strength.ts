/*
 * 수상전 「유가무가·큰 눈」: 엔진 첫 수 읽기, 패, 벽, 끝까지 두기, 넓혀 읽기 확인(race-eyes-check-suite.ts). 판마다 몇 초까지 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-eyes.strength.ts`로 돈다(단위 시험 밖).
 * 단위 시험 race-eyes.test.ts는 기록(race-eyes-checked.json)이 지금 판 모두와 지금 소스 지문에 맞고 모두 걸림이 없는지 보고,
 * 가벼운 판은 직접 다시 확인한다.
 *
 * 기록 새로 만들기: 문제나 결과를 정하는 소스를 바꾸면 `UPDATE=1`을 주고 돌린다. 판마다 확인해 새 기록 JSON을 찍으니 그것으로 기록 파일을 바꾼다.
 */
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { checkRaceEyes, type EyesCheck } from "./race-eyes-check-suite";
import CHECKED from "./race-eyes-checked.json";
import { eyesSourceHash } from "./race-eyes-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

type Race = Extract<BadukPuzzle, { kind: "race" }>;
const eyes = (
  BADUK_PUZZLE_SETS.find((s) => s.id === "race-eyes")?.puzzles ?? []
).filter((p): p is Race => p.kind === "race");
const UPDATE = process.env.UPDATE === "1";

describe.runIf(!UPDATE)("유가무가·큰 눈: 엔진 확인", () => {
  it("기록이 지금 소스로 만든 것이다", () => {
    expect(CHECKED.source).toBe(eyesSourceHash());
  });

  it.each(eyes.map((p) => [p.id, p] as const))(
    "%s: 첫 수·패·벽·끝까지 두기·넓혀 읽기에 걸림이 없고, 기록과 같다",
    (_id, p) => {
      const started = performance.now();
      const result = checkRaceEyes(p);
      console.log(`${p.id}: ${Math.round(performance.now() - started)}ms`);
      expect(result.problems).toEqual([]);
      expect(CHECKED.puzzles.find((r) => r.key === result.key)).toEqual(result);
    },
  );
});

describe.runIf(UPDATE)("유가무가·큰 눈: 확인 기록 만들기", () => {
  it("판마다 확인해 기록 JSON을 찍는다", () => {
    const puzzles: EyesCheck[] = eyes.map((p) => {
      const started = performance.now();
      const r = checkRaceEyes(p);
      console.log(`${p.id}: ${Math.round(performance.now() - started)}ms`);
      return r;
    });
    console.log(JSON.stringify({ source: eyesSourceHash(), puzzles }, null, 2));
    expect(puzzles.every((r) => r.problems.length === 0)).toBe(true);
  });
});
