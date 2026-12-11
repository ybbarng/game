// @vitest-environment node

import { heartsNormalBot } from "@game/hearts-ai";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameKit, KitBot } from "@/game/kit";
import { LocalMatch } from "@/game/local-match";
import { mightyKit } from "@/game/mighty-kit";
import { useGame } from "@/game/store";
import { heartsKit } from "@/hearts/kit";
import { useHearts } from "@/hearts/store";

import type { GameArchive } from "./archive";
import { replayArchive } from "./replay";
import { showStep, stepForward } from "./replay-step";
import type { AnyReplayHost } from "./replay-table";
import { replayTableFor } from "./replay-tables";

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 달라 틀은 모양만 본다
type AnyKit = GameKit<any, any, any, any, any, any>;

/** 사람 자리도 컴퓨터가 두게 해 대국 하나를 남긴다(앞 걸음 n개만) */
function archived(
  game: string,
  kit: AnyKit,
  rules: unknown,
  seed: number,
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
  bot: KitBot<any, any>,
  steps: number,
): GameArchive {
  const match = new LocalMatch({ kit, rules, seed, bot });
  for (let i = 0; i < steps; i++) {
    const view = match.current() as { decision: unknown };
    if (!view.decision) break;
    match.submit(bot.decide(view, { seed: i }));
  }
  const saved = match.save();
  return {
    id: `solo:${seed}`,
    game,
    mode: "solo",
    startedAt: 0,
    updatedAt: 0,
    rules: saved.rules,
    seed: saved.seed,
    log: saved.log,
    seat: 0,
    seatNames: null,
    rounds: 0,
    over: false,
  };
}

/** 연달아 넘길 걸음 수. 두 게임 모두 첫 턴이 끝나는 걸음(trickWon)을 지나도록 넉넉히 */
const STEPS = 40;

const CASES = [
  {
    game: "mighty",
    archive: () =>
      archived(
        "mighty",
        mightyKit as AnyKit,
        presetRules("standard5"),
        41,
        heuristicBot,
        STEPS + 5,
      ),
    shown: () => useGame.getState(),
  },
  {
    game: "hearts",
    archive: () =>
      archived(
        "hearts",
        heartsKit as AnyKit,
        { ...WINDOWS_RULES, endScore: 30 },
        3,
        heartsNormalBot,
        STEPS + 5,
      ),
    shown: () => useHearts.getState(),
  },
] as const;

describe("다시 보기: 한 걸음 앞으로", () => {
  // 연출 시계를 멈춰 둔다. 사람이 앞 걸음 연출(프렌드 선언 3초 등)이 끝나기 전에 또 누르는 경우다
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    useGame.getState().leave();
    useHearts.getState().leave();
    vi.useRealTimers();
  });

  for (const { game, archive, shown } of CASES) {
    it(`${game}: 연출이 끝나기 전에 연달아 눌러도 게임 화면은 걸음마다 그 걸음 상태를 보인다(단계·차례·손패까지 화면 상태 전체)`, () => {
      const table = replayTableFor(game);
      if (!table) throw new Error(`${game} 다시 보기 표가 없다`);
      const replayed = replayArchive(table.kit, archive());
      expect(replayed.error).toBeNull();
      expect(replayed.states.length).toBeGreaterThan(STEPS);
      let host: AnyReplayHost | null = showStep(table, replayed, 0, null, 0);
      for (let k = 0; k < STEPS; k++) {
        host = stepForward(table, host, replayed, null);
        if (!host) throw new Error("기록 끝에 닿았다");
        expect(host.index).toBe(k + 1);
        expect(shown().view).toEqual(host.current());
      }
    });

    it(`${game}: 연출이 끝나기 전에 넘긴 걸음도 그 걸음의 연출을 보인다(사건 글·발표 상자, 턴을 마친 카드)`, () => {
      const table = replayTableFor(game);
      if (!table) throw new Error(`${game} 다시 보기 표가 없다`);
      const replayed = replayArchive(table.kit, archive());
      let host: AnyReplayHost | null = showStep(table, replayed, 0, null, 0);
      const trickSteps: number[] = [];
      for (let k = 0; k < STEPS; k++) {
        host = stepForward(table, host, replayed, null);
        if (!host) throw new Error("기록 끝에 닿았다");
        const events = replayed.events[host.index] as { type: string }[];
        expect(shown().events).toEqual(events);
        if (events.some((e) => e.type === "trickWon")) {
          trickSteps.push(host.index);
          // 이긴 카드를 바닥에 잠시 남기는 연출
          expect(shown().shownTrick).toEqual(
            (host.current() as { tricks: unknown[] }).tricks.at(-1),
          );
        }
      }
      // 턴이 끝나는 걸음을 실제로 지났는지(지나지 않으면 위 확인이 빈다)
      expect(trickSteps.length).toBeGreaterThan(0);
    });

    it(`${game}: 화면이 쉬고 있으면 같은 다시 보기에 그 걸음 사건을 흘려보낸다(카드 내는 연출이 돈다)`, () => {
      const table = replayTableFor(game);
      if (!table) throw new Error(`${game} 다시 보기 표가 없다`);
      const replayed = replayArchive(table.kit, archive());
      const host = showStep(table, replayed, 0, null, 3);
      expect(table.isIdle()).toBe(true);
      expect(stepForward(table, host, replayed, null)).toBe(host);
      expect(host.index).toBe(4);
      expect(table.isIdle()).toBe(false);
    });
  }
});
