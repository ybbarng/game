/*
 * 마이티 초급 4 「주공의 첫 턴과 기루다 빼기」의 두 갈래 비교 재기(lead-pairs-suite.ts). 고수 다섯이 판을 끝까지 둬 자리 하나에
 * 5분쯤(맞는 패가 드문 자리는 훨씬 더), 한 묶음에 75분쯤 걸린다. 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/lead-pairs.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `lead-pairs-<묶음>.json`(시험만 읽는다)을
 * 새로 쓴다. `ONLY=firstMightyAce`처럼 주면 그 자리만 재서 요약을 찍고 기록과 견주지 않는다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 글이 기록과 맞는지 본다. 다섯 명 판의 수가 그대로인데 소스만 바뀌었으면 지문을
 * 손으로 고치지 않고 `restamp.strength.ts`로 뽑은 판을 다시 둬 확인하고 갱신한다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { leadPairsSourceHash } from "./lead-pairs-hash-suite";
import {
  LEAD_PAIRS,
  measurePairs,
  type PairGroup,
  pairStats,
  SITUATION_IDS,
} from "./lead-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: PairGroup = process.env.GROUP === "b" ? "b" : "a";
const ONLY = process.env.ONLY;
const HOURS = 3_600_000;

describe(`두 갈래 비교 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const ids = SITUATION_IDS.filter((id) => !ONLY || id === ONLY);
      const pairs = Object.fromEntries(
        ids.map((id) => {
          const measured = measurePairs(id, GROUP);
          console.log(id, JSON.stringify(pairStats(measured)));
          return [id, measured];
        }),
      );
      if (ONLY) return;
      const record = {
        source: leadPairsSourceHash(),
        rounds: LEAD_PAIRS.rounds,
        pairs,
      };
      const file = new URL(`./lead-pairs-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    4 * HOURS,
  );
});
