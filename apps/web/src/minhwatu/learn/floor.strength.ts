/*
 * 민화투 기본 전략 「바닥에 둘 때」 장면 찾기(floor-select-suite.ts). 둘이서·셋이서·넷이서 판을 인원마다 10만 판 둬 장면을 모으고
 * 기준을 넘는 장면마다 모든 수를 굴려 보느라 십 분 넘게 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/floor.strength.ts`로
 * 돈다(단위 시험 밖). 문제를 고르지 못한 까닭(docs/60-curriculum-minhwatu.md M8)을 다시 센다: 「내 약 카드 지키기」 후보로는
 * 묶음 검사를 지나는 넷을 만들 수 없다(`keepBound`).
 */
import { describe, expect, it } from "vitest";

import { collectFloor, FLOOR_SELECT, keepBound } from "./floor-select-suite";

declare const console: { log(...args: unknown[]): void };

describe("민화투 바닥에 둘 때 장면 찾기(컴퓨터 중수가 둔 둘이서·셋이서·넷이서 첫 판)", () => {
  it("내 약 카드 지키기 후보로는 두 개념을 모두 모르는 판정·「열끗을 고른다」·「띠를 피한다」를 함께 지나는 넷이 없다", () => {
    const started = performance.now();
    const pool = collectFloor(FLOOR_SELECT);
    for (const t of FLOOR_SELECT.tables)
      for (const c of ["feed", "keep"])
        console.log(
          `${t.players}인 ${c} ${pool.filter((x) => x.scene.captured.length === t.players && x.concept === c).length}`,
        );
    const b = keepBound(pool);
    console.log(
      `후보 ${pool.length}개, keep 하한 ${b.wrongMin} × 3 + ${b.anyMin} = ${b.bound} (넘으면 안 되는 합 ${b.limit}), ${Math.round(performance.now() - started)}ms`,
    );
    expect(pool.some((c) => c.concept === "keep")).toBe(true);
    expect(b.bound).toBeGreaterThanOrEqual(b.limit - 1e-9);
  });
});
