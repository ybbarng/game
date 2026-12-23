// @vitest-environment jsdom

import { heuristicBot } from "@game/mighty-ai";
import { presetRules, type RulePresetId } from "@game/mighty-engine";
import { afterEach, describe, expect, it } from "vitest";

import { replayArchive } from "@/review/replay";
import { showStep } from "@/review/replay-step";
import { replayTableFor } from "@/review/replay-tables";

import { MightyLocalMatch } from "./mighty-local-match";
import { roundStartMoney } from "./round-start-money";
import { useGame } from "./store";

/** 컴퓨터끼리 첫 판을 끝까지 둔 대국. 판 앞의 돈은 모두 같다 */
function firstRoundOver() {
  const match = new MightyLocalMatch({
    rules: presetRules("standard5"),
    seed: 41,
    bot: heuristicBot,
  });
  const start = [...match.current().money];
  for (let i = 0; match.current().phase !== "roundEnd"; i++) {
    const view = match.current();
    if (!view.decision) throw new Error(`판이 끝나지 않았다: ${view.phase}`);
    match.submit(heuristicBot.decide(view, { seed: i }));
  }
  expect(match.current().money).not.toEqual(start);
  return { match, start };
}

afterEach(() => useGame.getState().leave());

describe("끝난 판의 화면에서 거꾸로 센 시작 돈", () => {
  it.each([2, 3, 4, 5, 6, 7])(
    "표준 %i마: 열 판 모두 그 판을 시작할 때의 돈과 같다",
    (players) => {
      const match = new MightyLocalMatch({
        rules: presetRules(`standard${players}` as RulePresetId),
        seed: 7,
        bot: heuristicBot,
      });
      const start = new Map([[1, [...match.current().money]]]);
      const seen = new Map<number, number[]>();
      match.subscribe(({ view, events }) => {
        if (events.some((e) => e.type === "roundStarted"))
          start.set(view.roundNumber, [...view.money]);
        if (view.phase === "roundEnd")
          seen.set(view.roundNumber, roundStartMoney(view));
      });
      for (let i = 0; seen.size < 10; i++) {
        const view = match.current();
        if (!view.decision) throw new Error(`멈췄다: ${view.phase}`);
        match.submit(heuristicBot.decide(view, { seed: i }));
      }
      for (const [round, money] of seen)
        expect(money, `${round}판`).toEqual(start.get(round));
    },
  );

  it("돈이 0이 된 사람이 있으면 덜 낸 만큼을 알 수 없어 비어 있다", () => {
    const view = firstRoundOver().match.current();
    expect(roundStartMoney({ ...view, money: [220, 95, 105, 0, 80] })).toEqual(
      [],
    );
  });
});

describe("판이 끝난 화면을 바로 열었을 때 판 시작의 돈", () => {
  it("이어하기", () => {
    const { match, start } = firstRoundOver();
    useGame.getState().resume(match.save());
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });

  it("온라인 대국에 다시 들어오기", () => {
    const { match, start } = firstRoundOver();
    match.drain(); // 다시 들어온 기기는 지난 화면을 받지 않고 지금 화면만 받는다
    useGame.getState().attachOnline(match, ["나", "가", "나나", "다", "라"]);
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });

  it("다시 보기에서 판 끝으로 바로 가기", () => {
    const { match, start } = firstRoundOver();
    const table = replayTableFor("mighty");
    if (!table) throw new Error("마이티 다시 보기 표가 없다");
    const { rules, seed, log } = match.save();
    const replayed = replayArchive(table.kit, {
      id: "solo:41",
      game: "mighty",
      mode: "solo",
      startedAt: 0,
      updatedAt: 0,
      rules,
      seed,
      log,
      seat: 0,
      seatNames: null,
      rounds: 1,
      over: false,
    });
    showStep(table, replayed, 0, null, replayed.states.length - 1);
    expect(useGame.getState().view?.phase).toBe("roundEnd");
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });
});
