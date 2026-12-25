import {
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
import { FairGuestSeat, type ToldQuery } from "./guest-seat";
import type { StepPromise } from "./key-release";
import type { FairQuery } from "./messages";

await prepareGroup("r255");

const rules = presetRules("standard6");

/** 1번 참가자 자리와 그 자리가 받은 화면(공약 중이라 죽이기 물음에는 곧바로 「없다」고 답한다) */
function guestSeat(told: readonly ToldQuery[] = []) {
  const clock = new ManualClock();
  const incidents: Incident[] = [];
  const saved: ToldQuery[][] = [];
  /** 방장에게 열쇠를 다시 청한 때 */
  const asks: number[] = [];
  const seat: FairGuestSeat = new FairGuestSeat({
    told,
    onRelease: () => saved.push([...seat.toldQueries]),
    onKeysMissing: () => asks.push(clock.now()),
    rules,
    seat: 1,
    guestSeats: [1],
    group: "r255",
    broadcast: () => {},
    onIncident: (i) => incidents.push(i),
    onSnapshot: () => {},
    onVerify: () => {},
    clock,
  });
  const view: PlayerView = viewOf(createMatch({ rules, seed: 1 }).state, 1);
  seat.snapshot(view, []);
  const query: FairQuery = { kind: "kill", deal: 0, card: "SA" };
  const ask = () => seat.receive({ t: "fp", k: "query", id: "1", query }, 0);
  return { seat, view, clock, query, ask, incidents, saved, asks };
}

describe("죽이기 물음에 쓰는 행동의 약속(by)", () => {
  /** 0번 주공이 죽일 차례인 화면(기록 하나 뒤) */
  function killTurn() {
    const room = guestSeat();
    const view: PlayerView = {
      ...room.view,
      phase: "kill",
      declarer: 0,
      turn: 0,
    };
    room.seat.snapshot(view, []);
    const askWith = (by: StepPromise) =>
      room.seat.receive(
        { t: "fp", k: "query", id: "at1", query: room.query, by },
        0,
      );
    return { ...room, view, askWith };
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
    expect(saved).toEqual([[{ query, by, host: null }]]);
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

  it("새로고침하기 전에 답한 물음도 게임 끝에 본다", () => {
    const { query } = guestSeat();
    const { seat } = guestSeat([{ query, by, host: null }]);
    expect(seat.ownAnswers.queries).toEqual([
      { query, by, hostReloaded: false },
    ]);
  });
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
      queries: [],
      others: { seats: [], heard: [] },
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
