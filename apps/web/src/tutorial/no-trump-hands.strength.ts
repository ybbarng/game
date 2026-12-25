/*
 * 「노기루다·노프렌드·런」에서 무엇을 부를지 묻는 문제의 패와, 본 재기 옆의 패 재기(no-trump-hands-suite.ts). 묶음 둘을 따로 돌린다
 * (걸린 시간은 docs/60-curriculum-mighty.md 고급 3):
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/no-trump-hands.strength.ts`
 * 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 `no-trump-hands-<묶음>.json`(시험만 읽는다)을 새로 쓴다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BID_HANDS, type BidHandId } from "./no-trump-hands";
import {
  measureHand,
  measureNearby,
  NEARBY,
  type NearbyId,
  NO_TRUMP_HANDS,
} from "./no-trump-hands-suite";
import { noTrumpHandsSourceHash } from "./no-trump-pairs-hash-suite";
import {
  moneyStats,
  type NoTrumpGroup,
  type NoTrumpPair,
} from "./no-trump-pairs-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: NoTrumpGroup = process.env.GROUP === "b" ? "b" : "a";
const HOURS = 3_600_000;

describe(`무엇을 부를지 묻는 패 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const started = performance.now();
      const log = (id: string, pairs: NoTrumpPair[]) => {
        const { diff, se, front, back } = moneyStats(pairs);
        const minutes = Math.round((performance.now() - started) / 60_000);
        console.log(
          id,
          `돈 ${diff.toFixed(2)}±${se.toFixed(2)}`,
          "이긴 판",
          front.won,
          back.won,
          `${minutes}분`,
        );
        return pairs;
      };
      const record = {
        source: noTrumpHandsSourceHash(),
        rounds: NO_TRUMP_HANDS.rounds,
        hands: Object.fromEntries(
          (Object.keys(BID_HANDS) as BidHandId[]).map((id) => [
            id,
            log(id, measureHand(id, GROUP)),
          ]),
        ),
        nearby: Object.fromEntries(
          (Object.keys(NEARBY) as NearbyId[]).map((id) => [
            id,
            log(id, measureNearby(id, GROUP)),
          ]),
        ),
      };
      const file = new URL(`./no-trump-hands-${GROUP}.json`, import.meta.url);
      if (UPDATE) writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
      else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
    },
    12 * HOURS,
  );
});
