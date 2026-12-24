/**
 * 참가자 기기는 방장의 사건을 방장 화면이 보인 데까지만 따른다(`host-screen.ts`). 진행은 진짜 엔진으로 만들고, 기기는
 * 열쇠를 누구에게 냈는지만 적는 흉내를 쓴다
 */
import * as hearts from "@game/hearts-engine";
import {
  type Action,
  type Card,
  createMatch,
  deckFor,
  type GameEvent,
  type PlayerView,
  presetRules,
  step,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { tokenDeal } from "./blind";
import { EVENTS_AHEAD, FairCoordinator, type Incident } from "./coordinator";
import type { FairDevice } from "./device";
import { heartsTokenDeal } from "./hearts";
import { HeartsCoordinator } from "./hearts-table";

const ME = 1;

/** 열쇠를 낸 일만 적는 기기. `open`은 시험이 넣은 카드만 연다 */
function stubDevice(size: number) {
  const gave = new Set<number>();
  const cards = new Map<number, Card>();
  let all = false;
  let handed = 0;
  let reshuffled = false;
  const heard = new Map<string, (() => void)[]>();
  const everyone = { has: () => true };
  const device = {
    id: ME,
    on: (kind: string, fn: () => void) => {
      heard.set(kind, [...(heard.get(kind) ?? []), fn]);
      return () => {};
    },
    start: () => {},
    assign: (_deal: number, owners: Map<number, number>) => {
      for (const [slot, to] of owners) if (to !== ME) gave.add(slot);
    },
    handover: () => {
      handed++;
    },
    reshuffle: () => {
      reshuffled = true;
    },
    revealAll: () => {
      all = true;
    },
    ledger: () => ({
      deck: Array(size).fill(0n),
      keys: { get: () => everyone },
    }),
    devicesOf: () => [0, ME],
    myCards: () => new Map(),
    open: (_deal: number, slot: number) => cards.get(slot) ?? null,
    openAll: () => null,
  };
  return {
    device: device as unknown as FairDevice,
    gave,
    cards,
    gaveAll: () => all,
    handed: () => handed,
    reshuffled: () => reshuffled,
  };
}

interface Shown {
  events: GameEvent[];
  view: PlayerView;
}

/** 엔진으로 둔 진행을 참가자 화면으로 적는다 */
function playedGame(
  players: "standard2" | "standard6",
  choose: (view: PlayerView) => Action,
  done: (view: PlayerView) => boolean,
): Shown[] {
  const rules = presetRules(players);
  const first = createMatch({ rules, seed: 1 });
  let { state } = first;
  const shown = [{ events: first.events, view: viewOf(state, ME) }];
  while (!done(viewOf(state, ME))) {
    const seat = state.round.turn as number;
    const result = step(state, seat, choose(viewOf(state, seat)));
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    shown.push({ events: result.events, view: viewOf(state, ME) });
  }
  return shown;
}

function mightyGuest(rules: PlayerView["rules"]) {
  const incidents: Incident[] = [];
  const stub = stubDevice(deckFor(rules).length);
  const coordinator = new FairCoordinator({
    rules,
    device: stub.device,
    deviceOf: (seat) => (seat === ME ? ME : 0),
    devices: [0, ME],
    onIncident: (i) => incidents.push(i),
  });
  return { ...stub, coordinator, incidents };
}

const last = <T>(list: readonly T[]): T => list.at(-1) as T;

/** 이 자리가 공약을 걸고 다른 자리는 포기한다 */
const elects =
  (declarer: number) =>
  (view: PlayerView): Action => {
    const { decision } = view;
    if (decision?.kind === "pick") return { type: "pick", index: 0 };
    if (decision?.kind !== "election") throw new Error("공약까지만 둔다");
    const goal = last(decision.bids);
    return view.seat === declarer && goal
      ? { type: "bid", goal }
      : { type: "pass" };
  };

describe("2마 고르기", () => {
  it.each([
    ["방장이", 0],
    ["참가자가", 1],
  ])(
    "%s 당선한 판에서 새로고침해도 처음과 같은 자리의 열쇠만 낸다",
    (_who, declarer) => {
      const shown = playedGame(
        "standard2",
        elects(declarer),
        (view) => view.declarer !== null,
      );
      const { rules } = last(shown).view;
      const before = mightyGuest(rules);
      for (const { events, view } of shown)
        before.coordinator.handle(events, view, view);
      const after = mightyGuest(rules);
      for (const { events, view } of shown)
        after.coordinator.handle(events, view, last(shown).view);
      expect(before.incidents).toEqual([]);
      expect(after.incidents).toEqual([]);
      expect(after.gave).toEqual(before.gave);
    },
  );

  it("고르지 않았는데 골랐다는 사건만 오면 다음 카드의 열쇠를 내지 않고 알린다", () => {
    const [start] = playedGame("standard2", elects(0), () => true) as [Shown];
    const guest = mightyGuest(start.view.rules);
    guest.coordinator.handle(start.events, start.view, start.view);
    const gave = new Set(guest.gave);
    guest.coordinator.handle(
      [{ type: "picked", seat: start.view.turn as number, index: 1 }],
      start.view,
      start.view,
    );
    expect(guest.incidents).toEqual([{ seat: 0, reason: EVENTS_AHEAD }]);
    expect(guest.gave).toEqual(gave);
  });
});

describe("6마", () => {
  const electing = () =>
    playedGame("standard6", elects(0), () => true)[0] as Shown;
  const killing = () =>
    playedGame("standard6", elects(0), (v) => v.phase === "kill");

  it("당선하지 않았는데 바닥 카드를 가져갔다는 사건만 오면 그 열쇠를 내지 않고 알린다", () => {
    const start = electing();
    const guest = mightyGuest(start.view.rules);
    guest.coordinator.handle(start.events, start.view, start.view);
    const gave = new Set(guest.gave);
    guest.coordinator.handle(
      [{ type: "kittyTaken", seat: 0, count: 5 }],
      start.view,
      start.view,
    );
    expect(guest.incidents).toEqual([{ seat: 0, reason: EVENTS_AHEAD }]);
    expect(guest.gave).toEqual(gave);
  });

  it("죽은 사람이 없는 화면에 죽었다는 사건만 오면 다시 섞지 않고 알린다", () => {
    const shown = killing();
    const { view } = last(shown);
    const guest = mightyGuest(view.rules);
    for (const s of shown) guest.coordinator.handle(s.events, s.view, s.view);
    guest.coordinator.handle(
      [{ type: "killAttempt", seat: 0, card: "SA", killed: 3 }],
      view,
      view,
    );
    expect(guest.incidents).toEqual([{ seat: 0, reason: EVENTS_AHEAD }]);
    expect(guest.reshuffled()).toBe(false);
  });

  it("아무도 죽지 않은 화면에 다시 섞는다는 사건만 오면 따르지 않고 알린다", () => {
    const shown = killing();
    const { view } = last(shown);
    const guest = mightyGuest(view.rules);
    for (const s of shown) guest.coordinator.handle(s.events, s.view, s.view);
    guest.coordinator.handle([{ type: "redealtForDead" }], view, view);
    expect(guest.incidents).toEqual([{ seat: 0, reason: EVENTS_AHEAD }]);
    expect(guest.reshuffled()).toBe(false);
  });
});

describe("마지막 턴의 열쇠: 화면이 무슨 단계라고 하든 낸 카드를 센다", () => {
  it.each(["play", "roundEnd", "gameOver"] as const)(
    "마이티: 낸 카드를 확인하지 못했으면 화면이 %s여도 내지 않는다",
    (phase) => {
      const rules = presetRules("standard5");
      const { state, events } = createMatch({ rules, seed: 1 });
      const view = viewOf(state, ME);
      const guest = mightyGuest(rules);
      guest.coordinator.handle(events, view, view);
      const forged = { ...view, phase, players: [], trickIndex: 9 };
      guest.coordinator.handle(
        [{ type: "trickWon", seat: 0, trickIndex: 8 } as never],
        forged,
        forged,
      );
      expect(guest.gaveAll()).toBe(false);
    },
  );

  it("마이티: 자리마다 낸 카드가 열쇠로 다 확인되면 낸다", () => {
    const rules = presetRules("standard5");
    const { state, events } = createMatch({ rules, seed: 1 });
    const view = viewOf(state, ME);
    const guest = mightyGuest(rules);
    guest.coordinator.handle(events, view, view);
    const now = { ...view, phase: "play" as const, trickIndex: 9 };
    const deck = deckFor(rules);
    // 기루다 없는 판에서 자리마다 아홉 장을 낸 것으로 친다. 누가 무엇을 냈는지만 보므로 턴 차례는 보지 않는다
    for (const [slot, seat] of tokenDeal(rules).owners.entries())
      if (seat >= 0 && slot % 10 !== 9) {
        guest.cards.set(slot, deck[slot] as Card);
        guest.coordinator.playedSlots.add(slot);
      }
    guest.coordinator.handle(
      [{ type: "trickWon", seat: 0, trickIndex: 8 } as never],
      now,
      now,
    );
    expect(guest.incidents).toEqual([]);
    expect(guest.gaveAll()).toBe(true);
  });

  it.each(["standard6", "standard7"] as const)(
    "마이티 %s: 죽은 사람이 없으면 나를 뺀 모두가 받은 카드를 다 냈어도 내지 않는다",
    (players) => {
      const rules = presetRules(players);
      const { state, events } = createMatch({ rules, seed: 1 });
      const view = viewOf(state, ME);
      const guest = mightyGuest(rules);
      guest.coordinator.handle(events, view, view);
      const now = { ...view, phase: "play" as const, trickIndex: 9 };
      for (const [slot, seat] of tokenDeal(rules).owners.entries())
        if (seat >= 0 && seat !== ME) guest.coordinator.playedSlots.add(slot);
      guest.coordinator.handle(
        [{ type: "trickWon", seat: 0, trickIndex: 8 } as never],
        now,
        now,
      );
      expect(guest.gaveAll()).toBe(false);
    },
  );
});

describe("하트", () => {
  const rules = hearts.WINDOWS_RULES;
  const start = () => {
    const first = hearts.createMatch({ rules, seed: 1 });
    return { ...first, view: hearts.viewOf(first.state, ME) };
  };
  const pubOf = (view: hearts.PlayerView) => ({
    direction: view.direction,
    myPasses: [null, view.myPass, null, null],
  });
  function guestOf() {
    const incidents: Incident[] = [];
    const stub = stubDevice(52);
    const coordinator = new HeartsCoordinator({
      rules,
      device: stub.device,
      deviceOf: (seat) => (seat === ME ? ME : 0),
      devices: [0, ME],
      onIncident: (i) => incidents.push(i),
    });
    return { ...stub, coordinator, incidents };
  }
  /** 내가 석 장을 고른 화면(자리 표) */
  const chosen = (view: hearts.PlayerView) => ({
    ...view,
    myPass: heartsTokenDeal().hands[ME]?.slice(0, 3) as Card[],
  });

  it("넘기는 중인 화면에 넘겼다는 사건만 오면 열쇠를 건네지 않고 알린다", () => {
    const { events, view } = start();
    const guest = guestOf();
    guest.coordinator.handle(events, pubOf(view), view);
    const mine = chosen(view);
    guest.coordinator.handle([{ type: "passed" } as never], pubOf(mine), mine);
    expect(guest.incidents).toEqual([{ seat: 0, reason: EVENTS_AHEAD }]);
    expect(guest.handed()).toBe(0);
  });

  it("넘기는 방향을 판 번호로 정한 것과 다르게 알리면 열쇠를 건네지 않고 알린다", () => {
    const { events, view } = start();
    const guest = guestOf();
    guest.coordinator.handle(events, pubOf(view), view);
    const forged = {
      ...chosen(view),
      phase: "play" as const,
      direction: "across" as const,
    };
    expect(view.direction).toBe("left");
    guest.coordinator.handle(
      [{ type: "passed" } as never],
      pubOf(forged),
      forged,
    );
    expect(guest.incidents).toEqual([
      {
        seat: 0,
        reason: "방장이 카드를 넘기는 방향을 규칙과 다르게 알렸어요.",
      },
    ]);
    expect(guest.handed()).toBe(0);
  });

  it.each(["play", "roundEnd", "gameOver"] as const)(
    "낸 카드를 확인하지 못했으면 화면이 %s여도 마지막 턴 열쇠를 내지 않는다",
    (phase) => {
      const { events, view } = start();
      const guest = guestOf();
      guest.coordinator.handle(events, pubOf(view), view);
      const forged = { ...view, phase, trickIndex: 12 };
      guest.coordinator.handle(
        [{ type: "trickWon", seat: 0, trickIndex: 11 } as never],
        pubOf(forged),
        forged,
      );
      expect(guest.gaveAll()).toBe(false);
    },
  );
});
