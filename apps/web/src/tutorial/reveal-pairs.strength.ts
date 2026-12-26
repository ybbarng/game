/*
 * 마이티 고급 4 「프렌드의 운영」의 두 갈래 비교 재기(reveal-pairs-suite.ts). 묶음 둘을 따로 돌린다(걸린 시간은
 * docs/60-curriculum-mighty.md 고급 4):
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/reveal-pairs.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `reveal-pairs-<묶음>.json`(시험만 읽는다)을
 * 새로 쓴다. 단위 시험은 기록이 지금 소스 지문에 맞는지, 글이 기록과 맞는지 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { revealPairsSourceHash } from "./reveal-pairs-hash-suite";
import {
  measureReveal,
  REVEAL_IDS,
  REVEAL_PAIRS,
  type RevealGroup,
} from "./reveal-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: RevealGroup = process.env.GROUP === "b" ? "b" : "a";
const HOURS = 3_600_000;

describe(`정체를 알린 갈래와 알리지 않은 갈래(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const started = performance.now();
      const pairs = Object.fromEntries(
        REVEAL_IDS.map((id) => {
          const list = measureReveal(id, GROUP);
          const mean =
            list.reduce((sum, [, shown, hidden]) => sum + shown - hidden, 0) /
            list.length;
          const minutes = Math.round((performance.now() - started) / 60_000);
          console.log(id, list.length, mean.toFixed(2), `${minutes}분`);
          return [id, list];
        }),
      );
      const record = {
        source: revealPairsSourceHash(),
        rounds: REVEAL_PAIRS.rounds,
        pairs,
      };
      const file = new URL(`./reveal-pairs-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    12 * HOURS,
  );
});
