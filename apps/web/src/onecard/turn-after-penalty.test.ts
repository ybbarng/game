// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import {
  type Action,
  createOnecardScenario,
  type OnecardScenarioOptions,
  type OnecardState,
  type OnecardView,
} from "@game/onecard-engine";
import { expect, it } from "vitest";

import type { KitBot } from "@/game/kit";
import { LocalMatch, type ResumeState } from "@/game/local-match";

import { onecardKit } from "./kit";

/** 외침 벌칙으로 더미가 바닥난 바로 뒤의 차례(혼자 하기와 준비 줄을 타는 암호화방) */

const firstPlay = (view: OnecardView): Action =>
  view.moves.find((a) => a.type === "play") ?? { type: "draw" };

/** `caller` 자리가 다른 사람이 한 장이 된 것을 보고 60ms 뒤 누르는 컴퓨터 */
function callerBot(caller: number): KitBot<OnecardView, Action> {
  let done = false;
  return {
    name: "caller",
    decide: firstPlay,
    react: (view) => {
      if (done || view.mySeat !== caller || !view.handCounts.includes(1))
        return null;
      done = true;
      return {
        delayMs: 60,
        action: { type: "shout", seen: view.turnNo, rt: 60 },
      };
    },
  };
}

type Prepare = (
  state: OnecardState,
  seat: number,
  action: Action,
) => Promise<{ ok: true; action: Action } | { ok: false; error: string }>;

const ready: Prepare = async (_state, _seat, action) => ({ ok: true, action });

/** 수를 고를 때마다 그때 0번의 장 수와 난수를 적고, 난수를 하나 쓰는 컴퓨터 */
function countingBot() {
  const seen: { count: number; rng: number }[] = [];
  const bot: KitBot<OnecardView, Action> = {
    name: "counting",
    decide: (view, rng) => {
      seen.push({ count: view.handCounts[0] ?? 0, rng: rng.seed++ });
      return firstPlay(view);
    },
  };
  return { bot, seen };
}

function setup(
  scenario: OnecardScenarioOptions,
  bot: KitBot<OnecardView, Action>,
  prepare?: Prepare,
  resume?: ResumeState<OnecardState, Action>,
) {
  const clock = new ManualClock();
  const initialState = createOnecardScenario({ deck: [], ...scenario });
  const refused: string[] = [];
  const match = new LocalMatch({
    kit: onecardKit,
    rules: initialState.rules,
    seed: 1,
    humanSeat: 0,
    initialState,
    clock,
    pace: (next) => void clock.after(100, next),
    bot,
    ...(prepare ? { prepare } : {}),
    ...(resume ? { resume } : {}),
    onLateError: (_seat, error) => refused.push(error),
  });
  const state = () => JSON.parse(match.serialize()) as OnecardState;
  const moves = () => match.actionLog().map((e) => [e.seat, e.action.type]);
  return { clock, match, state, moves, refused };
}

/** 2번이 한 장이 되고 1번이 잡은 뒤, 내가 바로 낸다 */
const MY_TURN: OnecardScenarioOptions = {
  hands: [
    ["S8", "D9", "D10"],
    ["H2", "H3", "C5"],
    ["S3", "D6"],
  ],
  pile: ["H4", "H5", "S5"],
  turn: 2,
};

it("더미가 바닥나는 벌칙을 모으는 중에 내가 낸 카드는 다시 섞은 뒤 받아들인다", () => {
  const { clock, match, state, moves } = setup(MY_TURN, callerBot(1));
  match.refresh();
  clock.advance(100);
  clock.advance(60);
  expect(state().racePending).toHaveLength(1);
  expect(match.submit({ type: "play", card: "S8" })).toEqual({ ok: true });
  expect(moves()).toEqual([
    [2, "play"],
    [1, "shout"],
    [1, "raceEnd"],
    [0, "reshuffle"],
    [0, "play"],
  ]);
});

/** 내가 한 장이 되고 1번이 잡은 뒤, 1번 차례가 바로 온다 */
const BOT_TURN: OnecardScenarioOptions = {
  hands: [
    ["S3", "D9"],
    ["S8", "S9", "S10", "CJ"],
  ],
  pile: ["H4", "H5", "S5"],
};

it("더미가 바닥나는 벌칙을 모으는 중에 온 컴퓨터 차례는 다시 섞은 뒤에 둔다", () => {
  const { clock, match, moves } = setup(BOT_TURN, callerBot(1));
  match.submit({ type: "play", card: "S3" });
  clock.advance(60);
  clock.advance(40);
  clock.advance(100);
  expect(moves()).toEqual([
    [0, "play"],
    [1, "shout"],
    [1, "raceEnd"],
    [1, "reshuffle"],
    [1, "play"],
  ]);
});

/** 1번이 잡았다고 방장이 발표한 묶음 */
const CAUGHT: Action = {
  type: "claims",
  batch: 0,
  shouts: [{ id: "1-1", seat: 1, seen: 1, rt: 60 }],
};

