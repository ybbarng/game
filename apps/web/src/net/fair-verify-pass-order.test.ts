import { describe, expect, it } from "vitest";

import { kindOf } from "./chosen-together";
import {
  CHOSE_AGAIN,
  type FairReplayGame,
  type FairVerifyInput,
  SCREENS_DIFFER,
  SENT_MISMATCH,
  verifyFairLog,
} from "./fair-verify";

const ME = 1;
const pass = (seat: number, card: string) => ({
  seat,
  action: { type: "pass", cards: [card] },
});
type Entry = ReturnType<typeof pass>;

/** 세 자리가 한 장씩 넘기면 카드를 낸다. 화면에는 누가 골랐는지와 내가 넘긴 카드만 보인다 */
type Round = (string | null)[];
const START: Round = [null, null, null];
const after = (round: Round, { seat, action }: Entry): Round =>
  round.map((card, s) => (s === seat ? (action.cards[0] as string) : card));
const viewOf = (round: Round) => ({
  roundNumber: 1,
  phase: round.includes(null) ? "passing" : "play",
  passReady: round.map((card) => card !== null),
  myPass: round[ME],
});
const statesOf = (log: readonly Entry[]) =>
  [...Array(log.length + 1).keys()].map((n) =>
    log.slice(0, n).reduce(after, START),
  );

const audit = (
  log: Entry[],
  seen: (Round | undefined)[],
  { kept, ...options }: Partial<FairVerifyInput> = {
    // 첫 화면까지는 방장이 돌아간 뒤에도 그대로다
    kept: { screens: 1, moves: 0 },
  },
) => {
  const game: FairReplayGame = {
    check: (_rules, _seed, entries) => ({
      ok: true,
      states: statesOf(entries as Entry[]).map((round) =>
        Object.assign(round, { roundNumber: 1 }),
      ),
      upTo: entries.length,
    }),
    viewOf: (state) => viewOf(state as Round),
    realAction: (action) => action,
    accepts: () => true,
    anyChoice: () => ({ type: "pass", cards: ["아무 카드"] }),
  };
  return verifyFairLog({
    game,
    rules: {},
    seed: 1,
    seat: ME,
    log: log as never,
    deals: new Map([[1, { cards: new Map() }]]),
    botSeats: new Set<number>(),
    bot: null,
    sent: [JSON.stringify(pass(ME, "가").action)],
    seen: seen.map((round) => JSON.stringify(viewOf(round as Round))),
    ...(kept ? { kept, relinked: true } : {}),
    ...options,
  });
};
const sent = (...cards: string[]) =>
  cards.map((card) => JSON.stringify(pass(ME, card).action));
const DIFFERS = { ok: true, unchecked: SCREENS_DIFFER };

const HOST_FIRST = [pass(0, "나"), pass(ME, "가"), pass(2, "다")];
const [, HOST, BOTH, DONE] = statesOf(HOST_FIRST);
const MINE = after(START, pass(ME, "가"));

it("다시 이어진 뒤 카드를 넘긴 차례만 바뀌었으면 확인하지 못한 게임이다", async () => {
  expect(await audit(HOST_FIRST, [START, MINE, HOST, BOTH, DONE])).toEqual(
    DIFFERS,
  );
});

it("이어져 있던 방에서 넘긴 차례가 다른 화면은 방장 탓인 실패다", async () => {
  expect(
    await audit(HOST_FIRST, [START, MINE, HOST, BOTH, DONE], {}),
  ).toMatchObject({ ok: false, seat: 0 });
});

describe("다시 이어져 받은 첫 화면이 마지막에 본 것과 같다", () => {
  // 셋째, 방장 차례로 고른 것을 봤는데 기록에는 방장, 셋째, 나 차례로 있다
  const log = [pass(0, "나"), pass(2, "다"), pass(ME, "가")];
  const THIRD = after(START, pass(2, "다"));
  const [, , OTHERS, ALL] = statesOf(log);
  const linkedAfter = (screens: number) => ({
    relinked: true,
    links: [screens],
  });

  it("이어지기 전에 본 화면에서 넘긴 차례만 다르면 확인하지 못한 게임이다", async () => {
    expect(
      await audit(log, [START, THIRD, OTHERS, ALL], linkedAfter(3)),
    ).toEqual(DIFFERS);
  });

  it("이어진 뒤에 받은 화면이면 넘긴 차례만 달라도 방장 탓인 실패다", async () => {
    expect(
      await audit(log, [START, THIRD, OTHERS, ALL], linkedAfter(1)),
    ).toMatchObject({ ok: false, seat: 0 });
  });

  it("이어지기 전에 본 화면이어도 내가 넘긴 카드가 다르면 방장 탓인 실패다", async () => {
    const wrong = after(THIRD, pass(ME, "라"));
    expect(
      await audit(log, [START, wrong, OTHERS, ALL], linkedAfter(3)),
    ).toMatchObject({ ok: false, seat: 0 });
  });
});

