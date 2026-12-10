/*
 * 민화투 기본 전략 「바닥에 둘 때」 장면 고르기와 컴퓨터 비교(floor-select-suite.ts). 둘이서·셋이서·넷이서 판을 인원마다 10만 판 둬
 * 장면을 모으고 기준을 넘는 장면마다 모든 수를 굴려 보고 고수 컴퓨터를 돌리느라 십 분 넘게 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/floor.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 floor-lessons.test.ts는 기록(floor-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려 보기
 * 결과가 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다
 * (그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./floor-bench.json";
import {
  FLOOR_SELECT,
  type FloorPicked,
  selectFloor,
} from "./floor-select-suite";
import { floorSourceHash } from "./strategy-hash-suite";
import type { Move } from "./yak-quiz";
import { expertAgrees } from "./yak-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 바닥에 둘 때 장면 고르기(컴퓨터 중수가 둔 둘이서·셋이서·넷이서 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const { pool, keep, problems } = selectFloor(FLOOR_SELECT, (line) =>
      console.log(line),
    );
    if (!problems) throw new Error("묶음 검사를 지나는 조합이 없다");
    const candidates = FLOOR_SELECT.tables.map((t) => ({
      players: t.players,
      feed: pool.filter(
        (c) => c.scene.captured.length === t.players && c.concept === "feed",
      ).length,
      keep: pool.filter(
        (c) => c.scene.captured.length === t.players && c.concept === "keep",
      ).length,
    }));
    console.log(
      `후보 ${pool.length}개 ${JSON.stringify(candidates)}, keep 하한 ${keep.bound}(넘으면 안 되는 합 ${keep.limit}), 문제 ${problems.length}개, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: floorSourceHash(),
        ...FLOOR_SELECT,
        candidates,
        keep,
        problems,
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./floor-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });

  it("기록의 문제마다 고수 컴퓨터(한 수에 1,000판 둬 보기)가 두 씨앗 모두 정답과 같은 수를 고른다", () => {
    const problems = (RECORD as unknown as { problems: FloorPicked[] })
      .problems;
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems)
      expect(expertAgrees(p.scene, p.options[0] as Move)).toBe(true);
  });
});
