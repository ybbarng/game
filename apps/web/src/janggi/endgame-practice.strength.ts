/*
 * 끝내기 연습 시험(endgame-practice-{a,a2,a3,b,c}.test.ts)을 기록 대신 진짜 승패표로 돌리고, 시험이 읽은 칸이
 * 기록(endgame-practice-tables.json)과 같은지 본다. 표 일곱을 만들어 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/endgame-practice.strength.ts`
 * 로 돈다(이 맥에서 30초쯤). 표 자체를 엔진으로 넓게 확인하는 것은 endgame-table.strength.ts다.
 *
 * 기록 새로 만들기: 표를 만드는 소스나 연습·판정을 바꾸면 `UPDATE=1`을 주고 돌린다(기록 파일을 다시 쓴다).
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { referenceValue } from "@game/janggi-ai/endgame-check";
import {
  boardOfIndex,
  clearEndgameTables,
} from "@game/janggi-ai/endgame-table";
import { beforeAll, describe, expect, it } from "vitest";

import { ENDGAME_PRACTICES, practiceKey } from "./endgame-practice-suite";
import RECORDED from "./endgame-practice-tables.json";
import {
  parseTableKey,
  recordedReads,
  recordReads,
} from "./endgame-practice-tables-suite";

// 단위 시험을 그대로 불러 이 bench 안에서 돌린다
import "./endgame-practice-a.test";
import "./endgame-practice-a2.test";
import "./endgame-practice-a3.test";
import "./endgame-practice-b.test";
import "./endgame-practice-c.test";

declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 표 만들기 상한. bench 설정은 시험 상한만 늘려 hook 기본 10초에 걸린다 */
const BUILD_LIMIT_MS = 600_000;

beforeAll(() => {
  recordReads(
    [...new Set(ENDGAME_PRACTICES.map(practiceKey))].map(parseTableKey),
  );
}, BUILD_LIMIT_MS);

// 불러온 시험이 모두 끝난 뒤에 돈다(한 파일의 시험은 적힌 차례대로 돈다)
describe("끝내기 연습 기록", () => {
  it(UPDATE ? "기록을 새로 쓴다" : "진짜 표로 읽은 칸이 기록과 같다", () => {
    const now = recordedReads();
    if (UPDATE)
      writeFileSync(
        fileURLToPath(
          new URL("./endgame-practice-tables.json", import.meta.url),
        ),
        `${JSON.stringify(now, null, 2)}\n`,
      );
    else expect(RECORDED).toEqual(now);
  });

  it("읽은 칸마다 엔진 규칙으로 다시 센 값과 같다", () => {
    const { tables } = recordedReads();
    clearEndgameTables();
    let checked = 0;
    for (const [key, cells] of Object.entries(tables)) {
      const { material, rule } = parseTableKey(key);
      for (const cell of cells.split(" ")) {
        const [index = -1, value] = cell.split(":").map(Number);
        const pos = boardOfIndex(material, index);
        if (!pos) throw new Error(`놓일 수 없는 판: ${key} ${index}`);
        expect(
          referenceValue(pos.board, pos.toMove, rule),
          `${key} ${index}`,
        ).toBe(value);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
