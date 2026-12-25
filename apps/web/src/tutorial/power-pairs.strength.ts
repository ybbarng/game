/*
 * 마이티 초급 6 「마이티·조커·조커콜 쓰는 때」의 두 갈래 비교 재기(power-pairs-suite.ts). 고수 다섯이 판을 끝까지 두고, 맞는 판이
 * 드문 자리가 있어 오래 걸린다(걸린 시간은 docs/60-curriculum-mighty.md 초급 6). 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/power-pairs.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `power-pairs-<묶음>.json`(시험만 읽는다)을
 * 새로 쓴다. `ONLY=pullMighty`처럼 주면 그 자리만 재서 요약을 찍고 기록과 견주지 않는다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 글이 기록과 맞는지 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { powerPairsSourceHash } from "./power-pairs-hash-suite";
import {
  measurePower,
  POWER_IDS,
  POWER_PAIRS,
  type PowerGroup,
} from "./power-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: PowerGroup = process.env.GROUP === "b" ? "b" : "a";
const ONLY = process.env.ONLY;
const HOURS = 3_600_000;

describe(`두 갈래 비교 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const ids = POWER_IDS.filter((id) => !ONLY || id === ONLY);
      const pairs = measurePower(ids, GROUP);
      for (const id of ids) {
        const diffs = (pairs[id] ?? []).map((p) => p[2] - p[3]);
        const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        console.log(id, diffs.length, mean.toFixed(2));
      }
      if (ONLY) return;
      const record = {
        source: powerPairsSourceHash(),
        rounds: POWER_PAIRS.rounds,
        pairs,
      };
      const file = new URL(`./power-pairs-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    12 * HOURS,
  );
});
