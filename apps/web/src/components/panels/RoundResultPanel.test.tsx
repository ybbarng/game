// @vitest-environment jsdom
// 판 결과 표의 돈 변화 칸. 파산한 판을 이어서 열면 판 앞의 돈을 모르는 자리가 있다
import type { PlayerView } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { firstRound } from "@/game/bot-rounds-fixture";
import type { StartMoney } from "@/game/round-start-money";

import { RoundResultPanel } from "./OtherPanels";

afterEach(cleanup);

/** 표의 줄마다 마지막 칸(돈 변화) */
function changesWith(view: PlayerView, startMoney: StartMoney) {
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
  // 접어 둔 「이번 판 분석」 표 뒤가 돈 표다
  const table = screen.getAllByRole("table").at(-1) as HTMLTableElement;
  return [...table.rows].map((r) => r.cells[r.cells.length - 1]?.textContent);
}

/** 표의 줄 차례대로, 100에서 시작한 판의 돈 변화(화면은 10배) */
const changes = (view: PlayerView) =>
  view.order.map((seat) => {
    const change = ((view.money[seat] ?? 0) - 100) * 10;
    return change < 0 ? `−${-change}` : `${change > 0 ? "+" : ""}${change}`;
  });

it("판 앞의 돈을 알면 자리마다 바뀐 돈을 적는다", () => {
  const { view, start } = firstRound();
  expect(changesWith(view, start)).toEqual(changes(view));
});

it("런이면 기본 점수가 20인 규칙에서는 셈의 첫 값이 20이라 곱한 값이 맞는다", () => {
  const { view, start } = firstRound();
  if (!view.result) throw new Error("끝난 판이 아니다");
  const result = {
    ...view.result,
    base: 31,
    staticRun: true,
    multipliers: ["noKiruda" as const],
    moved: 40,
  };
  changesWith({ ...view, result }, start);
  expect(document.body.textContent).toContain(
    "기본 20(런) × 2(노기루다) = 한 사람당 40",
  );
});

it("판 앞의 돈을 모르는 자리만 0으로 적지 않고 비운다", () => {
  const { view, start } = firstRound();
  const unknown = view.order[1];
  expect(
    changesWith(
      view,
      start.map((m, seat) => (seat === unknown ? undefined : m)),
    ),
  ).toEqual(changes(view).map((c, i) => (i === 1 ? "" : c)));
});
