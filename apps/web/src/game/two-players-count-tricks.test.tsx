// @vitest-environment jsdom
// 둘이 하는 마이티는 점수 카드가 아니라 이긴 턴을 센다. 컴퓨터끼리 한 판을 끝까지 두고 화면마다 같은 수를 말하는지 본다
import type { MatchState } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { ExchangePanel } from "@/components/panels/ExchangePanel";
import { RoundResultPanel } from "@/components/panels/OtherPanels";
import { MightyRound } from "@/review/MightyRounds";
import { replayArchive } from "@/review/replay";
import { roundSpans } from "@/review/rounds";
import { tallyLine } from "@/review/tally-line";

import { playRounds } from "./bot-rounds-fixture";
import { explainMighty } from "./mighty-commentary";
import { mightyKit } from "./mighty-kit";
import { setSlangTerms } from "./terms";

afterEach(() => {
  cleanup();
  setSlangTerms(false);
});

const name = (seat: number) => ["나", "민준"][seat] ?? "";

const { match, rounds } = playRounds(2, 41, (r) => r.length === 1);
const { view, start } = rounds[0] as (typeof rounds)[number];
const declarer = view.declarer as number;
/** 그 자리가 이긴 턴 수. 끝난 턴에서 직접 센다 */
const wonBy = (tricks: readonly { winner?: number }[], seat: number) =>
  tricks.filter((t) => t.winner === seat).length;

const saved = match.save();
const replayed = replayArchive(mightyKit, {
  id: "solo:41",
  game: "mighty",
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
});
const states = replayed.states as MatchState[];

it("판 결과는 이긴 턴 수로 말하고 분석 표의 점유율을 더하면 100%다", () => {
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
  expect(view.tricks).toHaveLength(13);
  expect(document.body.textContent).toContain(
    `여당 ${wonBy(view.tricks, declarer)}턴`,
  );
  const table = screen.getAllByRole("table", { hidden: true })[0];
  const [head, ...body] = [...(table as HTMLTableElement).rows].map((r) =>
    [...r.cells].map((c) => c.textContent ?? ""),
  );
  expect(head?.slice(-2)).toEqual(["이긴 턴", "점유율"]);
  expect(body.map((r) => r.at(-2))).toEqual(
    view.order.map((s) => String(wonBy(view.tricks, s))),
  );
  const shares = body.map((r) => Number.parseInt(r.at(-1) ?? "", 10));
  expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
});

it("다시 보기 상황판은 걸음마다 끝난 턴을 이긴 쪽에 하나씩 센다", () => {
  const seen = new Set<number>();
  for (const state of states) {
    const { tally } = mightyKit.review.situation(state);
    const seat = state.round.declarer;
    if (seat === null) continue;
    const done = state.round.tricks.filter((t) => "winner" in t) as {
      winner: number;
    }[];
    seen.add(done.length);
    expect(tally.map((t) => `${t.label} ${t.value}`)).toEqual([
      `여당이 이긴 턴 ${wonBy(done, seat)}턴`,
      `야당이 이긴 턴 ${wonBy(done, 1 - seat)}턴`,
      `남은 턴 ${13 - done.length}턴`,
      ...(state.round.goal ? [`공약 ${state.round.goal.score}턴`] : []),
    ]);
  }
  expect(seen.has(13)).toBe(true);
});

it("좁은 화면의 상황판 한 줄은 편과 턴 수만 짧게 말한다", () => {
  const last = states.findLast((s) => s.round.tricks.length === 13);
  const { tally } = mightyKit.review.situation(last as MatchState);
  const won = wonBy(view.tricks, declarer);
  expect(tallyLine(tally, name).replaceAll("\u00a0", " ")).toBe(
    `여당 ${won}턴 · 야당 ${13 - won}턴 · 남은 0턴 · 공약 ${view.goal?.score}턴`,
  );
});

it("다시 보기 판 머리는 여당이 이긴 턴 수를 말한다", () => {
  const [span] = roundSpans(
    replayed.events,
    (i) => states[i]?.roundNumber ?? 0,
  );
  if (!span) throw new Error("끝난 판이 없다");
  render(
    <MightyRound
      span={span}
      states={states}
      seat={0}
      name={name}
      onReplay={() => {}}
    />,
  );
  const text = document.body.textContent;
  expect(text).toContain(`· ${wonBy(view.tricks, declarer)}턴 이김`);
  expect(text).not.toContain("점수 카드");
});

it("은어를 켜면 공약 13을 교환 상자와 다시 보기에서 모두 「풀」로 부른다", () => {
  const goal = { kiruda: "S", score: 13 } as const;
  setSlangTerms(true);
  render(
    <ExchangePanel
      playerCount={2}
      decision={{
        kind: "exchange",
        electedGoal: goal,
        goals: [goal],
        discardCount: 1,
      }}
      discards={[]}
      onSubmit={() => {}}
    />,
  );
  expect(
    screen
      .getAllByRole("button", { name: /공약|확정/ })
      .map((b) => b.textContent),
  ).toEqual(["공약 바꾸기 (지금 ♠13 (풀삽))", "♠13 (풀삽)으로 확정"]);
  expect(mightyKit.review.describe({ type: "bid", goal }, states[0])).toBe(
    "공약 ♠13 (풀삽)",
  );
});

it("다시 보기 해설은 공약과 끝난 턴을 장수로 말하지 않는다", () => {
  const at = (found: (s: MatchState, next?: MatchState) => boolean) => {
    const i = states.findIndex((s, k) => found(s, states[k + 1]));
    const entry = saved.log[i];
    if (!entry) throw new Error("그런 걸음이 없다");
    const c = explainMighty(
      states[i] as MatchState,
      { seat: entry.seat, action: entry.action },
      states[i + 1] ?? null,
      1,
      name,
    );
    return [...c.situation, ...c.reasons].join("\n");
  };
  const election = at((s) => s.round.phase === "election");
  expect(election).toMatch(/패 어림: .+ 약 [\d.]+턴/);
  expect(election).not.toMatch(/\d장/);
  // 점수 카드가 든 턴이 끝나는 걸음
  const trick = at((s, next) => {
    const done = next?.round.tricks[s.round.tricks.length];
    return !!done?.plays.some((p) => /^[SHDC](A|K|Q|J|10)$/.test(p.card));
  });
  expect(trick).toContain("먹었어요.");
  expect(trick).not.toContain("점수 카드");
});
