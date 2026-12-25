// @vitest-environment jsdom
// 점수와 돈의 음수는 모든 화면에서 빼기 기호(−)로 보인다. 자리마다의 점수를 글에 그대로 넣으면 붙임표(-)가 되어 한 화면에 두
// 기호가 섞이므로 `lib/signed`를 거친다. 값을 꺼내 다른 이름으로 부른 뒤 그대로 그리는 것은 소스로 찾지 못해, 그런 표는 그려서 본다
import {
  createMatch,
  type MatchState,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Scoreboard } from "./components/Scoreboard";
import { firstRound } from "./game/bot-rounds-fixture";
import { gostopKit } from "./gostop/kit";
import { ScoreSheet } from "./hearts/components/ScoreSheet";
import { HwatuTotals } from "./hwatu/components/HwatuTotals";
import { nyrongppongKit } from "./nyrongppong/kit";
import { HeartsRound } from "./review/HeartsRound";

const sources: Record<string, string> = import.meta.glob(
  [
    "./**/*.{ts,tsx}",
    "!./**/*.test.{ts,tsx}",
    // 원카드의 `scores`는 남은 카드 장수라 음수가 없다
    "!./onecard/**",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** `{view.scores[seat] ?? 0}`처럼 자리의 점수나 돈을 글에 그대로 넣은 자리. 속성에 넘기는 것(`money={…}`)은 뺀다 */
const RAW =
  /(?<!=)\{\s*[\w.?]*\b(?:scores|totals|money|roundPoints|takenPoints|deltas)\??\.?\[\w+\](?:\s*\?\?\s*0)?\s*\}|(?:(?<!=)\{|String\()shownMoney\([\w.[\]? ]+\)\s*[})]/g;

afterEach(cleanup);

const name = (seat: number) => `자리${seat}`;
const cells = (table: HTMLElement) =>
  [...table.querySelectorAll("td")].map((c) => c.textContent);

it("자리의 점수나 돈을 부호 함수 없이 글에 넣은 곳이 없다", () => {
  const raw = Object.entries(sources).flatMap(([path, src]) =>
    [...src.matchAll(RAW)].map((m) => `${path} ${m[0]}`),
  );
  expect(raw).toEqual([]);
});

it.each([
  "합 {view.scores[me] ?? 0}",
  "<td>{view.scores[seat]}</td>",
  "+{round.roundPoints?.[s] ?? 0}",
  "<td>{shownMoney(after)}</td>",
])("점검은 %s를 찾는다", (text) => {
  expect(text.match(RAW)).toHaveLength(1);
});

it("화투 합계 표", () => {
  render(<HwatuTotals totals={[-7, 0, 12]} name={name} me={0} />);
  expect(cells(screen.getByRole("table"))).toEqual([
    ...["자리0", "−7점"],
    ...["자리1", "0점"],
    ...["자리2", "12점"],
  ]);
});

it("하트 점수판", () => {
  render(
    <ScoreSheet
      names={["가", "나", "다", "라"]}
      history={[[-10, 5, 8, 13]]}
      scores={[-10, 5, 8, 13]}
      endScore={100}
      mySeat={0}
      onClose={() => {}}
    />,
  );
  expect(cells(screen.getByRole("table"))).toEqual([
    ...["1", "−10", "5", "8", "13"],
    ...["합", "−10", "5", "8", "13"],
  ]);
});

it("하트 다시 보기의 판 머리: 받은 점수는 부호를 붙이고 0에는 붙이지 않는다", () => {
  const { state } = createMatch({ rules: WINDOWS_RULES, seed: 1 });
  const end: MatchState = {
    ...state,
    scores: [-10, 0, 21, 5],
    round: { ...state.round, roundPoints: [-10, 0, 21, 5] },
  };
  render(
    <HeartsRound
      span={{ number: 1, start: 0, end: 1 } as never}
      states={[state, end]}
      seat={0}
      name={name}
      onReplay={() => {}}
    />,
  );
  expect(screen.getAllByText(/\(합/).map((e) => e.textContent)).toEqual([
    "자리0 −10 (합 −10)",
    "자리1 0 (합 0)",
    "자리2 +21 (합 21)",
    "자리3 +5 (합 5)",
  ]);
});

it("마이티 점수판의 돈", () => {
  const { view } = firstRound();
  const money = view.money.map((_, seat) => (seat === 0 ? -5 : 100));
  render(
    <Scoreboard view={{ ...view, money }} seatName={name} onClose={() => {}} />,
  );
  expect(screen.getByText("자리0").nextElementSibling?.textContent).toBe("−50");
});

it("고스톱과 나이롱뽕 다시 보기 상황판의 점수", () => {
  const values = [
    gostopKit.review.situation({ scores: [-7, 7] } as never),
    nyrongppongKit.review.situation({ totals: [-7, 7] } as never),
  ].map(({ tally }) => tally.map((t) => t.value));
  expect(values).toEqual([
    ["−7점", "7점"],
    ["−7점", "7점"],
  ]);
});
