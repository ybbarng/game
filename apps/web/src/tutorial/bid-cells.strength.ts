/*
 * 마이티 초급 1 「공약 어림하기」 표 재기(bid-cells-suite.ts). 고수 다섯이 판을 끝까지 둬 한 묶음에 한 시간 가까이 걸린다.
 * 묶음 둘을 따로 돌린다:
 * `GROUP=a pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/bid-cells.strength.ts`
 * (`GROUP=b`도). 그냥 돌리면 다시 재서 기록과 같은지 보고, `UPDATE=1`을 주면 기록 파일(bid-cells-<묶음>.json)을 새로 쓴다.
 * 단위 시험은 기록이 지금 소스 지문에 맞는지, 표와 글이 기록과 같은지 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { bidCellsSourceHash } from "./bid-cells-hash-suite";
import { BID_CELLS, type BidGroup, measureBidCells } from "./bid-cells-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP: BidGroup = process.env.GROUP === "b" ? "b" : "a";

describe(`공약 어림 표 재기(묶음 ${GROUP})`, () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다", () => {
    const started = performance.now();
    const cells = measureBidCells(GROUP, (line) =>
      console.log(
        `${line} ${Math.round((performance.now() - started) / 1000)}초`,
      ),
    );
    const record = {
      source: bidCellsSourceHash(),
      rounds: BID_CELLS.rounds,
      cells,
    };
    const file = new URL(`./bid-cells-${GROUP}.json`, import.meta.url);
    if (UPDATE) writeFileSync(file, `${JSON.stringify(record)}\n`);
    else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
  });
});
