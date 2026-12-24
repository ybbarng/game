// @vitest-environment node
/** 화투 암호화방의 다시 계산은 방장이 연 더미 카드의 장수와, 열며 약속한 걸음이 기록과 같은지 본다 */
import {
  checkHwatuReplay,
  DECK_STEP_CHANGED,
  DECK_STEP_UNKNOWN,
  type DeckRequest,
  type HwatuLogged,
  hwatuLayout,
  realHwatuAction,
} from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { simulateCardTable } from "./card-table-sim";
import { GAMES, GOSTOP, NYRONGPPONG } from "./hwatu-games-fixture";

type Opened = Map<number, Required<DeckRequest>[]>;

/** 정직한 방장이 둔 게임. `opened`를 바꿔 다시 계산에 넘긴다 */
function play({ kit, spec, rules, bot }: (typeof GAMES)[number], seed = 1) {
  const sim = simulateCardTable({ kit, spec, rules, seed, bot } as never);
  const opened: Opened = new Map();
  for (const { index: at, seat, action, round, opened: cards } of sim.steps)
    for (const { slot, to, why } of cards)
      if (why === "deck")
        opened.set(round, [
          ...(opened.get(round) ?? []),
          { slot, to, by: { at, seat, action } },
        ]);
  const check = (log: readonly HwatuLogged[] = sim.log) =>
    checkHwatuReplay(
      spec as never,
      rules,
      seed,
      log as never,
      sim.deals as never,
      {
        of: (round) => opened.get(round) ?? [],
        self: 0,
        deviceOf: (seat) => seat,
        bare: realHwatuAction,
      },
    );
  /** 그 판에서 아직 열지 않은 더미 카드 한 장을 더 연다 */
  const openExtra = (round: number) => {
    const before = opened.get(round) ?? [];
    const { hands, floor } = spec.layout(rules as never, seed, round);
    const slot = hwatuLayout(hands, floor).deck.find(
      (s) => !before.some((o) => o.slot === s),
    );
    const last = before.at(-1);
    if (slot === undefined || !last)
      throw new Error(`${round}판 더미에 남은 카드가 없다`);
    opened.set(round, [...before, { slot, to: -1, by: last.by }]);
  };
  /** 1판에서 처음 연 더미 카드 */
  const first = opened.get(1)?.[0] as Required<DeckRequest>;
  return { log: sim.log, opened, openExtra, first, check };
}

describe.each(GAMES)("$name", (game) => {
  it("쓴 만큼 열고 약속한 걸음대로 뒀으면 통과한다", () => {
    const { log, check } = play(game);
    const checked = check();
    expect(checked).toMatchObject({ ok: true, upTo: log.length });
    expect(checked).not.toHaveProperty("unchecked");
  });

  it("도중에 그만둔 판은 쓰지 않은 카드가 있어도 통과한다", () => {
    const { log, opened, openExtra, check } = play(game);
    const steps = 2;
    const until = (opened.get(1) ?? []).filter((o) => o.by.at < steps);
    opened.clear();
    opened.set(1, until);
    openExtra(1);
    const quit = [
      ...log.slice(0, steps),
      { seat: 0, action: { type: "retire" } },
    ];
    expect(check(quit)).toMatchObject({ ok: true, upTo: 3 });
  });

  it.each([
    ["기록 번호", (by: Required<DeckRequest>["by"]) => ({ at: by.at + 1 })],
    ["자리", (by: Required<DeckRequest>["by"]) => ({ seat: by.seat + 1 })],
    ["행동", () => ({ action: { type: "retire" } })],
  ])("약속한 걸음과 %s만 달라도 방장을 짚는다", (_name, change) => {
    const { first, check } = play(game);
    const { at } = first.by;
    Object.assign(first.by, change(first.by));
    expect(check()).toEqual({
      ok: false,
      index: at,
      seat: 0,
      reason: DECK_STEP_CHANGED,
    });
  });

  it("약속을 싣지 않은 예전 화면의 방장은 짚지 않고 확인하지 못했다고 한다", () => {
    const { first, check } = play(game);
    delete (first as DeckRequest).by;
    expect(check()).toMatchObject({ ok: true, unchecked: DECK_STEP_UNKNOWN });
  });
});

// 더미가 남는 판에서만 본다. 민화투와 나이롱뽕 1판은 더미를 끝까지 써서 쓰지 않은 카드가 없다.
it.each([
  { game: GOSTOP, round: 1, seed: 3 },
  { game: GOSTOP, round: 2, seed: 3 },
  { game: NYRONGPPONG, round: 2, seed: 1 },
])(
  "$game.name 두 판 가운데 $round 번째 판에서 쓰지 않은 카드를 열었으면 방장을 짚는다",
  ({ game, round, seed }) => {
    const { openExtra, check } = play(game as (typeof GAMES)[number], seed);
    openExtra(round);
    expect(check()).toMatchObject({
      ok: false,
      seat: 0,
      reason: "방장이 엔진이 쓰지 않은 더미 카드를 열었어요.",
    });
  },
);
