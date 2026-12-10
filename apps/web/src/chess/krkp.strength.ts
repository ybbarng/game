/*
 * 「룩 대 폰」: 킹+룩 대 킹+폰 정확한 표(승급 뒤 넷까지)와 연습 표, 연습 수순·문제 확인(krkp-check-suite.ts).
 * 승급 뒤 짜임의 표(킹+룩 대 킹+퀸·룩·비숍·나이트)를 이기는 편마다 만들어 이 맥에서 3분쯤 걸려(맥에 부하가 있을 때는
 * 흑이 이기는 표만 20분 걸린 적이 있어 `timeout 1800`을 앞에 붙여 상한을 둔다)
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/krkp.strength.ts`로 돈다(단위 시험 밖).
 * 단계마다 진행 줄을 찍는다. 단위 시험 krkp-lesson.test.ts는 기록(krkp-checked.json)이 지금 소스 지문에 맞는지와 강의·연습·문제가
 * 기록의 값을 쓰는지 본다.
 *
 * 기록 새로 만들기: 표·수순·판정·확인 도구를 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 그냥 돌리면 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";
import { checkKrkp } from "./krkp-check-suite";
import CHECKED from "./krkp-checked.json";
import { krkpSourceHash } from "./krkp-hash-suite";
import { rpDrillLimits } from "./krkp-lesson";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록 한 벌(지문, 정해진 수, 확인 결과) */
function record() {
  return { source: krkpSourceHash(), limits: rpDrillLimits(), ...checkKrkp() };
}

describe.runIf(!UPDATE)("룩 대 폰: 표와 연습·문제 확인", () => {
  it("기록이 지금 소스로 만든 것이고, 다시 확인한 값과 같으며 걸림이 없다", () => {
    expect(CHECKED.source).toBe(krkpSourceHash());
    const now = record();
    expect(now).toEqual(CHECKED);
    for (const f of now.table.files) expect(f.fastVsSlow, f.file).toBe(0);
    for (const s of now.sources) expect(s.got, s.key).toBe(s.expect);
    for (const d of now.drills) {
      expect(d.planned, d.start).toBe(true);
      expect(d.mismatches, d.start).toEqual([]);
    }
  });
});

describe.runIf(UPDATE)("룩 대 폰: 확인 기록 만들기", () => {
  it("확인해 기록 JSON을 찍는다", () => {
    const now = record();
    console.log(`CHECKED ${JSON.stringify(now)}`);
    expect(now.table.files.every((f) => f.fastVsSlow === 0)).toBe(true);
  });
});
