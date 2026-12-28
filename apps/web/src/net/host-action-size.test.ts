// @vitest-environment node
// 게임마다 받는 행동의 크기가 정직한 행동보다 넉넉하고, 마이티는 물음에 실어도 물음 크기 안에 드는지 본다
import { createRng } from "@game/core";
import { MAX_QUERY_CHARS } from "@game/fair-play";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { BOARD_CASES, CARD_CASES } from "@/game/bot-plan-fixture";
import type { GameKit } from "@/game/kit";

import { fitsAction, maxActionChars } from "./host-action-size";

type AnyKit = GameKit<never, never, never, never, never>;
interface Case {
  kit: AnyKit;
  rules: object;
}
const CASES = [...CARD_CASES, ...BOARD_CASES] as unknown as Case[];

/** 마이티는 판 구성마다 내는 행동이 다르다(버리는 장수 등) */
const MORE: Record<string, object[]> = {
  mighty: [presetRules("standard2"), presetRules("standard7")],
};

/** 컴퓨터끼리 `steps`걸음까지 두며 본 가장 긴 행동 */
function longestAction({ kit, rules }: Case, steps: number): number {
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 다른 형을 한 틀로 둔다
  const any = kit as any;
  const bot = any.botFor(0) ?? any.botFor(1);
  let longest = 0;
  for (const extra of MORE[any.id] ?? [{}]) {
    let { state } = any.createMatch({ ...rules, ...extra }, 3);
    for (let i = 0; i < steps; i++) {
      const seat = any.pendingSeats(state)[0];
      const next =
        seat === undefined
          ? any.autoAction?.(state, i)
          : {
              seat,
              action: bot.decide(any.viewOf(state, seat), createRng(i)),
            };
      if (!next) break;
      if (seat !== undefined)
        longest = Math.max(longest, JSON.stringify(next.action).length);
      const result = any.step(state, next.seat, next.action);
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    }
  }
  return longest;
}

/** JSON으로 꼭 `chars`자가 되는 행동 */
const actionOf = (chars: number) => {
  const empty = JSON.stringify({ type: "play", card: "" }).length;
  return { type: "play", card: "x".repeat(chars - empty) };
};

describe("받는 행동의 크기", () => {
  // 2026-12-26에 컴퓨터끼리 오래 둬서 잰 가장 긴 행동은 은하 168자(약속 지문 둘), 윷 143자, 마이티 80자(버리기)였다
  it.each(CASES.map((c) => [c.kit.id, c] as const))(
    "%s: 가장 긴 정직한 행동의 두 배 넘게 받는다",
    (id, one) => {
      const longest = longestAction(one, 300);
      expect(longest).toBeGreaterThan(0);
      expect(maxActionChars(id)).toBeGreaterThanOrEqual(longest * 2);
    },
  );

  it("마이티: 받는 가장 큰 행동을 실은 물음도 물음 크기보다 20자 넘게 작다", () => {
    const most = maxActionChars("mighty");
    // 방장은 낸 카드에 덱 자리(`deckSlot`)를 붙여 약속에 싣는다(host-table.ts)
    const action = { ...actionOf(most), deckSlot: 9_999 };
    const by = { at: 99_999, seat: 6, action };
    const queries = [
      { kind: "friend", deal: 9_999, seat: 6, slot: 9_999 },
      { kind: "kill", deal: 9_999, card: "S10" },
    ];
    const longest = Math.max(
      ...queries.map((query) => JSON.stringify([query, by]).length),
    );
    expect(MAX_QUERY_CHARS - longest).toBeGreaterThanOrEqual(20);
  });

  it("정해 둔 크기까지 받고, 한 자라도 넘으면 받지 않는다", () => {
    const most = maxActionChars("mighty");
    expect(fitsAction("mighty", actionOf(most))).toBe(true);
    expect(fitsAction("mighty", actionOf(most + 1))).toBe(false);
  });
});
