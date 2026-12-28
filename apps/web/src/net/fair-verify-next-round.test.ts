import { describe, expect, it } from "vitest";

import {
  type FairReplayGame,
  type FairVerifyInput,
  SCREENS_DIFFER,
  SENT_MISMATCH,
  verifyFairLog,
} from "./fair-verify";

const ME = 1;
const play = { seat: ME, action: { type: "play" } };
const next = (seat: number) => ({ seat, action: { type: "continue" } });
const RETIRE = { seat: 0, action: { type: "retire" } };
type Entry = { seat: number; action: { type: string } };

/** 한 번 내면 판이 끝나고, 두 자리가 모두 「다음 판」을 누르면 다음 판이다 */
interface Round {
  roundNumber: number;
  score: number;
  hand: string[];
  over: boolean;
  continued: boolean[];
  retired?: true;
}
const start = (roundNumber: number, score: number): Round => ({
  roundNumber,
  score,
  hand: ["S1"],
  over: false,
  continued: [false, false],
});
function after(state: Round, { seat, action }: Entry): Round {
  if (action.type === "play")
    return { ...state, hand: [], over: true, score: state.score + 5 };
  if (action.type === "retire") return { ...state, retired: true };
  const continued = state.continued.map((on, s) => on || s === seat);
  return continued.every(Boolean)
    ? start(state.roundNumber + 1, state.score)
    : { ...state, continued };
}
function statesOf(log: readonly Entry[]): Round[] {
  const states = [start(1, 0)];
  for (const entry of log) states.push(after(states.at(-1) as Round, entry));
  return states;
}

/** 누른 자리가 화면에 보이는 게임과, 내가 누를 차례인지만 보이는 게임 */
const VIEWS = {
  "누른 자리가 보이는 게임": (state: Round) => state,
  "내 차례만 보이는 게임": ({ continued, ...state }: Round) => ({
    ...state,
    mayPress: state.over && !continued[ME],
  }),
};

const audit = (
  viewOf: (state: Round) => unknown,
  log: Entry[],
  seen: Round[],
  options: Partial<FairVerifyInput> = {},
) => {
  const game: FairReplayGame = {
    // 카드를 모두 아는 판은 둘째 판까지다
    check: (_rules, _seed, entries) => {
      const states = statesOf(entries as Entry[]);
      const unknown = states.findIndex(({ roundNumber }) => roundNumber > 2);
      const upTo = unknown < 0 ? entries.length : unknown;
      return { ok: true, states: states.slice(0, upTo + 1), upTo };
    },
    viewOf: (state) => viewOf(state as Round),
    realAction: (action) => action,
    accepts: (state) => {
      const { over, continued } = state as Round;
      return over && !continued[ME];
    },
  };
  return verifyFairLog({
    game,
    rules: {},
    seed: 1,
    seat: ME,
    log: log as never,
    deals: new Map([1, 2].map((round) => [round, { cards: new Map() }])),
    botSeats: new Set<number>(),
    bot: null,
    sent: log
      .filter(({ seat }) => seat === ME)
      .map(({ action }) => JSON.stringify(action)),
    seen: seen.map((state) => JSON.stringify(viewOf(state))),
    // 첫 화면과 판이 끝난 화면까지는 방장이 돌아간 뒤에도 그대로다
    kept: { screens: 2, moves: 1 },
    relinked: true,
    ...options,
  });
};

const [FIRST, OVER, MINE_FIRST, SECOND] = statesOf([play, next(ME), next(0)]);
const HOST_FIRST = after(OVER as Round, next(0));
const screens = (...all: (Round | undefined)[]) => all as Round[];

