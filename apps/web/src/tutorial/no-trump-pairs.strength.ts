/*
 * 마이티 고급 3 「노기루다·노프렌드·런」의 두 갈래 비교, 고수의 솜씨, 고수끼리 둔 판 재기(no-trump-pairs-suite.ts). 고수 다섯이 판을
 * 끝까지 두어 오래 걸린다(걸린 시간은 docs/60-curriculum-mighty.md 고급 3). 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/no-trump-pairs.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `no-trump-pairs-<묶음>.json`(시험만 읽는다)을
 * 새로 쓴다. `ONLY=longBack`처럼 주면 그 자리만, `ONLY=skill`이나 `ONLY=free`면 그것만 재서 요약을 찍고 기록과 견주지 않는다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 글이 기록과 맞는지 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { noTrumpPairsSourceHash } from "./no-trump-pairs-hash-suite";
import {
  measureFree,
  measureNoTrump,
  measureSkill,
  NO_TRUMP_IDS,
  NO_TRUMP_PAIRS,
  type NoTrumpGroup,
  type NoTrumpPair,
} from "./no-trump-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: NoTrumpGroup = process.env.GROUP === "b" ? "b" : "a";
const ONLY = process.env.ONLY;
const HOURS = 3_600_000;

const summary = (diffs: number[]) => {
  const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  const spread = diffs.reduce((a, d) => a + (d - mean) ** 2, 0);
  const error = Math.sqrt(spread / (diffs.length - 1) / diffs.length);
  return `${mean.toFixed(2)}±${error.toFixed(2)}`;
};

describe(`노기루다·노프렌드·런 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const started = performance.now();
      const minutes = () =>
        `${Math.round((performance.now() - started) / 60_000)}분`;
      const skill = !ONLY || ONLY === "skill" ? measureSkill(GROUP) : null;
      if (skill) console.log("skill", JSON.stringify(skill), minutes());
      const pairs: Record<string, NoTrumpPair[]> = {};
      for (const id of NO_TRUMP_IDS) {
        if (ONLY && id !== ONLY) continue;
        const list = measureNoTrump([id], GROUP)[id] as NoTrumpPair[];
        pairs[id] = list;
        console.log(
          id,
          list.length,
          "돈",
          summary(list.map((p) => p[3] - p[4])),
          "장수",
          summary(list.map((p) => p[1] - p[2])),
          "이긴 판",
          list.filter((p) => p[3] >= 0).length,
          list.filter((p) => p[4] >= 0).length,
          "마지막 씨앗",
          list.at(-1)?.[0],
          minutes(),
        );
      }
      const free = !ONLY || ONLY === "free" ? measureFree(GROUP) : null;
      if (free) console.log("free", JSON.stringify(free), minutes());
      if (ONLY) return;
      const record = {
        source: noTrumpPairsSourceHash(),
        rounds: NO_TRUMP_PAIRS.rounds,
        skill,
        free,
        pairs,
      };
      const file = new URL(`./no-trump-pairs-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    12 * HOURS,
  );
});
