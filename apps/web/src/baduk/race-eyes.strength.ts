/*
 * 수상전 「유가무가·큰 눈」: 엔진 판단·패·벽·끝까지 두기·넓혀 읽기 확인과 끝까지 두기 길 표(race-eyes-check-suite.ts). 판마다 몇 초까지 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-eyes.strength.ts`로 돈다(단위 시험 밖).
 * 단위 시험 race-eyes.test.ts는 기록 두 개(race-eyes-checked.json, race-eyes-play.json)가 지금 판 모두와 지금 소스 지문에 맞고
 * 걸림이 없는지 보고, 가벼운 판은 직접 다시 만든다.
 *
 * 기록 새로 만들기: 문제나 결과를 정하는 소스를 바꾸면 `UPDATE=1`을 주고 돌린다. 판마다 확인해 「CHECKED」·「PLAY」 두 JSON을 찍으니
 * 그것으로 두 기록 파일을 바꾼다. 그냥 돌리면 판마다 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  checkRaceEyes,
  type EyesCheck,
  type EyesPlay,
} from "./race-eyes-check-suite";
import CHECKED from "./race-eyes-checked.json";
import { eyesSourceHash } from "./race-eyes-hash-suite";
import PLAY from "./race-eyes-play.json";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

type Race = Extract<BadukPuzzle, { kind: "race" }>;
const eyes = (
  BADUK_PUZZLE_SETS.find((s) => s.id === "race-eyes")?.puzzles ?? []
).filter((p): p is Race => p.kind === "race");
const UPDATE = process.env.UPDATE === "1";
const plays = PLAY.puzzles as Record<string, EyesPlay>;

describe.runIf(!UPDATE)("유가무가·큰 눈: 엔진 확인", () => {
  it("기록이 지금 소스로 만든 것이다", () => {
    expect(CHECKED.source).toBe(eyesSourceHash());
    expect(PLAY.source).toBe(eyesSourceHash());
  });

  it.each(eyes.map((p) => [p.id, p] as const))(
    "%s: 판단·패·벽·끝까지 두기·넓혀 읽기에 걸림이 없고, 기록과 같다",
    (_id, p) => {
      const started = performance.now();
      const { check, play } = checkRaceEyes(p);
      console.log(`${p.id}: ${Math.round(performance.now() - started)}ms`);
      expect(check.problems).toEqual([]);
      expect(CHECKED.puzzles.find((r) => r.key === check.key)).toEqual(check);
      expect(plays[p.id] ?? null).toEqual(play);
    },
  );
});

describe.runIf(UPDATE)("유가무가·큰 눈: 확인 기록 만들기", () => {
  it("판마다 확인해 기록 JSON 둘을 찍는다", () => {
    const checks: EyesCheck[] = [];
    const table: Record<string, EyesPlay> = {};
    for (const p of eyes) {
      const started = performance.now();
      const { check, play } = checkRaceEyes(p);
      console.log(`${p.id}: ${Math.round(performance.now() - started)}ms`);
      checks.push(check);
      if (play) table[p.id] = play;
    }
    const source = eyesSourceHash();
    console.log(`CHECKED ${JSON.stringify({ source, puzzles: checks })}`);
    console.log(`PLAY ${JSON.stringify({ source, puzzles: table })}`);
    expect(checks.every((r) => r.problems.length === 0)).toBe(true);
  });
});
