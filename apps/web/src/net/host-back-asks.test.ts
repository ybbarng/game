// @vitest-environment node
/** 암호화방의 참가자 자리: 방장과 다시 이어진 뒤에 받은 요청을 전에 받은 것과 견준다 */
import {
  type FairWire,
  hwatuDealId,
  type KeptHeard,
  type KeyRelease,
  ManualClock,
  onecardDealId,
  onecardReshuffleMessage,
  type PartySnapshot,
  prepareGroup,
  type StepPromise,
  UNDONE_DIFFERS,
} from "@game/fair-play";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { presetRules } from "@game/mighty-engine";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { STANDARD_ONECARD_RULES as ONECARD_RULES } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { mightyFairTable } from "@/game/mighty-fair-table";
import { heartsFairTable } from "@/hearts/fair-table";
import { nyrongppongFairTable } from "@/nyrongppong/fair-table";
import { onecardFairTable } from "@/onecard/fair-table";

await prepareGroup("r255");

const TABLES = {
  마이티: { table: mightyFairTable, rules: presetRules("standard5") },
  하트: { table: heartsFairTable, rules: WINDOWS_RULES },
  나이롱뽕: { table: nyrongppongFairTable, rules: NYRONGPPONG_RULES },
  원카드: { table: onecardFairTable, rules: ONECARD_RULES },
} as const;

/** 1번 자리 참가자. `link`를 바꾸면 방장이 새 연결로 돌아온 것이다 */
function guestSeat(
  game: keyof typeof TABLES,
  released: readonly KeyRelease[] = [],
  more: {
    heard?: KeptHeard;
    lostUpTo?: number;
    restore?: Record<number, PartySnapshot>;
  } = {},
) {
  const { table, rules } = TABLES[game];
  const incidents: unknown[] = [];
  const room = { link: "host", saved: 0 };
  const seat = table.guest({
    rules: rules as never,
    seed: 7,
    seat: 1,
    guestSeats: [1],
    group: "r255",
    clock: new ManualClock(),
    lostUpTo: 0,
    released,
    sealed: false,
    broadcast: () => {},
    sendTo: () => {},
    onIncident: (incident) => incidents.push(incident),
    onSnapshot: () => {},
    onVerify: () => {},
    onRelease: () => room.saved++,
    sentByMe: () => false,
    hostPromises: () => true,
    hostLink: () => room.link,
    onKeysMissing: () => {},
    ...more,
  });
  seat.start?.();
  const hears = (message: object) =>
    seat.receive({ t: "fp", ...message } as FairWire, 0, false, false);
  return { seat, room, incidents, hears };
}

const by = (at: number, seat: number): StepPromise => ({
  at,
  seat,
  action: { type: "draw" },
});
const deck = (deal: number, at: number, to: number) => ({
  k: "deck",
  deal,
  slot: 20,
  to,
  by: by(at, to),
});
const end = (deal: number, at: number) => ({ k: "all", deal, end: by(at, 0) });
const refill = (...cards: string[]) =>
  onecardReshuffleMessage(1, 1, cards as never);
/** 첫 판의 섞기 번호 */
const DEALS = { 나이롱뽕: hwatuDealId(1, 0), 원카드: onecardDealId(1, 0) };

const STOPPED = [{ seat: null, reason: UNDONE_DIFFERS }];

const GAMES = ["나이롱뽕", "원카드"] as const;

describe.each([
  ...GAMES.flatMap((game) => [
    {
      game,
      what: "더미 카드",
      first: deck(DEALS[game], 3, 0),
      other: deck(DEALS[game], 4, 1),
    },
    {
      game,
      what: "판의 끝",
      first: end(DEALS[game], 3),
      other: end(DEALS[game], 4),
    },
  ]),
  {
    game: "원카드",
    what: "다시 섞기",
    first: refill("S2", "S3"),
    other: refill("S2", "S4"),
  },
] as const)("$game $what", ({ game, first, other }) => {
  it("돌아온 방장이 전과 다르게 청하면 이름 없이 멈춘다", () => {
    const { seat, room, incidents, hears } = guestSeat(game);
    hears(first);
    room.link = "host-2";
    hears(other);
    expect(incidents).toEqual(STOPPED);
    expect(seat.device.sealed).toBe(true);
  });

  it("돌아온 방장이 전과 같게 청하면 멈추지 않는다", () => {
    const { seat, room, hears } = guestSeat(game);
    hears(first);
    room.link = "host-2";
    hears(first);
    expect(seat.device.sealed).toBe(false);
  });

  it("같은 연결의 방장이 다르게 청한 것은 멈출 까닭이 아니다", () => {
    const { seat, hears } = guestSeat(game);
    hears(first);
    hears(other);
    expect(seat.device.sealed).toBe(false);
  });
});

