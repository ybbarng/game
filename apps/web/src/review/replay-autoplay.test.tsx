// @vitest-environment jsdom
// 다시 보기의 자동 재생이 기록 끝까지 가는지. 판과 판 사이에는 사람마다 「다음 판」을 누른 걸음이 남는데, 그 걸음은 보여 줄
// 사건이 없어 화면이 내내 쉬고 있다. 걸음이 바뀐 것을 보지 않으면 거기서 멈춘다
import { heartsNormalBot } from "@game/hearts-ai";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mightyKit } from "@/game/mighty-kit";
import { useGame } from "@/game/store";
import { heartsKit } from "@/hearts/kit";
import { useHearts } from "@/hearts/store";
import { scriptedOnecardArchive } from "@/onecard/review-script";
import { useOnecard } from "@/onecard/store";

import type { GameArchive } from "./archive";
import { ReplayView } from "./ReplayView";
import { replayArchive } from "./replay";
import { replayTableFor } from "./replay-tables";
import { type AnyGameKit, soloArchive } from "./solo-archive-fixture";

const intoSecondRound = (view: { roundNumber: number }) =>
  view.roundNumber === 2;

const CASES: {
  game: string;
  archive: () => GameArchive;
  rounds: number;
}[] = [
  {
    game: "mighty",
    archive: () =>
      soloArchive({
        game: "mighty",
        kit: mightyKit as AnyGameKit,
        rules: presetRules("standard5"),
        seed: 41,
        bot: heuristicBot,
        steps: 60,
        until: intoSecondRound,
      }),
    rounds: 2,
  },
  {
    game: "hearts",
    archive: () =>
      soloArchive({
        game: "hearts",
        kit: heartsKit as AnyGameKit,
        rules: WINDOWS_RULES,
        seed: 3,
        bot: heartsNormalBot,
        steps: 60,
        until: intoSecondRound,
      }),
    rounds: 2,
  },
  // 원카드는 한 판이 한 게임이다
  { game: "onecard", archive: scriptedOnecardArchive, rounds: 1 },
];

describe("다시 보기 자동 재생", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    cleanup();
    useGame.getState().leave();
    useHearts.getState().leave();
    useOnecard.getState().leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  for (const { game, archive, rounds } of CASES)
    it(`${game}: 판이 끝나는 걸음에서 켜면 기록 끝까지 가서 멈춘다`, () => {
      const table = replayTableFor(game);
      if (!table) throw new Error(`${game} 다시 보기 표가 없다`);
      const saved = archive();
      const replayed = replayArchive(table.kit, saved);
      expect(replayed.error).toBeNull();
      const spans = table.spans(replayed);
      expect(spans).toHaveLength(rounds);
      const last = replayed.states.length - 1;
      // 여러 판이면 첫 판이 끝나는 걸음부터, 한 판이면 처음부터
      const start = rounds > 1 ? (spans[0]?.end ?? 0) : 0;
      expect(last).toBeGreaterThan(start + 2);
      render(
        <ReplayView
          // 게임 화면 그림은 걸음을 넘기는 데 쓰지 않는다(쉬는지는 게임 상태가 정한다)
          table={{ ...table, Table: () => null }}
          replayed={replayed}
          log={saved.log}
          seat={0}
          seatNames={null}
          spans={spans}
          startIndex={start}
          name={(seat) => `${seat}번`}
          onExit={() => {}}
        />,
      );
      const bar = screen.getByRole("toolbar", { name: "다시 보기" });
      expect(bar.textContent).toContain(`1판 · ${start}/${last}`);
      fireEvent.click(screen.getByRole("button", { name: "자동 재생" }));
      // 걸음마다 연출이 끝나길 기다리는 것과 다음 걸음으로 가는 것, 많아야 두 번 감는다
      const stopped = () =>
        screen.queryByRole("button", { name: "자동 재생" }) !== null;
      for (let i = 0; i < (last - start + 1) * 2 && !stopped(); i++)
        act(() => {
          vi.advanceTimersByTime(10_000);
        });
      expect(bar.textContent).toContain(`${rounds}판 · ${last}/${last}`);
      expect(stopped()).toBe(true);
    });
});
