// @vitest-environment jsdom
// 판 결과 표의 돈 변화 칸. 파산한 판을 이어서 열면 판 앞의 돈을 알 수 없다
import { heuristicBot } from "@game/mighty-ai";
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { MightyLocalMatch } from "@/game/mighty-local-match";

import { RoundResultPanel } from "./OtherPanels";

afterEach(cleanup);

function firstRoundResult(): PlayerView {
  const match = new MightyLocalMatch({
    rules: presetRules("standard5"),
    seed: 41,
    bot: heuristicBot,
  });
  for (let i = 0; match.current().phase !== "roundEnd"; i++) {
    const view = match.current();
    if (!view.decision) throw new Error(`판이 끝나지 않았다: ${view.phase}`);
    match.submit(heuristicBot.decide(view, { seed: i }));
  }
  return match.current();
}

/** 표의 줄마다 마지막 칸(돈 변화) */
function changesWith(view: PlayerView, startMoney: number[]) {
  render(
    <RoundResultPanel
      view={view}
      startMoney={startMoney}
      seatName={(seat) => ["나", "민준", "서연", "지호", "하린"][seat] ?? ""}
      onSubmit={() => {}}
      onHome={() => {}}
      onRestart={undefined}
    />,
  );
  const table = screen.getAllByRole("table")[0] as HTMLTableElement;
  return [...table.rows].map((r) => r.cells[r.cells.length - 1]?.textContent);
}

it("판 앞의 돈을 알면 자리마다 바뀐 돈을 적는다", () => {
  const view = firstRoundResult();
  const expected = view.order.map((seat) => {
    const change = ((view.money[seat] ?? 0) - 100) * 10;
    return `${change > 0 ? "+" : ""}${change}`;
  });
  expect(changesWith(view, [100, 100, 100, 100, 100])).toEqual(expected);
});

it("판 앞의 돈을 모르면 0으로 적지 않고 비운다", () => {
  expect(changesWith(firstRoundResult(), [])).toEqual(["", "", "", "", ""]);
});
