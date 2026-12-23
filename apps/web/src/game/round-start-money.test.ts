// @vitest-environment jsdom

import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { afterEach, describe, expect, it } from "vitest";

import { replayArchive } from "@/review/replay";
import { showStep } from "@/review/replay-step";
import { replayTableFor } from "@/review/replay-tables";

import { MightyLocalMatch } from "./mighty-local-match";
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
