/*
 * 잡을까 말까 해설이 말하는 한의 수(그사이 내 기물을 잡는 수)를 다섯 걸음 읽어 본다. 몇 초 걸려 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/trade-reply.strength.ts`
 * 로 돈다. 문제를 더하거나 바꾸면 `UPDATE=1`을 주고 돌려, 통과한 판의 지문을 다시 적는다
 */
import { writeFileSync } from "node:fs";
import { applyMove, legalMoves } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import CHECKED from "./trade-reply-checked.json";
import { replyKeys } from "./trade-reply-hash-suite";
import { costOf, losesMoreThan, meanwhileTrades } from "./trade-reply-suite";

declare const process: { env: Record<string, string | undefined> };

describe("잡을까 말까 해설이 말하는 한의 수", () => {
  const passed = new Set<string>();

  it.each(meanwhileTrades().map((t) => [t.puzzle.id, t] as const))(
    "%s: 함정 뒤 한의 가장 좋은 받기이고, 정답 뒤에는 아니다",
    (id, { board, answer, trap, hit }) => {
      const cost = costOf(board, trap, hit);
      expect(cost).toBeGreaterThan(0);
      expect(losesMoreThan(board, trap, cost)).toBe(false);
      const still = legalMoves(applyMove(board, answer), "h").some(
        (m) => m.from === hit.from && m.to === hit.to,
      );
      if (still)
        expect(losesMoreThan(board, answer, costOf(board, answer, hit))).toBe(
          true,
        );
      passed.add(id);
    },
  );

  it("읽은 판의 지문이 적어 둔 것과 같다", () => {
    const keys = replyKeys();
    expect([...passed]).toEqual(Object.keys(keys));
    if (process.env.UPDATE === "1")
      writeFileSync(
        new URL("./trade-reply-checked.json", import.meta.url),
        `${JSON.stringify(keys, null, 2)}\n`,
      );
    else expect(CHECKED).toEqual(keys);
  });
});