describe("돌아온 방장에게 전과 다르게 골랐다", () => {
  const screens = [START, HOST, BOTH, DONE];
  const chose = { ok: true, unchecked: CHOSE_AGAIN };

  it("그 표시가 있으면 확인하지 못한 게임이다", async () => {
    expect(await audit(HOST_FIRST, screens, { withdrew: true })).toEqual(chose);
  });

  it("마지막 행동의 차례가 다시 왔을 때 고르지 않았고 기록에 없으면 확인하지 못한 게임이다", async () => {
    const skipped = { sent: sent("가", "라"), lastSkipped: true };
    expect(await audit(HOST_FIRST, screens, skipped)).toEqual(chose);
  });

  it("고르지 않은 마지막 행동이 기록에 있으면 빼지 않는다", async () => {
    const recorded = { sent: sent("가"), lastSkipped: true };
    expect(await audit(HOST_FIRST, screens, recorded)).toEqual({ ok: true });
  });

  it("게임이 아직 끝나지 않았으면 그 차례가 지나갔는지 모르니 그대로 둔다", async () => {
    const log = HOST_FIRST.slice(0, 1);
    const during = { sent: sent("가"), lastSkipped: true, inFlight: true };
    expect(await audit(log, [START, HOST], during)).toEqual({ ok: true });
  });

  it.each([
    { name: "그 차례를 다시 보지 못했으면", sent: sent("가", "라") },
    {
      name: "마지막 하나를 빼도 보낸 것과 다르면",
      sent: sent("마", "라"),
      lastSkipped: true,
    },
    {
      name: "고르지 않은 행동보다 앞의 것도 기록에 없으면",
      sent: sent("가", "마", "라"),
      lastSkipped: true,
    },
  ])("$name 실패다", async ({ name: _name, ...input }) => {
    expect(await audit(HOST_FIRST, screens, input)).toMatchObject({
      ok: false,
      reason: SENT_MISMATCH,
    });
  });

  it("화면도 앞서 본 것과 다르면 그 까닭을 먼저 말한다", async () => {
    expect(
      await audit(HOST_FIRST, [START, MINE, HOST, BOTH, DONE], {
        kept: { screens: 1, moves: 0 },
        withdrew: true,
      }),
    ).toEqual({ ok: true, unchecked: `${SCREENS_DIFFER} ${CHOSE_AGAIN}` });
  });
});

it("기록 속 내가 넘긴 카드가 보낸 것과 다르면 실패다", async () => {
  const changed = [pass(0, "나"), pass(ME, "라"), pass(2, "다")];
  expect(
    await audit(changed, [START, MINE, ...statesOf(changed).slice(1)]),
  ).toMatchObject({ ok: false, reason: SENT_MISMATCH });
});

it("내가 보내지 않은 카드를 넘긴 것으로 보인 화면은 실패다", async () => {
  const other = after(START, pass(ME, "라"));
  expect(
    await audit(HOST_FIRST, [START, other, HOST, BOTH, DONE]),
  ).toMatchObject({ ok: false, seat: null });
});

it.each([
  { how: "나중에 고른 것이", cards: ["라", "가"] },
  { how: "먼저 고른 것이", cards: ["가", "라"] },
])(
  "넘길 카드를 다시 골랐으면 $how 기록에 있어도 확인하지 못한 게임이다",
  async ({ cards }) => {
    const first = after(START, pass(ME, cards[0] as string));
    expect(
      await audit(HOST_FIRST, [START, first, HOST, BOTH, DONE], {
        sent: sent(...cards),
        kept: { screens: 1, moves: 0 },
      }),
    ).toEqual(DIFFERS);
  },
);

it("넘길 카드가 없는 패스는 함께 고르는 행동이 아니다", () => {
  expect(kindOf({ type: "pass" })).toBeNull();
});

it("남이 다시 넘기기 전에 게임을 끝내 그 사람의 것이 기록에 없어도 확인하지 못한 게임이다", async () => {
  const third = after(START, pass(2, "다"));
  const log = HOST_FIRST.slice(0, 2);
  expect(await audit(log, [START, third, HOST, BOTH])).toEqual(DIFFERS);
});
