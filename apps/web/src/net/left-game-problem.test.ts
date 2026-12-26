// @vitest-environment node
// 참가자의 기기가 찾은 문제를 어느 게임의 결과로 알리는가
import type { Incident } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { hears } from "./called-back-fixture";
import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dealing, resultOf } from "./fold-start-fixture";
import {
  type FairSaved,
  type GuestRoom,
  START_UNHEARD,
  UNSEEN,
} from "./guest-room";
import type { HostMessage } from "./protocol";
import type { StartFacts } from "./start-facts";
import { inside, openRoom, type StartRoom } from "./start-room-fixture";

const FOUND: Incident = { seat: 0, reason: "섞기 증명이 맞지 않아요." };

/** 첫 판을 나누다 멈춘 방의 첫째 참가자. `toNextGame`은 방장이 접은 다음 게임으로 부른다 */
async function dealingGuest() {
  const [table] = SEEDED_TABLES as [SeededTable];
  const { room } = await dealing(table);
  const guest = room.guests[0] as unknown as GuestRoom;
  const heard = hears(guest);
  const { fair, fairStore } = guest as unknown as {
    fair: { coordinator: { incident(incident: Incident): void } };
    fairStore: { load(): FairSaved | null };
  };
  let moved = false;
  guest.on("rematch", () => {
    moved = true;
  });
  const say = (message: HostMessage) =>
    room.host.transport.send(message, guest.transport.selfId);
  /** 둘째 게임을 하고 있는 방장이 다시 맞이한다 */
  const welcome = (token = guest.token as string) => {
    const seat = guest.seat as number;
    say({ t: "welcome", seat, token, gameNo: 2 } as HostMessage);
  };
  async function toNextGame(token?: string) {
    welcome(token);
    say({ t: "rematch", gameNo: 3, folded: { why: "halted" } } as HostMessage);
    await until(() => moved, "다음 게임");
    return heard.filter((said) => "ok" in (said as object));
  }
  return {
    guest,
    fairStore,
    finds: (incident: Incident) => fair.coordinator.incident(incident),
    welcome,
    toNextGame,
  };
}

describe("다음 게임으로 넘어갈 때", () => {
  it.each<[string, string | undefined, Incident]>([
    ["같은 자리로", undefined, FOUND],
    ["새 자리로", "0123456789abcdef01234567", FOUND],
    [
      "누가 했는지 확인하는 중에",
      undefined,
      { seat: null, reason: "섞은 덱을 확인하고 있어요.", pending: true },
    ],
  ])(
    "%s 넘어가도 떠나는 게임에서 찾은 문제를 그 게임의 결과로 알린다",
    async (_, token, incident) => {
      const { finds, toNextGame } = await dealingGuest();
      finds(incident);
      expect(await toNextGame(token)).toEqual([
        { ok: false, reason: incident.reason },
      ]);
    },
  );

  it("찾은 문제가 없으면 아무것도 알리지 않는다", async () => {
    const { toNextGame } = await dealingGuest();
    expect(await toNextGame()).toEqual([]);
  });

  it.each([
    [
      "떠나는 게임에서 남긴 문제는 알린다",
      1,
      [{ ok: false, reason: FOUND.reason }],
    ],
    ["다른 게임에서 남긴 문제는 알리지 않는다", 7, []],
  ])("탭에 남긴 것만 있을 때: %s", async (_, gameNo, expected) => {
    const { guest, fairStore, toNextGame } = await dealingGuest();
    const load = fairStore.load.bind(fairStore);
    fairStore.load = () => {
      const kept = load();
      // 그 게임을 떠나며 지운 뒤에는(0번) 남긴 문제도 없다
      if (!kept?.gameNo) return kept;
      return { ...kept, gameNo, foundIncident: FOUND };
    };
    (guest as unknown as { startUnheard: boolean }).startUnheard = true;
    expect(await toNextGame()).toEqual(expected);
  });
});

/** 철수의 기기가 문제를 찾은 게임이 끝난 뒤, 새로고침한 철수(`back`)가 새 자리에서 다음 게임을 한다 */
async function foundThenNewSeat() {
  const room = await openRoom({ fair: true });
  const told: unknown[] = [];
  room.host.onIncident(({ seat, reason }) => told.push({ seat, reason }));
  await room.start();
  room.a.fair?.coordinator.incident(FOUND);
  await until(() => told.length > 0, "알림");
  await room.end();
  expect(room.audits).toEqual([{ ok: false, reason: FOUND.reason }]);
  return { room, told, ...(await newSeat(room)) };
}

/** 방장이 철수의 자리를 잊었다. 새로고침한 철수(`back`)는 새 자리에 앉아 다음 게임을 한다 */
async function newSeat(
  room: StartRoom,
  kept: { startFacts?: GuestRoom["startFacts"] } = {},
) {
  const { token, secret } = room.a;
  room.a.transport.leave();
  const [seat] = [...inside(room.host).guests.values()];
  Object.assign(seat as object, { token: "0123456789abcdef01234567" });
  void resultOf(room.host.rematch());
  await until(() => room.host.gameNo === 2, "다음 게임 준비");
  const back = room.sit("back", { token, secret, ...kept });
  const heard = hears(back);
  await started(room, back);
  expect(back.token).not.toBe(token);
  return { back, heard };
}

async function started(room: StartRoom, guest: GuestRoom) {
  await until(() => {
    room.clock.advance(1_000);
    return guest.match !== null;
  }, "다음 게임");
}

