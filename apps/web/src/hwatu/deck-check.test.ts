// @vitest-environment node
/** 화투 암호화방의 다시 계산은 방장이 연 더미 카드의 장수와, 열며 약속한 걸음이 기록과 같은지 본다 */
import {
  checkHwatuReplay,
  DECK_STEP_CHANGED,
  DECK_STEP_UNKNOWN,
  type DeckRequest,
  type HwatuLogged,
  realHwatuAction,
} from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { gostopFair } from "@/gostop/fair";
import { gostopKit } from "@/gostop/kit";
import { minhwatuFair } from "@/minhwatu/fair";
import { minhwatuKit } from "@/minhwatu/kit";
import { nyrongppongFair } from "@/nyrongppong/fair";
import { nyrongppongKit } from "@/nyrongppong/kit";

import { simulateCardTable } from "./card-table-sim";

const GAMES = [
  {
    name: "고스톱",
    kit: gostopKit,
    spec: gostopFair,
    rules: { ...GOSTOP3_RULES, rounds: 2 },
    bot: gostopBeginnerBot,
  },
  {
    name: "민화투",
    kit: minhwatuKit,
    spec: minhwatuFair,
    rules: { ...MINHWATU_RULES, rounds: 2 },
    bot: minhwatuBeginnerBot,
  },
  {
    name: "나이롱뽕",
    kit: nyrongppongKit,
    spec: nyrongppongFair,
    rules: { ...NYRONGPPONG_RULES, rounds: 2 },
    bot: nyrongppongBeginnerBot,
  },
];

type Opened = Map<number, DeckRequest[]>;

describe.each(GAMES)("$name", ({ kit, spec, rules, bot }) => {
  const seed = 1;
  /** 정직한 방장이 둔 게임. `opened`를 바꿔 다시 계산에 넘긴다 */
  const played = () => {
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
          deviceOf: (seat) => seat,
          bare: realHwatuAction,
        },
      );
    /** 1판에서 처음 연 더미 카드 */
    const first = opened.get(1)?.[0] as Required<DeckRequest>;
    return { log: sim.log, opened, first, check };
  };
  const openExtra = (opened: Opened, round: number) =>
    opened.set(round, [...(opened.get(round) ?? []), { slot: 47, to: -1 }]);

  it("쓴 만큼 열고 약속한 걸음대로 뒀으면 통과한다", () => {
    const { log, check } = played();
    const checked = check();
    expect(checked).toMatchObject({ ok: true, upTo: log.length });
    expect(checked).not.toHaveProperty("unchecked");
  });

  it.each([1, 2])("%i판에서 쓰지 않은 카드를 열었으면 방장을 짚는다", (n) => {
    const { opened, check } = played();
    openExtra(opened, n);
    expect(check()).toMatchObject({
      ok: false,
      seat: 0,
      reason: "방장이 엔진이 쓰지 않은 더미 카드를 열었어요.",
    });
  });

  it("도중에 그만둔 판은 쓰지 않은 카드가 있어도 통과한다", () => {
    const { log, opened, check } = played();
    openExtra(opened, 1);
    const quit = [...log.slice(0, 2), { seat: 0, action: { type: "retire" } }];
    expect(check(quit)).toMatchObject({ ok: true, upTo: 3 });
  });

  it.each([
    ["기록 번호", (by: Required<DeckRequest>["by"]) => ({ at: by.at + 1 })],
    ["자리", (by: Required<DeckRequest>["by"]) => ({ seat: by.seat + 1 })],
    ["행동", () => ({ action: { type: "retire" } })],
  ])("약속한 걸음과 %s만 달라도 방장을 짚는다", (_name, change) => {
    const { first, check } = played();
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
    const { first, check } = played();
    delete (first as DeckRequest).by;
    expect(check()).toMatchObject({ ok: true, unchecked: DECK_STEP_UNKNOWN });
  });
});