it.each(GAMES)(
  "%s: 어느 걸음에 쓸지 말하지 않던 방장이 돌아와 말하는 것은 다른 요청이 아니다",
  (game) => {
    const { seat, room, hears } = guestSeat(game);
    const { by: _, ...bare } = deck(DEALS[game], 3, 0);
    hears(bare);
    room.link = "host-2";
    hears(deck(DEALS[game], 3, 0));
    expect(seat.device.sealed).toBe(false);
  },
);

it.each(GAMES)(
  "%s: 참가자가 새로고침해도 전에 들은 판의 끝과 견준다",
  (game) => {
    const { room, incidents, hears } = guestSeat(game, [
      { round: 1, view: "{}", all: true, end: by(3, 0), host: "host", step: 3 },
    ]);
    room.link = "host-2";
    hears(end(DEALS[game], 4));
    expect(incidents).toEqual(STOPPED);
  },
);

it.each(Object.keys(TABLES) as (keyof typeof TABLES)[])(
  "%s: 방장이 돌아간 자리 뒤에 연 카드는 되돌려진 것으로 남긴다",
  (game) => {
    const given = (step: number) => ({
      round: 1,
      view: "{}",
      all: false,
      step,
    });
    const { seat, room } = guestSeat(game, [given(0), given(3)]);
    room.link = "host-2";
    seat.history([{ events: [], pub: {} }]);
    expect(seat.releases.items.map((r) => r.undone === true)).toEqual([
      false,
      true,
    ]);
    expect(room.saved).toBe(1);
  },
);

describe.each(Object.keys(TABLES) as (keyof typeof TABLES)[])(
  "%s: 새로고침한 참가자",
  (game) => {
    const step = (name: string) => ({ events: [{ type: name }], pub: {} });
    /** 걸음 셋과 (원카드면) 낸 카드 하나를 듣고 남긴 것 */
    const kept = (): KeptHeard => {
      const { seat } = guestSeat(game);
      seat.history([step("first"), step("a"), step("b")]);
      return {
        ...seat.keptHeard,
        ...(game === "원카드" ? { discarded: [3] } : {}),
      };
    };

    it("전에 들은 것과 낸 카드를 안다", () => {
      const heard = kept();
      expect(guestSeat(game, [], { heard }).seat.keptHeard).toEqual(heard);
    });

    it("돌아온 방장이 전과 다른 걸음을 알리면 이름 없이 멈춘다", () => {
      const heard = { ...kept(), host: "host-0" };
      const { seat, incidents } = guestSeat(game, [], { heard });
      seat.history([step("first"), step("a"), step("other")]);
      expect(incidents).toEqual(STOPPED);
      expect(seat.device.sealed).toBe(true);
    });

    it("다 남기지 못한 판까지만 들은 것을 잊었을 수 있다고 본다", async () => {
      const { device } = guestSeat(game).seat;
      // 먼저 섞는 기기로 두어 제 덱을 낸 판을 남긴다.
      for (const deal of [1, 2]) device.start(deal, [1, 0], ["SA", "S2"]);
      await device.idle();
      const restore = device.snapshotAll();
      const back = guestSeat(game, [], { restore, lostUpTo: 1 }).seat.device;
      expect([1, 2].map((deal) => back.mayHaveForgotten(deal))).toEqual([
        true,
        false,
      ]);
    });
  },
);

it("하트: 넘길 카드를 고른 사람의 차례만 달라진 것은 같은 진행이다", () => {
  const { seat, room } = guestSeat("하트");
  const chosen = (seatNo: number) => ({
    events: [{ type: "passChosen", seat: seatNo }],
    pub: {},
  });
  const start = { events: [], pub: {} };
  seat.history([start, chosen(0), chosen(2)]);
  room.link = "host-2";
  seat.history([start, chosen(2), chosen(0)]);
  expect(seat.device.sealed).toBe(false);
});
