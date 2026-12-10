/*
 * 「비숍과 나이트로 메이트」: 킹+비숍+나이트 대 킹 메이트 거리 표와 연습 수순 확인(kbnk-check-suite.ts).
 * 표 두 벌(밝은 칸·어두운 칸 비숍)을 만드는 데 몇 초씩 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/kbnk.strength.ts`로 돈다(단위 시험 밖).
 * 단위 시험 kbnk-lesson.test.ts는 기록(kbnk-checked.json)이 지금 소스 지문에 맞는지와 강의·연습이 기록의 값을 쓰는지 본다.
 *
 * 기록 새로 만들기: 표·수순·판정·확인 도구를 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 그냥 돌리면 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";

import { kbnkDrillLimits } from "./endgame";
import { checkKbnk } from "./kbnk-check-suite";
import CHECKED from "./kbnk-checked.json";
import { kbnkSourceHash } from "./kbnk-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록 한 벌(지문, 정해진 수, 확인 결과) */
function record() {
  const started = performance.now();
  const limits = kbnkDrillLimits();
  const check = checkKbnk(limits);
  console.log(
    `비숍·나이트 메이트 확인: ${((performance.now() - started) / 1000).toFixed(1)}초`,
  );
  return { source: kbnkSourceHash(), limits, ...check };
}

describe.runIf(!UPDATE)("비숍·나이트 메이트: 표와 연습 수순 확인", () => {
  it("기록이 지금 소스로 만든 것이고, 다시 확인한 값과 같으며 걸림이 없다", () => {
    expect(CHECKED.source).toBe(kbnkSourceHash());
    const now = record();
    expect(now).toEqual(CHECKED);
    // 알려진 값: 가장 긴 메이트 33수(위키백과 「Bishop and knight checkmate」), 두 칸 색 표가 같다, 엔진과 같다
    expect(now.table.longest).toBe(33);
    expect(now.table.darkMismatches).toBe(0);
    expect(now.table.mateInOneMismatches).toBe(0);
    for (const line of now.lines) {
      expect(line.problems).toEqual([]);
      expect(line.longerElsewhere).toEqual([]);
      expect(line.nearRightNotShorter).toEqual([]);
    }
    expect(now.drive.notFastest).toEqual([]);
    expect(now.drive.sourceIllegal).toEqual([]);
  });
});

describe.runIf(UPDATE)("비숍·나이트 메이트: 확인 기록 만들기", () => {
  it("확인해 기록 JSON을 찍는다", () => {
    const now = record();
    console.log(`CHECKED ${JSON.stringify(now)}`);
    expect(now.lines.every((l) => l.problems.length === 0)).toBe(true);
  });
});
