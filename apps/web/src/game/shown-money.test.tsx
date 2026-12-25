// @vitest-environment jsdom
// 끝난 판의 돈을 게임 화면과 다시 보기, 내 기록이 같은 수로 말하는지 본다
import { type MatchState, viewOf } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { RoundResultPanel } from "@/components/panels/OtherPanels";
import { Scoreboard } from "@/components/Scoreboard";
import { SeatPlate } from "@/components/SeatPlate";
import { MightyRound } from "@/review/MightyRounds";
import { replayArchive } from "@/review/replay";
import { roundSpans } from "@/review/rounds";
import { ProfilePage } from "@/stats/ProfilePage";
import { addRound } from "@/stats/records";

import { playRounds } from "./bot-rounds-fixture";
import { explainMighty } from "./mighty-commentary";
import { mightyKit } from "./mighty-kit";
import { mightyStats } from "./mighty-stats";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const NAMES = ["나", "민준", "서연", "지호", "하린"];
const name = (seat: number) => NAMES[seat] ?? "";

const { match, rounds } = playRounds(5, 41, (r) => r.length === 3);

/** 저장한 대국을 다시 보기 기록으로 */
const archiveOf = (saved: ReturnType<typeof match.save>) => ({
  id: "solo:41",
  game: "mighty",
  mode: "solo" as const,
  startedAt: 0,
  updatedAt: 0,
  rules: saved.rules,
  seed: saved.seed,
  log: saved.log,
  seat: 0,
  seatNames: null,
  rounds: 0,
  over: false,
});

/** 판마다 게임 화면의 결과 표에 뜬 자리별 돈 변화(「+30」) */
const shownInGame = rounds.map(({ view, start }) => {
  render(
    <RoundResultPanel
      view={view}
      startMoney={start}
      seatName={name}
      onSubmit={() => {}}
      onHome={() => {}}
      onRestart={undefined}
    />,
  );
  const table = screen.getAllByRole("table").at(-1) as HTMLTableElement;
  const cells = [...table.rows].map((r) => r.cells[r.cells.length - 1]);
  const bySeat = view.order.map((seat, i) => [seat, cells[i]?.textContent]);
  cleanup();
  return Object.fromEntries(bySeat) as Record<number, string>;
});

it("남은 돈은 이름표, 점수판, 결과 표가 같은 수로 보인다", () => {
  const { view, start } = rounds[0] as (typeof rounds)[number];
  const seat = view.seat;
  const text = String((view.money[seat] ?? 0) * 10);
  render(
    <SeatPlate
      rect={{ x: 0, y: 0, w: 160, h: 80 }}
      name="나"
      handCount={0}
      active={false}
      money={view.money[seat] ?? 0}
    />,
  );
  expect(screen.getByText(text)).toBeDefined();
  cleanup();
  const row = () =>
    [...(screen.getByText("나").closest("tr")?.cells ?? [])].map(
      (c) => c.textContent,
    );
  render(<Scoreboard view={view} seatName={name} onClose={() => {}} />);
  expect(row()[2]).toBe(text);
  cleanup();
  render(
    <RoundResultPanel
      view={{ ...view, history: null, declarer: null, friend: null }}
      startMoney={start}
      seatName={name}
      onSubmit={() => {}}
      onHome={() => {}}
      onRestart={undefined}
    />,
  );
  expect(row()[2]).toBe(text);
});

it("다시 보기 해설에서 출마와 포기의 차이는 앞에 적은 평균 돈의 차이다", () => {
  const { match: first } = playRounds(5, 41, () => true);
  const state = first.save();
  const [start] = replayArchive(mightyKit, archiveOf(state))
    .states as MatchState[];
  const seat = (start as MatchState).round.turn as number;
  const decision = viewOf(start as MatchState, seat).decision;
  if (decision?.kind !== "election") throw new Error("공약 차례가 아니다");
  // 둘 가운데 나쁜 쪽을 고른 해설만 차이를 말한다
  const lines = [
    { type: "pass" },
    { type: "bid", goal: decision.bids[0] },
  ].flatMap(
    (action) =>
      explainMighty(start as MatchState, { seat, action }, null, 1, name)
        .reasons,
  );
  const text = lines.join("\n").replaceAll("−", "-");
  const [, bid, pass] =
    /평균 돈 ([+-]?\d+), 포기는 평균 돈 ([+-]?\d+)/.exec(text) ?? [];
  const gap = Number(/쪽이 평균 돈 (\d+)만큼/.exec(text)?.[1]);
  // 세 수를 따로 반올림해 1까지 다를 수 있다
  expect(Math.abs(Math.abs(Number(bid) - Number(pass)) - gap)).toBeLessThan(
    1.5,
  );
});

it("다시 보기 판 머리의 돈은 게임 화면의 결과 표와 같다", () => {
  const replayed = replayArchive(mightyKit, archiveOf(match.save()));
  const states = replayed.states as MatchState[];
  const spans = roundSpans(replayed.events, (i) => states[i]?.roundNumber ?? 0);
  rounds.forEach((_, i) => {
    render(
      <MightyRound
        span={spans[i] as (typeof spans)[number]}
        states={states}
        seat={0}
        name={name}
        onReplay={() => {}}
      />,
    );
    const row = screen.getByText("돈").nextElementSibling;
    expect([...(row?.children ?? [])].map((c) => c.textContent)).toEqual(
      (states[0] as MatchState).order.map(
        (s) => `${name(s)} ${shownInGame[i]?.[s]}`,
      ),
    );
    cleanup();
  });
});

it("내 기록의 번 돈·최고·최저·흐름은 게임 화면에서 본 돈을 더한 값이다", async () => {
  rounds.forEach(({ view, start }, i) => {
    const data = mightyStats.round({ ...view, money: start }, view, []);
    addRound({ id: `solo:41:${i}`, game: "mighty", at: 0, mode: "solo", data });
  });
  render(<ProfilePage />);
  const mine = shownInGame.map((r) => Number(r[0]?.replace("−", "-")));
  const sum = mine.reduce((a, b) => a + b, 0);
  const text = (n: number) => n.toLocaleString().replace("-", "−");
  const signed = (n: number) => `${n > 0 ? "+" : ""}${text(n)}`;
  // 이 판들은 번 판과 잃은 판이 모두 있다
  expect(Math.max(...mine)).toBeGreaterThan(0);
  expect(Math.min(...mine)).toBeLessThan(0);
  expect((await screen.findByText("번 돈")).parentElement?.textContent).toBe(
    `번 돈${signed(sum)}한 판 최고 ${signed(Math.max(...mine))}`,
  );
  expect(document.body.textContent).toContain(
    `가장 크게 잃은 판 ${signed(Math.min(...mine))} ·`,
  );
  expect(screen.getByRole("img", { name: /^쌓인 돈/ }).ariaLabel).toBe(
    `쌓인 돈: 처음 ${text(mine[0] as number)}, 지금 ${text(sum)}`,
  );
});
