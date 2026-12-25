/*
 * 마이티 고급 2 「조커콜·조커 판단」의 두 갈래 비교와 조커가 있는 곳 재기(joker-pairs-suite.ts). 고수 다섯이 판을 끝까지 두어 오래
 * 걸린다(걸린 시간은 docs/60-curriculum-mighty.md 고급 2). 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/joker-pairs.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `joker-pairs-<묶음>.json`(시험만 읽는다)을
 * 새로 쓴다. `ONLY=callFriend`처럼 주면 그 자리만, `ONLY=places`면 조커가 있는 곳만 재서 요약을 찍고 기록과 견주지 않는다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 글이 기록과 맞는지 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { jokerPairsSourceHash } from "./joker-pairs-hash-suite";
import {
  JOKER_IDS,
  JOKER_PAIRS,
  measureJoker,
  measurePlaces,
} from "./joker-pairs-suite";
import type { PowerGroup } from "./power-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: PowerGroup = process.env.GROUP === "b" ? "b" : "a";
const ONLY = process.env.ONLY;
const HOURS = 3_600_000;

describe(`조커콜·조커 판단 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const places = !ONLY || ONLY === "places" ? measurePlaces(GROUP) : null;
      if (places) console.log("places", JSON.stringify(places));
      const ids = JOKER_IDS.filter((id) => !ONLY || id === ONLY);
      const pairs = measureJoker(ids, GROUP);
      for (const id of ids) {
        const diffs = (pairs[id] ?? []).map((p) => p[2] - p[3]);
        const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        const spread = diffs.reduce((a, d) => a + (d - mean) ** 2, 0);
        const error = Math.sqrt(spread / (diffs.length - 1) / diffs.length);
        const lastSeed = pairs[id]?.at(-1)?.[0];
        console.log(
          id,
          diffs.length,
          mean.toFixed(2),
          error.toFixed(2),
          lastSeed,
        );
      }
      if (ONLY) return;
      const record = {
        source: jokerPairsSourceHash(),
        rounds: JOKER_PAIRS.rounds,
        places,
        pairs,
      };
      const file = new URL(`./joker-pairs-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    12 * HOURS,
  );
});
