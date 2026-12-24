/*
 * 마이티 초급 1 「공약 어림하기」 표 재기(bid-cells-suite.ts). 고수 다섯이 판을 끝까지 둬 한 묶음에 한 시간이 넘게 걸린다.
 * 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/bid-cells.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일 둘을 새로 쓴다: 판마다 씨앗과 득점을 적은
 * `bid-rounds-<묶음>.json`(시험만 읽는다)과 칸마다 득점 분포만 모은 `bid-cells-<묶음>.json`(화면이 쓴다). `ROUNDS=2`처럼 주면
 * 칸마다 그만큼만 두고 걸린 시간만 찍는다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 표와 글이 기록과 같은지 본다. 다섯 명 판의 수가 그대로인데 소스만 바뀌었으면 지문을
 * 손으로 고치지 않고 `restamp.strength.ts`로 뽑은 판을 다시 둬 확인하고 갱신한다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { bidCellsSourceHash } from "./bid-cells-hash-suite";
import {
  BID_CELLS,
  type BidGroup,
  measureBidCells,
  summarize,
} from "./bid-cells-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: BidGroup = process.env.GROUP === "b" ? "b" : "a";
const TRIAL = Number(process.env.ROUNDS ?? 0);
const HOURS = 3_600_000;

describe(`공약 어림 표 재기(묶음 ${GROUP})`, () => {
  it(
    UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
    () => {
      const started = performance.now();
      const seconds = () => Math.round((performance.now() - started) / 1000);
      const measured = measureBidCells(
        GROUP,
        (line) => console.log(`${line} ${seconds()}초`),
        TRIAL || BID_CELLS.rounds,
      );
      if (TRIAL) return;
      const head = { source: bidCellsSourceHash(), rounds: BID_CELLS.rounds };
      const files = {
        rounds: { source: head.source, ...measured },
        cells: { ...head, ...summarize(measured) },
      };
      for (const [name, record] of Object.entries(files)) {
        const file = new URL(`./bid-${name}-${GROUP}.json`, import.meta.url);
        if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
        else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
      }
    },
    4 * HOURS,
  );
});
