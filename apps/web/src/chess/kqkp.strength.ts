/*
 * 「퀸 대 폰」: 킹+퀸 대 킹+폰 표(정확한 표·연습 표)와 연습 수순·문제 확인(kqkp-check-suite.ts).
 * 승급 뒤 짜임의 표(킹+퀸 대 킹+퀸·룩·비숍·나이트)를 이기는 편마다 만들어 몇 분 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/kqkp.strength.ts`로 돈다(단위 시험 밖).
 * 단위 시험 kqkp-lesson.test.ts는 기록(kqkp-checked.json)이 지금 소스 지문에 맞는지와 강의·연습·문제가 기록의 값을 쓰는지 본다.
 *
 * 기록 새로 만들기: 표·수순·판정·확인 도구를 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 그냥 돌리면 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";
import { checkKqkp } from "./kqkp-check-suite";
import CHECKED from "./kqkp-checked.json";
import { kqkpSourceHash } from "./kqkp-hash-suite";
import { qpDrillLimits } from "./kqkp-lesson";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록 한 벌(지문, 정해진 수, 확인 결과) */
function record() {
  const started = performance.now();
  const check = checkKqkp();
  console.log(
    `퀸 대 폰 확인: ${((performance.now() - started) / 1000).toFixed(1)}초`,
  );
  return { source: kqkpSourceHash(), limits: qpDrillLimits(), ...check };
}

describe.runIf(!UPDATE)("퀸 대 폰: 표와 연습·문제 확인", () => {
  it("기록이 지금 소스로 만든 것이고, 다시 확인한 값과 같으며 걸림이 없다", () => {
    expect(CHECKED.source).toBe(kqkpSourceHash());
    const now = record();
    expect(now).toEqual(CHECKED);
    // 폰 칸만 모은 표가 기물 넷 전체 표와 같고, 빠른 연습 표가 일반 표 만들기로 센 연습 표와 같다
    expect(now.table.sliceVsFull).toBe(0);
    expect(now.table.gameVsShallow).toBe(0);
    // 알려진 값: 위키백과 판의 결과
    for (const k of now.known) expect(k.got, k.name).toBe(k.expect);
    for (const s of now.sources) expect(s.got, s.key).toBe(s.expect);
    // 알려진 값: 내 킹이 멀면 가운데·나이트 폰은 이기는 판이 비숍·룩 폰보다 훨씬 많다
    const rate = (f: string) => {
      const x = now.files[f] as { wins: number; total: number };
      return x.wins / x.total;
    };
    // 이기는 칸 규칙(예외 칸 포함)이 가족마다 모든 내 킹 칸에서 표와 같다
    for (const z of now.zone) expect(z.misses, z.family).toEqual([]);
    const low = Math.max(...["a", "c", "f", "h"].map(rate));
    const high = Math.min(...["b", "d", "e", "g"].map(rate));
    expect(high).toBeGreaterThan(low);
    for (const d of now.drills) {
      expect(d.planned, d.start).toBe(true);
      expect(d.mismatches, d.start).toEqual([]);
    }
  });
});

describe.runIf(UPDATE)("퀸 대 폰: 확인 기록 만들기", () => {
  it("확인해 기록 JSON을 찍는다", () => {
    const now = record();
    console.log(`CHECKED ${JSON.stringify(now)}`);
    expect(now.table.sliceVsFull).toBe(0);
  });
});