const UNSURE = `${START_UNHEARD} 새로고침하기 전에 찾은 문제가 이 게임의 것인지 알 수 없어요.`;

describe("시작할 때 들은 값을 잃은 채 새 자리에 앉으면", () => {
  it("앞서 찾은 문제를 새 게임의 결과로 알리지 않고, 어느 게임의 것인지 모른다고 알린다", async () => {
    const { room, heard, told } = await foundThenNewSeat();
    room.host.abandon();
    await until(() => heard.length > 0, "결과");
    expect(heard).toEqual([{ ok: true, unchecked: UNSURE }]);
    // 그 게임에서 모두에게 알린 것은 그대로다.
    expect(told).toEqual([FOUND]);
  });

  it("다시 새로고침해도 그렇게 알리고, 한 번 알린 뒤 다음 게임에서는 알리지 않는다", async () => {
    const { room, back } = await foundThenNewSeat();
    const reload = async (tab: GuestRoom, id: string, keepStart: boolean) => {
      tab.transport.leave();
      const { token, secret, startFacts } = tab;
      const next = room.sit(id, {
        token,
        secret,
        ...(keepStart ? { startFacts } : {}),
      });
      await until(() => next.match !== null, "다시 이어짐");
      return { next, heard: hears(next) };
    };
    const again = await reload(back, "again", true);
    room.host.abandon();
    await until(() => again.heard.length > 0, "결과");
    expect(again.heard).toEqual([{ ok: true, unchecked: UNSURE }]);

    void resultOf(room.host.rematch());
    await until(() => again.next.gameNo === 3, "한 판 더");
    await started(room, again.next);
    const last = await reload(again.next, "last", false);
    room.host.abandon();
    await until(() => last.heard.length > 0, "다음 게임의 결과");
    expect(last.heard).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  });

  it("결과를 알리기 전에 접은 다음 게임으로 넘어가도 어느 게임의 것인지 모르는 문제가 있었다고 남는다", async () => {
    const { guest, fairStore, toNextGame } = await dealingGuest();
    Object.assign(guest, { startUnheard: true, foundBefore: true });
    expect(await toNextGame()).toEqual([]);
    expect(fairStore.load()?.foundBefore).toBe(true);
  });
});

describe("다 남기지 못했다는 표시는", () => {
  it.each([
    ["찾은 문제가 없으면 넘기지 않는다", false, null],
    [
      "찾은 문제가 있었는지 모르면 넘긴다",
      true,
      expect.objectContaining({ gameNo: 0, unsaved: true, noteLost: true }),
    ],
  ])("접은 게임에서 %s", async (_, noteLost, kept) => {
    const { guest, fairStore, toNextGame } = await dealingGuest();
    Object.assign(guest, { unsaved: true, noteLost });
    expect(await toNextGame()).toEqual([]);
    expect(fairStore.load()).toEqual(kept);
  });

  it.each([
    [
      "결과를 알리지 않았으면 남는다",
      false,
      expect.objectContaining({ gameNo: 0, unsaved: true }),
    ],
    ["결과를 알렸으면 지운다", true, null],
  ])(
    "내가 빠진 사이 다음 게임을 하는 방장이 다시 맞이할 때 %s",
    async (_, audited, kept) => {
      const { guest, fairStore, welcome } = await dealingGuest();
      Object.assign(guest, { unsaved: true, audited });
      welcome();
      await until(() => guest.gameNo === 2, "둘째 게임");
      expect(fairStore.load()).toEqual(kept);
    },
  );

  it("앞 게임의 결과를 들었으면 새 자리로 넘기지 않는다", async () => {
    const room = await openRoom({ fair: true });
    await room.start();
    const { fairStore } = room.a as unknown as {
      fairStore: { load(): FairSaved; save(saved: FairSaved): void };
    };
    fairStore.save({ ...fairStore.load(), unsaved: true, noteLost: true });
    await room.reload("facts");
    await room.end();
    await until(() => room.a.keptStart?.over === true, "끝난 것을 남김");
    const { startFacts } = room.a;
    const { heard } = await newSeat(room, { startFacts });
    room.host.abandon();
    await until(() => heard.length > 0, "결과");
    expect(heard).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  });
});

it("확인하지 못했다고 알린 뒤 그 게임에서 찾은 문제는, 새 자리로 떠나기 전에 그 게임의 결과로 알린다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  room.a.fair?.coordinator.incident(FOUND);
  const startFacts = room.a.startFacts as StartFacts;
  await room.end();
  const { fairStore } = room.a as unknown as {
    fairStore: { load(): FairSaved; save(saved: FairSaved): void };
  };
  fairStore.save({
    ...fairStore.load(),
    lastTold: { gameNo: 1, result: { ok: true, unchecked: UNSEEN } },
  });
  const { heard } = await newSeat(room, { startFacts });
  expect(heard).toEqual([{ ok: false, reason: FOUND.reason }]);
});

it("새 자리를 받아도 하던 게임에서 찾은 문제는 남는다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  // 다시 들은 시작이 탭에 남는다.
  await room.reload("nothing");
  const { token } = room.a;
  room.a.fair?.coordinator.incident(FOUND);
  const host = inside(room.host);
  const welcome = host.welcome.bind(room.host);
  host.welcome = (peerId, seat, _, nonce) =>
    welcome(peerId, seat, "0123456789abcdef01234567", nonce);
  await room.reload("facts");
  expect(room.a.token).not.toBe(token);
  expect(await room.finish()).toEqual([{ ok: false, reason: FOUND.reason }]);
});