describe.each(Object.entries(VIEWS))("%s", (_name, viewOf) => {
  it.each([
    {
      how: "방장이 먼저 누른 것으로",
      log: [play, next(0), next(ME)],
      seen: screens(FIRST, OVER, MINE_FIRST, SECOND, HOST_FIRST, SECOND),
    },
    {
      how: "내가 먼저 누른 것으로",
      log: [play, next(ME), next(0)],
      seen: screens(FIRST, OVER, HOST_FIRST, SECOND, MINE_FIRST, SECOND),
    },
  ])(
    "다시 이어진 뒤 「다음 판」을 누른 차례가 $how 바뀌면 확인하지 못한 게임이다",
    async ({ log, seen }) => {
      expect(await audit(viewOf, log, seen)).toEqual({
        ok: true,
        unchecked: SCREENS_DIFFER,
      });
    },
  );

  it("다시 누른 「다음 판」이 보낸 목록에 둘 있어도 확인하지 못한 게임이다", async () => {
    const sent = [play, next(ME), next(ME)].map(({ action }) =>
      JSON.stringify(action),
    );
    expect(
      await audit(
        viewOf,
        [play, next(0), next(ME)],
        screens(FIRST, OVER, SECOND),
        { sent },
      ),
    ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
  });

  it("셋째 판을 치는 도중에도 누른 차례만 다른 화면 뒤의 둘째 판 화면을 이어 견준다", async () => {
    const round = [play, next(0), next(ME)];
    const longer = [...round, ...round, play];
    const states = statesOf(longer);
    expect(
      await audit(
        viewOf,
        longer,
        screens(FIRST, OVER, MINE_FIRST, SECOND, ...states.slice(4)),
        { inFlight: true },
      ),
    ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
  });

  it("새 판의 화면이 처음부터 다시 와도 이어 견준다", async () => {
    const longer = [play, next(0), next(ME), { ...play, seat: 0 }];
    const last = statesOf(longer).at(-1);
    expect(
      await audit(
        viewOf,
        longer,
        screens(FIRST, OVER, MINE_FIRST, SECOND, last, MINE_FIRST, SECOND),
      ),
    ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
  });

  it("내가 내지 않고 끝난 판을 지나 잇달아 누른 「다음 판」은 기록에 있는 만큼 남긴다", async () => {
    const round = [{ ...play, seat: 0 }, next(0), next(ME)];
    const longer = [...round, ...round];
    const press = JSON.stringify(next(ME).action);
    expect(
      await audit(viewOf, longer, screens(...statesOf(longer)), {
        sent: [press, press, press],
        kept: { screens: 2, moves: 0 },
      }),
    ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
  });

  const hostOnly = [play, next(0), RETIRE];
  it("다시 이어진 방장이 혼자 「다음 판」을 누르고 그만두면 확인하지 못한 게임이다", async () => {
    const seen = screens(
      FIRST,
      OVER,
      MINE_FIRST,
      ...statesOf(hostOnly).slice(2),
    );
    expect(
      await audit(viewOf, hostOnly, seen, {
        sent: [play, next(ME)].map(({ action }) => JSON.stringify(action)),
      }),
    ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
  });

  it("내가 누르지 않은 「다음 판」을 누른 것으로 보인 화면은 실패다", async () => {
    expect(
      await audit(viewOf, hostOnly, screens(FIRST, OVER, MINE_FIRST)),
    ).toMatchObject({ ok: false, seat: null });
  });

  describe("앞 판에서만 「다음 판」을 눌렀다", () => {
    const later = [play, next(ME), next(0), play, next(0), RETIRE];
    const states = statesOf(later);
    const shown = after(states[4] as Round, next(ME));
    const seen = screens(...states.slice(0, 5), shown);
    const kept = { screens: 5, moves: 3 };

    it("이번 판에서도 누른 것으로 보인 화면은 실패다", async () => {
      expect(await audit(viewOf, later, seen, { kept })).toMatchObject({
        ok: false,
        seat: null,
      });
    });

    it("보낸 것을 다 남기지 못했으면 누르지 않았다고 보지 않는다", async () => {
      expect(
        await audit(viewOf, later, seen, { kept, unsavedAfter: 3 }),
      ).toEqual({ ok: true, unchecked: SCREENS_DIFFER });
    });
  });

  const log = [play, next(0), next(ME)];
  it.each([
    { what: "점수", screen: { ...(MINE_FIRST as Round), score: 9 } },
    { what: "판 번호", screen: { ...(MINE_FIRST as Round), roundNumber: 2 } },
    { what: "판 도중의 화면", screen: FIRST as Round },
  ])(
    "다시 이어진 뒤의 화면이 $what 때문에 다르면 실패다",
    async ({ screen }) => {
      expect(
        await audit(viewOf, log, screens(FIRST, OVER, SECOND, screen)),
      ).toMatchObject({ ok: false, seat: null });
    },
  );

  describe("방장이 돌아간 뒤로 첫 화면까지만 그대로다", () => {
    const kept = { screens: 1, moves: 0 };
    const over = OVER as Round;

    it.each([
      { what: "점수", screen: { ...over, score: 9 } },
      { what: "손패", screen: { ...over, hand: ["S2"] } },
      { what: "판 번호", screen: { ...over, roundNumber: 2 } },
      {
        what: "누른 뒤의 점수",
        screen: { ...(MINE_FIRST as Round), score: 9 },
      },
    ])("그 뒤의 화면은 $what 하나만 달라도 실패다", async ({ screen }) => {
      expect(
        await audit(viewOf, log, screens(FIRST, screen, SECOND), { kept }),
      ).toMatchObject({ ok: false, seat: null });
    });

    it("그 뒤에 낸 내 카드가 기록에서 빠지면 실패다", async () => {
      expect(
        await audit(
          viewOf,
          [{ ...play, seat: 0 }, next(0), next(ME)],
          screens(FIRST, OVER, SECOND),
          {
            sent: [play, next(ME)].map(({ action }) => JSON.stringify(action)),
            kept,
          },
        ),
      ).toEqual({ ok: false, seat: null, reason: SENT_MISMATCH });
    });
  });

  it("방장과 끊긴 적이 없으면 누른 차례만 달라도 실패다", async () => {
    expect(
      await audit(viewOf, log, screens(FIRST, OVER, MINE_FIRST, SECOND), {
        relinked: false,
      }),
    ).toMatchObject({ ok: false });
  });

  it("돌아가기 전에 받은 화면이 다르면 방장을 짚는다", async () => {
    expect(
      await audit(viewOf, log, screens(FIRST, OVER, MINE_FIRST, SECOND), {
        kept: { screens: 3, moves: 1 },
      }),
    ).toMatchObject({ ok: false, seat: 0 });
  });
});

it.each([
  { what: "다른 행동", sent: [play, play, next(ME)], moves: 0 },
  {
    what: "돌아가기 전에 누른 「다음 판」",
    sent: [play, next(ME), next(ME)],
    moves: 2,
  },
])("$what 이 보낸 목록에 둘 있으면 실패다", async ({ sent, moves }) => {
  expect(
    await audit(
      VIEWS["누른 자리가 보이는 게임"],
      [play, next(0), next(ME)],
      screens(FIRST, OVER, HOST_FIRST, SECOND),
      {
        sent: sent.map(({ action }) => JSON.stringify(action)),
        kept: { screens: 2, moves },
      },
    ),
  ).toMatchObject({ ok: false, reason: SENT_MISMATCH });
});
