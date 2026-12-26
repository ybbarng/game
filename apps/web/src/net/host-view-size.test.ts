// @vitest-environment node
// 게임마다 정직하게 만들 수 있는 큰 화면을 재서, 받는 크기에 넉넉한 여유가 있는지 본다. 표의 수는 컴퓨터끼리 오래 둔
// 여러 대국에서 잰 가장 큰 화면(JSON 글자 수)이다(2026-12-26). 화면에 칸을 더해 이 수를 넘으면 다시 재서 고친다
import { createRng } from "@game/core";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { BOARD_CASES, CARD_CASES } from "@/game/bot-plan-fixture";
import type { GameKit } from "@/game/kit";

import { maxViewChars, SIZED_GAMES } from "./host-view-size";

/**
 * 사람 수와 판 수가 가장 많고 화면이 가장 길어지는 규칙, 잰 크기. 하트의 판 수(끝 점수)는 아래 시험이 따로 본다. 마이티는
 * 2~7명을 모두 재서 가장 큰 7명을 적었다(2명 4,027 · 5명 4,788 · 7명 5,085)
 */
const LARGEST: Record<string, [rules: object, measured: number]> = {
  mighty: [presetRules("standard7"), 5_085],
  hearts: [{ passCount: 4 }, 2_735],
  gostop: [{ players: 3, rounds: 20 }, 8_167],
  minhwatu: [{ players: 4, rounds: 9 }, 5_183],
  nyrongppong: [{ players: 5, rounds: 10, stopLimit: 10 }, 819],
  onecard: [{ players: 5, handSize: 7, bankruptAt: 24 }, 1_428],
  omok: [{ variant: "free", winsToFinish: 5 }, 1_073],
  janggi: [{ winsToFinish: 5 }, 15_906],
  chess: [{ winsToFinish: 5 }, 53_409],
  baduk: [{ size: 19 }, 21_049],
  baseball: [{ digits: 4, winsToFinish: 5 }, 1_399],
  yut: [{ players: 4, pieces: 5, mode: "solo" }, 2_659],
  galaxy: [
    {
      players: 4,
      length: "long",
      takeover: true,
      seasonal: true,
      meteor: true,
      moon: true,
      requests: true,
    },
    9_220,
  ],
};

type AnyKit = GameKit<never, never, never, never, never>;
interface Case {
  kit: AnyKit;
  rules: object;
}
const CASES = [...CARD_CASES, ...BOARD_CASES] as unknown as Case[];

/** 컴퓨터끼리 `steps`걸음까지 두며 본 가장 큰 화면 */
function largestView({ kit, rules }: Case, steps: number): number {
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 다른 형을 한 틀로 둔다
  const any = kit as any;
  const bot = any.botFor(0) ?? any.botFor(1);
  let { state } = any.createMatch({ ...rules, ...LARGEST[any.id]?.[0] }, 3);
  let largest = 0;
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
    const result = any.step(state, next.seat, next.action);
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    const { length } = JSON.stringify(any.viewOf(state, 1));
    largest = Math.max(largest, length);
  }
  return largest;
}

describe("받는 화면의 크기", () => {
  it("온라인 방이 있는 게임을 모두 정해 둔다", () => {
    const folders = Object.keys(import.meta.glob("../*/kit.ts")).map(
      (path) => path.split("/")[1],
    );
    // 마이티의 킷은 `game/`에 있다
    const games = folders.map((name) => (name === "game" ? "mighty" : name));
    expect([...SIZED_GAMES].sort()).toEqual(games.sort());
    expect(Object.keys(LARGEST).sort()).toEqual(games.sort());
  });

  it.each(CASES.map((c) => [c.kit.id, c] as const))(
    "%s: 잰 크기의 다섯 배가 넘고, 지금 화면도 잰 크기를 넘지 않는다",
    (id, one) => {
      const measured = LARGEST[id]?.[1] ?? Number.POSITIVE_INFINITY;
      expect(maxViewChars(id, one.rules)).toBeGreaterThan(measured * 5);
      const largest = largestView(one, 60);
      expect(largest).toBeGreaterThan(0);
      expect(largest).toBeLessThanOrEqual(measured);
    },
  );

  it("하트는 끝 점수가 커서 판이 많아져도 화면이 받는 크기의 5분의 1을 넘지 않는다", () => {
    // 판마다 네 자리의 점수 한 줄(`[13,13,-10,10],`)이 늘고, 한 판에 적어도 16점이 나온다
    for (const endScore of [10, 100, 9_999]) {
      const rounds = (endScore * 4) / 16;
      const longest = 2_735 + rounds * "[13,13,-10,10],".length;
      expect(maxViewChars("hearts", { endScore })).toBeGreaterThan(longest * 5);
    }
  });

  // 판 게임 화면은 둔 수가 쌓여 수마다 길어진다. 2026-12-26에 잰 한 수의 글자 수는 체스 153, 장기 194, 바둑 46, 오목 4였다
  it.each(["chess", "janggi", "baduk", "omok"])(
    "%s: 한 수에 느는 글자 수로 받는 크기까지 천 수 넘게 둘 수 있다",
    (id) => {
      const one = CASES.find((c) => c.kit.id === id);
      if (!one) throw new Error(id);
      const first = largestView(one, 1);
      const moves = 40;
      const perMove = (largestView(one, moves) - first) / moves;
      expect(perMove).toBeGreaterThan(0);
      expect((maxViewChars(id, one.rules) - first) / perMove).toBeGreaterThan(
        1_000,
      );
    },
  );
});