it("준비 줄에서 벌칙 바로 뒤에 선 차례 행동은 다시 섞기를 먼저 하고 받아들인다", async () => {
  const { clock, match, moves, refused } = setup(
    MY_TURN,
    { name: "still", decide: firstPlay },
    ready,
  );
  match.refresh();
  clock.advance(100);
  await expect.poll(() => moves()).toHaveLength(1);
  match.submitHost(0, CAUGHT);
  match.submit({ type: "play", card: "S8" });
  await expect.poll(() => moves().length + refused.length).toBeGreaterThan(3);
  expect(refused).toEqual([]);
  expect(moves()).toEqual([
    [2, "play"],
    [0, "claims"],
    [0, "reshuffle"],
    [0, "play"],
  ]);
});

it("준비 줄에서 벌칙을 모으는 중에 내가 낸 카드는 모으기를 마치고 다시 섞은 뒤 받아들인다", async () => {
  const { clock, match, state, moves, refused } = setup(
    MY_TURN,
    callerBot(1),
    ready,
  );
  match.refresh();
  clock.advance(100);
  await expect.poll(() => moves()).toHaveLength(1);
  clock.advance(60);
  await expect.poll(() => state().racePending?.length).toBe(1);
  match.submit({ type: "play", card: "S8" });
  await expect.poll(() => moves().length + refused.length).toBeGreaterThan(4);
  expect(refused).toEqual([]);
  expect(moves()).toEqual([
    [2, "play"],
    [1, "shout"],
    [1, "raceEnd"],
    [0, "reshuffle"],
    [0, "play"],
  ]);
});

const noShout = (batch: number): Action => ({
  type: "claims",
  batch,
  shouts: [],
});
/** 벌칙을 먹을 더미가 있는 판 */
const BOT_TURN_WITH_DECK: OnecardScenarioOptions = {
  ...BOT_TURN,
  deck: ["C2", "C3"],
};

/** 컴퓨터가 수를 골라 줄에 섰는데 앞에 선 벌칙이 먼저 들어간다. 벌칙이 들어간 때 방장이 남기는 진행도 돌려준다 */
async function penaltyBeforeBot() {
  const { bot, seen } = countingBot();
  const table = setup(BOT_TURN_WITH_DECK, bot, ready);
  const { clock, match, moves } = table;
  match.submit({ type: "play", card: "S3" });
  await expect.poll(() => moves()).toHaveLength(1);
  const saves: ResumeState<OnecardState, Action>[] = [];
  match.subscribe(() => saves.push(match.resumeState()));
  match.submitHost(0, CAUGHT);
  clock.advance(100);
  // 줄에 선 컴퓨터 수까지 처리됐다.
  await match.submitHost(0, noShout(1));
  return { ...table, seen, saved: saves[0] as (typeof saves)[number] };
}

it("컴퓨터가 고른 수가 줄을 기다리는 사이 판이 바뀌면 바뀐 판을 보고 다시 고른다", async () => {
  const { clock, moves, seen } = await penaltyBeforeBot();
  clock.advance(100);
  await expect.poll(() => moves()).toHaveLength(4);
  expect(seen).toEqual([
    { count: 1, rng: seen[0]?.rng },
    { count: 2, rng: seen[0]?.rng },
  ]);
});

it("컴퓨터가 고른 수가 줄에 선 채 방장이 새로고침해도 같은 난수에서 다시 고른다", async () => {
  const { seen, saved } = await penaltyBeforeBot();
  const again = countingBot();
  const { clock, match } = setup(BOT_TURN_WITH_DECK, again.bot, ready, saved);
  match.refresh();
  clock.advance(100);
  expect(again.seen).toEqual([{ count: 2, rng: seen[0]?.rng }]);
});

/** 1번 컴퓨터가 처음 고른 수를 준비하다 거절된 뒤, 외침 없는 묶음이 들어간다 */
async function refusedBot() {
  const { bot, seen } = countingBot();
  let refuse = true;
  const table = setup(BOT_TURN_WITH_DECK, bot, async (state, seat, action) => {
    if (seat !== 1 || !refuse) return ready(state, seat, action);
    refuse = false;
    return { ok: false, error: "카드가 아직 열리지 않았어요." };
  });
  const { clock, match, moves, refused } = table;
  match.submit({ type: "play", card: "S3" });
  await expect.poll(() => moves()).toHaveLength(1);
  clock.advance(100);
  await expect.poll(() => refused).toHaveLength(1);
  await match.submitHost(0, noShout(0));
  return { ...table, seen };
}

it("준비하다 거절된 컴퓨터 수는 같은 난수에서 다시 고른다", async () => {
  const { clock, seen } = await refusedBot();
  clock.advance(100);
  expect(seen.map((s) => s.rng)).toEqual([seen[0]?.rng, seen[0]?.rng]);
});

it("컴퓨터 수가 거절된 뒤 방장이 새로고침해도 같은 난수에서 다시 고른다", async () => {
  const { match: old, seen } = await refusedBot();
  const again = countingBot();
  const { clock, match } = setup(
    BOT_TURN_WITH_DECK,
    again.bot,
    ready,
    old.resumeState(),
  );
  match.refresh();
  clock.advance(100);
  expect(again.seen.map((s) => s.rng)).toEqual([seen[0]?.rng]);
});
