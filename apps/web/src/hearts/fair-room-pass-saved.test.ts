// @vitest-environment node
// 하트 암호화방: 다시 고른 카드를 탭에 남기지 못한 채 새로고침해도 넘기고 이어 간다
import type { MatchState, PlayerView } from "@game/hearts-engine";
import { afterEach, expect, it, vi } from "vitest";

import { memoryStore, settleDevices } from "@/net/fair-room-fixture";
import { realStore } from "@/net/full-tab-fixture";
import type { GuestRoom } from "@/net/guest-room";
import {
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickTable,
} from "@/net/trick-room-fixture";

import { until } from "./fair-room-fixture";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 넘길 카드를 고르는 참가자 */
interface Picker {
  fairStore: unknown;
  fair: { outgoing(action: unknown): unknown };
  match: {
    current(): PlayerView;
    submit(action: unknown): { ok: boolean };
  };
}

/** `full` 뒤로는 남기지 못하고, 남기지 못한 것을 아는 저장소 */
function fillingStore() {
  const kept = memoryStore();
  let full = false;
  return {
    ...kept,
    fill: () => {
      full = true;
    },
    save: (saved: Parameters<typeof kept.save>[0]) => {
      if (!full) kept.save(saved);
    },
    load: () => {
      const saved = kept.load();
      return saved && full ? { ...saved, unsaved: true as const } : saved;
    },
  };
}

/** 첫 참가자가 탭의 저장소가 찬 채 넘길 카드를 고르고 새로고침한다. 카드는 둘째 참가자가 받는다 */
async function reloadWithFullTab(lose?: "note") {
  const table = TRICK_TABLES[1] as TrickTable;
  const room = await table.open(2);
  const { fill, loseNote } = realStore(room.guests[0] as GuestRoom);
  const viewOf = (index: number) =>
    (room.guests[index] as unknown as Partial<Picker>).match?.current();
  await room.host.start();
  await until(() => viewOf(0)?.decision?.kind === "pass");
  await settleDevices(room.host, room.guests);
  fill();
  const cards = viewOf(0)?.hand.slice(0, 3) ?? [];
  const giver = room.guests[0] as unknown as Picker;
  expect(giver.match.submit({ type: "pass", cards }).ok).toBe(true);
  await settleDevices(room.host, room.guests);
  if (lose) loseNote();
  reloadTrickGuest(table, room, 0);
  await until(() => viewOf(0) !== undefined);
  expect(viewOf(0)?.direction).toBe("left");
  return { ...room, cards, viewOf };
}

it("탭의 저장소가 찬 채 새로고침해도 고른 카드를 넘겨 받는 사람이 연다", async () => {
  const { cards, viewOf, play, incidents } = await reloadWithFullTab();
  await play(() => viewOf(1)?.phase === "play");
  expect(viewOf(1)?.hand).toEqual(expect.arrayContaining(cards));
  expect(incidents).toEqual([]);
});

it("고른 카드를 남기지 못한 채 새로고침해 넘기지 못하면 내 화면에만 까닭을 알리고, 게임이 끝나면 지운다", async () => {
  const { host, guests, play, incidents } = await reloadWithFullTab("note");
  const told = guests.map((guest) => {
    const unkept: boolean[] = [];
    guest.fair?.coordinator.keyWait?.onChange((_, _oldHost, passUnkept) =>
      unkept.push(passUnkept),
    );
    return unkept;
  });
  await play(() => told[0]?.length === 1);
  await host.finish();
  await until(() => told[0]?.length === 2);
  expect(told).toEqual([[true, false], []]);
  expect(incidents).toEqual([]);
});

it("이미 건넨 뒤 남긴 것을 잃고 새로고침해도, 카드를 내기 시작하면 넘기지 못했다는 알림을 두지 않는다", async () => {
  const table = TRICK_TABLES[1] as TrickTable;
  const room = await table.open(2);
  const { fill, loseNote } = realStore(room.guests[0] as GuestRoom);
  const picker = (index: number) => room.guests[index] as unknown as Picker;
  const round = () =>
    (
      room.host as unknown as { match: { rawState(): MatchState } }
    ).match.rawState().round;
  await room.host.start();
  await until(() => picker(1).match?.current().decision?.kind === "pass");
  await settleDevices(room.host, room.guests);
  // 첫 참가자만 남기고 모두 넘긴 뒤, 첫 참가자가 저장소가 찬 채 넘겨 건넨다
  const passOf = (index: number) => ({
    type: "pass" as const,
    cards: picker(index).match.current().hand.slice(0, 3),
  });
  expect(picker(1).match.submit(passOf(1)).ok).toBe(true);
  const host = room.host.match as unknown as Picker["match"];
  const hostPass = {
    type: "pass" as const,
    cards: host.current().hand.slice(0, 3),
  };
  expect(host.submit(hostPass).ok).toBe(true);
  await until(() => round().passes.filter((p) => p !== null).length === 3);
  await until(() => picker(0).match?.current().decision?.kind === "pass");
  fill();
  expect(picker(0).match.submit(passOf(0)).ok).toBe(true);
  await until(() => round().phase === "play");
  await settleDevices(room.host, room.guests);
  loseNote();
  const fresh = reloadTrickGuest(table, room, 0);
  const unkept: boolean[] = [];
  await until(() => fresh.fair?.coordinator.keyWait !== undefined);
  fresh.fair?.coordinator.keyWait?.onChange((_, _oldHost, passUnkept) =>
    unkept.push(passUnkept),
  );
  // 새로고침 직후 첫 턴 전에는 넘기지 못했다고 알린다
  await settleDevices(room.host, room.guests);
  expect(unkept).toContain(true);
  await room.play(() => round().trickIndex >= 1);
  await settleDevices(room.host, room.guests);
  expect(unkept.at(-1)).toBe(false);
  expect(room.incidents).toEqual([]);
});

it("다시 고른 카드를 남기지 못한 채 새로고침해도, 방장을 의심하지 않고 다시 고른 카드를 넘겨 판이 이어진다", async () => {
  const table = TRICK_TABLES[1] as TrickTable;
  const room = await table.open(2);
  const picker = room.guests[1] as unknown as Picker;
  const store = fillingStore();
  picker.fairStore = store;
  const round = () =>
    (
      room.host as unknown as { match: { rawState(): MatchState } }
    ).match.rawState().round;
  await room.host.start();
  await until(() => picker.match?.current().decision?.kind === "pass");
  // 섞기 증명까지는 남긴 뒤다
  await settleDevices(room.host, room.guests);
  const { hand } = picker.match.current();
  const pass = (cards: typeof hand) => ({ type: "pass" as const, cards });

  // 처음 고른 것은 남았지만 방장이 받지 않아 다시 골랐다
  picker.fair.outgoing(pass(hand.slice(0, 3)));
  store.fill();
  const again = hand.slice(3, 6);
  expect(picker.match.submit(pass(again)).ok).toBe(true);
  await until(() => round().passes[2] !== null);
  const fresh = reloadTrickGuest(table, room, 1) as unknown as Picker;
  await until(() => fresh.match !== null);

  await room.play(() => round().trickIndex >= 1);
  await settleDevices(room.host, room.guests);
  expect([...(fresh.match.current().myPass ?? [])].sort()).toEqual(
    [...again].sort(),
  );
  expect(room.incidents).toEqual([]);
});
