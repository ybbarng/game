import {
  type Card,
  createMatch,
  type GameEvent,
  type PlayerView,
  presetRules,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { askedForNothing } from "./audit";
import { KEY_ASK_MS, ManualClock } from "./clock";
import type { Incident } from "./coordinator";
import { prepareGroup } from "./group";
import {
  FairGuestSeat,
  type GuestSeatOptions,
  type ToldQuery,
} from "./guest-seat";
import { type StepPromise, UNDONE_DIFFERS } from "./key-release";
import type { FairControl, FairQuery } from "./messages";

await prepareGroup("r255");

const rules = presetRules("standard6");

/** 1번 참가자 자리와 그 자리가 받은 화면: 0번 주공이 죽일 차례이고, 불린 카드는 내게 없다 */
function guestSeat(
  told: readonly ToldQuery[] = [],
  guestSeats = [1],
  onAsk = () => {},
  more: Pick<
    GuestSeatOptions,
    "hostLink" | "sealed" | "lostUpTo" | "restore"
  > = {},
) {
  const clock = new ManualClock();
  const incidents: Incident[] = [];
  const saved: ToldQuery[][] = [];
  /** 보낸 답 */
  const sent: FairControl[] = [];
  /** 방장에게 열쇠를 다시 청한 때 */
  const asks: number[] = [];
  const seat: FairGuestSeat = new FairGuestSeat({
    told,
    onRelease: () => saved.push([...seat.toldQueries]),
    onKeysMissing: () => {
      asks.push(clock.now());
      onAsk();
    },
    rules,
    seat: 1,
    guestSeats,
    group: "r255",
    broadcast: (m) => {
      if (m.k === "answer") sent.push(m);
    },
    onIncident: (i) => incidents.push(i),
    onSnapshot: () => {},
    onVerify: () => {},
    clock,
    ...more,
  });
  const view: PlayerView = {
    ...viewOf(createMatch({ rules, seed: 1 }).state, 1),
    phase: "kill",
    declarer: 0,
    turn: 0,
  };
  seat.snapshot(view, []);
  const query: FairQuery = { kind: "kill", deal: 0, card: "SA" };
  const ask = () => seat.receive({ t: "fp", k: "query", id: "1", query }, 0);
  return { seat, view, clock, query, ask, incidents, saved, sent, asks };
}

describe("다시 이어지며 받은 죽이기 물음", () => {
  /** 끊긴 사이의 물음을 방장이 다시 보낸다. 참가자가 마지막으로 본 것은 공약 화면이다 */
  function askedWhileAway() {
    const room = guestSeat();
    const { seat, view, query } = room;
    seat.snapshot({ ...view, phase: "election" }, []);
    seat.receive({ t: "fp", k: "query", id: "at1", query }, 0, true);
    return room;
  }

  it("지금 화면이 온 뒤에 답한다", async () => {
    const { seat, view, query, sent } = askedWhileAway();
    await seat.device.settled();
    expect(sent).toEqual([]);
    seat.snapshot(view, [], true);
    await seat.device.settled();
    expect(sent).toEqual([
      { t: "fp", k: "answer", id: "at1", from: 1, have: false, query },
    ]);
  });

  it.each<[string, Partial<PlayerView>]>([
    ["죽이기 단계가 지났으면", { phase: "friend" }],
    ["그 카드로 한 죽이기가 이미 실패했으면", { killFailed: ["SA"] }],
  ])("%s 답하지 않는다", async (_, now) => {
    const { seat, view, sent } = askedWhileAway();
    seat.snapshot({ ...view, ...now }, [], true);
    await seat.device.settled();
    expect(sent).toEqual([]);
  });
});

it("답한 뒤 끊겨 결과 화면을 놓쳤으면, 그 자리에서 방장을 짚지 않고 게임 끝에 볼 물음으로 남긴다", () => {
  const { seat, view, query, ask, incidents } = guestSeat();
  ask();
  const next: PlayerView = { ...view, phase: "friend" };
  seat.snapshot(next, [], true);
  seat.snapshot(next, []);
  expect(incidents).toEqual([]);
  expect(seat.ownAnswers.queries).toEqual([
    { query, at: 0, by: null, hostReloaded: false },
  ]);
});

it("같은 자리에서 서로 다른 물음은 스무 번까지만 답하고 남긴다", () => {
  const { seat, query, sent } = guestSeat();
  const cards = ["S", "D", "H", "C"].flatMap((suit) =>
    ["A", "K", "Q", "J", "10", "9"].map((rank) => `${suit}${rank}` as Card),
  );
  for (const [n, card] of cards.slice(0, 21).entries())
    seat.receive(
      { t: "fp", k: "query", id: `card${n}`, query: { ...query, card } },
      0,
    );
  expect(sent).toHaveLength(20);
  expect(seat.toldQueries).toHaveLength(20);
});

it("같은 자리에서 같은 물음을 되풀이하면 매번 답하되 한 번만 남긴다", () => {
  const { seat, query, sent } = guestSeat();
  for (let n = 0; n < 21; n++)
    seat.receive({ t: "fp", k: "query", id: `again${n}`, query }, 0);
  expect(sent).toHaveLength(21);
  expect(seat.toldQueries).toHaveLength(1);
});

it("정해 둔 크기를 넘는 물음에는 답하지 않는다", () => {
  const { seat, query, sent } = guestSeat();
  const long = { ...query, card: `SA${"x".repeat(300)}` as Card };
  seat.receive({ t: "fp", k: "query", id: "long", query: long }, 0);
  expect(sent).toEqual([]);
  expect(seat.toldQueries).toEqual([]);
});

it("약속 때문에 정해 둔 크기를 넘으면 약속 없이 물은 것으로 보고 답한다", () => {
  const { seat, query, sent } = guestSeat();
  const action = { type: "kill", card: "SA", note: "x".repeat(300) };
  const by = { at: 0, seat: 0, action };
  seat.receive({ t: "fp", k: "query", id: "long-by", query, by }, 0);
  expect(sent.map((m) => m.k === "answer" && m.have)).toEqual([false]);
  expect(seat.toldQueries.map((t) => ({ query: t.query, by: t.by }))).toEqual([
    { query, by: null },
  ]);
});

it("물음과 약속은 쓰는 칸만 남긴다", () => {
  const { seat, query } = guestSeat();
  const by = { at: 0, seat: 0, action: { type: "kill", card: "SA" }, x: 1 };
  seat.receive(
    {
      t: "fp",
      k: "query",
      id: "extra",
      query: { ...query, y: 2 } as never,
      by,
    },
    0,
  );
  expect(seat.toldQueries.map(({ query, by }) => ({ query, by }))).toEqual([
    { query, by: { at: 0, seat: 0, action: { type: "kill", card: "SA" } } },
  ]);
});

it("앞서 약속 없이 답한 물음에 약속을 실어 다시 물으면 새로 남긴다", () => {
  const { seat, query } = guestSeat();
  seat.receive({ t: "fp", k: "query", id: "plain", query }, 0);
  const by = { at: 0, seat: 0, action: { type: "kill", card: "SA" } };
  seat.receive({ t: "fp", k: "query", id: "with-by", query, by }, 0);
  expect(seat.toldQueries.map((t) => t.by)).toEqual([null, by]);
});

it("죽이기 차례가 아닌데 온 죽이기 물음에는 없다고만 하고, 게임 끝에 견줄 답으로 남기지 않는다", () => {
  const { seat, view, ask, sent } = guestSeat();
  seat.snapshot({ ...view, phase: "play" }, []);
  ask();
  expect(sent).toEqual([
    { t: "fp", k: "answer", id: "1", from: 1, have: false },
  ]);
  expect(seat.ownAnswers.answers).toEqual([]);
});

it("카드를 다시 섞은 뒤에도 방장과 끊긴 적이 없으면, 때늦은 죽이기 물음에 없다고만 하고 멈추지 않는다", () => {
  const { seat, view, ask, sent, incidents } = guestSeat();
  seat.snapshot({ ...view, phase: "friend" }, [
    { type: "redealtForDead" } as GameEvent,
  ]);
  expect(seat.coordinator.reshuffled).toBe(true);
  ask();
  expect(sent).toEqual([
    { t: "fp", k: "answer", id: "1", from: 1, have: false },
  ]);
  expect(incidents).toEqual([]);
});

describe("죽이기 물음에 쓰는 행동의 약속(by)", () => {
  /** 0번 주공이 죽일 차례인 화면(기록 하나 뒤) */
  function killTurn() {
    const room = guestSeat();
    room.seat.snapshot(room.view, []);
    const askWith = (by: StepPromise) =>
      room.seat.receive(
        { t: "fp", k: "query", id: "at1", query: room.query, by },
        0,
      );
    return { ...room, askWith };
  }
  const by: StepPromise = {
    at: 1,
    seat: 0,
    action: { type: "kill", card: "SA" },
  };

  it("지금 할 행동이면 답하고, 새로고침에 대비해 남긴다", () => {
    const { seat, query, askWith, saved } = killTurn();
    askWith(by);
    expect(seat.ownAnswers.answers).toEqual([
      { query, have: false, delivered: false },
    ]);
    expect(saved).toEqual([[{ query, at: 1, by, host: null }]]);
  });

  it.each([
    ["다른 카드의 죽이기면", { ...by, action: { type: "kill", card: "HA" } }],
    ["지금 할 행동이 아니면", { ...by, at: 2 }],
    ["지금 차례가 아닌 사람의 행동이면", { ...by, seat: 3 }],
  ])("%s 답하지 않고 방장을 짚는다", (_, wrong) => {
    const { seat, query, askWith, incidents } = killTurn();
    askWith(wrong);
    expect(seat.ownAnswers.answers).toEqual([]);
    expect(incidents).toEqual([{ seat: 0, reason: askedForNothing(query) }]);
  });

  it("답한 뒤 아직 답을 기다리는 화면을 다시 받아도 다음 화면에 그 죽이기가 없으면 방장을 바로 짚는다", () => {
    const { seat, view, query, askWith, incidents } = killTurn();
    askWith(by);
    seat.snapshot(view, [], true);
    seat.snapshot(view, []);
    expect(incidents).toEqual([{ seat: 0, reason: askedForNothing(query) }]);
  });

  describe("새로고침하기 전에 답했고, 방장이 새 연결로 돌아왔다", () => {
    const query: FairQuery = { kind: "kill", deal: 0, card: "SA" };
    const back = (more = {}) =>
      guestSeat([{ query, at: 1, by, host: "host" }], [1], () => {}, {
        hostLink: () => "host-2",
        ...more,
      });

    it("같은 걸음에 다른 카드를 물으면 이름 없이 멈추고 답하지 않는다", () => {
      const { seat, sent, incidents } = back();
      const other: FairQuery = { ...query, card: "HA" };
      const action = { type: "kill", card: "HA" };
      seat.receive(
        { t: "fp", k: "query", id: "2", query: other, by: { ...by, action } },
        0,
      );
      expect(incidents).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
      expect(sent).toEqual([]);
    });

    it("그 걸음 앞으로 돌아갔으면 되돌려진 물음으로 남긴다", () => {
      const { seat, saved } = back();
      seat.history([{ events: [], pub: {} as never }]);
      expect(saved.at(-1)?.map((told) => told.undone)).toEqual([true]);
    });
  });

  it("이미 멈춘 기기는 답하지 않는다", () => {
    const { ask, sent } = guestSeat([], [1], () => {}, { sealed: true });
    ask();
    expect(sent).toEqual([]);
  });

  it("새로고침하기 전에 답한 것을 다 남기지 못했으면 새 물음에 답하지 않고 이름 없이 멈춘다", async () => {
    const { device } = guestSeat().seat;
    // 먼저 섞는 기기로 두어 제 덱을 낸 판을 남긴다.
    device.start(0, [1, 0], ["SA", "S2"]);
    await device.idle();
    const restore = device.snapshotAll();
    const lost = { restore, lostUpTo: 0 };
    const { ask, sent, incidents } = guestSeat([], [1], () => {}, lost);
    ask();
    expect(sent).toEqual([]);
    expect(incidents).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  });

  it("새로고침하기 전에 답한 물음도 게임 끝에 본다", () => {
    const { query } = guestSeat();
    const { seat } = guestSeat([{ query, at: 1, by, host: null }]);
    expect(seat.ownAnswers.queries).toEqual([
      { query, at: 1, by, hostReloaded: false },
    ]);
  });
});

it("다시 청할 때마다 방장이 같은 화면과 물음을 다시 보내도, 세 번 청한 뒤에는 열쇠를 보내지 않은 사람을 보인다", async () => {
  const query: FairQuery = { kind: "friend", deal: 1, seat: 1, slot: 3 };
  const by: StepPromise = {
    at: 1,
    seat: 0,
    action: { type: "play", card: "H5", deckSlot: 3 },
  };
  const message = { t: "fp", k: "query", id: "at1", query, by } as const;
  let resend = () => {};
  const { seat, view, clock, asks } = guestSeat([], [1], () => resend());
  resend = () => {
    seat.receive(message, 0, true);
    seat.snapshot(view, [], true);
  };
  seat.snapshot(view, [{ type: "roundStarted", roundNumber: 1 } as GameEvent]);
  const shown: number[][] = [];
  seat.coordinator.keyWait?.onChange((devices) => shown.push(devices));
  seat.receive(message, 0);
  for (let i = 0; i < 4; i++) {
    expect(shown).toEqual([]);
    clock.advance(KEY_ASK_MS);
    await seat.device.settled();
  }
  expect(asks).toHaveLength(3);
  expect(shown).toEqual([[0]]);
});

it("물음에 답할 카드를 여는 열쇠가 덜 왔으면 답하지 않고 방장에게 다시 청한다", () => {
  const { seat, view, clock, asks } = guestSeat();
  seat.snapshot(view, [{ type: "roundStarted", roundNumber: 1 } as GameEvent]);
  const query: FairQuery = { kind: "friend", deal: 1, seat: 1, slot: 3 };
  seat.receive({ t: "fp", k: "query", id: "1", query }, 0);
  clock.advance(KEY_ASK_MS);
  expect(asks).toHaveLength(1);
  expect(seat.ownAnswers.answers).toEqual([]);
});

describe("참가자 자리가 방장 물음에 보낸 답(ownAnswers)", () => {
  it("답 뒤 다음 화면이 제때 오면 방장이 받았다고 본다", () => {
    const { seat, view, query, ask } = guestSeat();
    ask();
    seat.snapshot(view, []);
    expect(seat.ownAnswers).toEqual({
      seat: 1,
      answers: [{ query, have: false, delivered: true }],
      queries: [{ query, at: 0, by: null, hostReloaded: false }],
      others: { seats: [], heard: [] },
    });
  });

  it("다른 참가자의 답은 그 사람이 실은 물음과 함께 남긴다", () => {
    const { seat, query, ask } = guestSeat([], [1, 2]);
    ask();
    const answer = { t: "fp", k: "answer", id: "1", have: false } as const;
    const other: FairQuery = { ...query, card: "HA" };
    seat.receive({ ...answer, from: 2, query: other }, 2);
    expect(seat.ownAnswers.others).toEqual({
      seats: [2],
      heard: [{ seat: 2, have: false, query: other }],
    });
  });

  it("다음 화면을 아직 받지 못했으면 닿았는지 모른다", () => {
    const { seat, ask } = guestSeat();
    ask();
    expect(seat.ownAnswers.answers.map((a) => a.delivered)).toEqual([false]);
  });

  it("물음을 받고 5초가 지나서야 다음 화면이 오면 방장이 기다리다 넘어갔을 수 있어 닿았다고 보지 않는다", () => {
    const { seat, view, clock, ask } = guestSeat();
    ask();
    clock.advance(5_000);
    seat.snapshot(view, []);
    expect(seat.ownAnswers.answers.map((a) => a.delivered)).toEqual([false]);
  });

  it("다음 화면이 다시 연결한 화면이면 답이 닿기 전에 끊겼을 수 있어 닿았다고 보지 않는다", () => {
    const { seat, view, ask } = guestSeat();
    ask();
    seat.snapshot(view, [], true);
    seat.snapshot(view, []);
    expect(seat.ownAnswers.answers.map((a) => a.delivered)).toEqual([false]);
  });

  it("방장이 아닌 연결이 보낸 물음에는 답을 남기지 않는다", () => {
    const { seat, query } = guestSeat();
    seat.receive({ t: "fp", k: "query", id: "1", query }, 2);
    expect(seat.ownAnswers.answers).toEqual([]);
  });
});
