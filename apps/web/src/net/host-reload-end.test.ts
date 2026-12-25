// @vitest-environment node
// 게임이 끝날 즈음 방장이 새로고침한다. 참가자는 끝 기록을 한 번 받아 결과를 확인한다
import { presetRules } from "@game/mighty-engine";
import { expect, it, vi } from "vitest";

import * as hearts from "@/hearts/fair-room-fixture";
import { until } from "@/hwatu/fair-room-fixture";

import { closeWhenDone } from "./close-when-done";
import { MORE_SEEDED_TABLES, SEEDED_TABLES } from "./dealing-room-fixture";
import * as mighty from "./fair-room-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";

interface Room {
  host: HostRoom;
  guest: GuestRoom;
  incidents: unknown[];
  /** 방장이 탭을 새로고침해 남긴 방으로 다시 연다 */
  reloadHost(): Promise<HostRoom>;
}

interface Device {
  device: { busy(): boolean; settled(): Promise<void> };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

async function openMighty(fair = true): Promise<Room> {
  const rules = presetRules("standard3");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await mighty.setup(rules, 1, tab.store);
  if (!fair) room.host.setFair(null);
  return {
    ...room,
    guest: room.guests[0] as GuestRoom,
    async reloadHost() {
      await settled();
      room.net.disconnect("host");
      tab.reload(room.host);
      const host = new HostRoom({
        transport: room.net.join("host-2"),
        ...mighty.hostOptions(
          rules,
          room.clock,
          store,
          room.random.child("reloaded"),
        ),
        restore: store.load() as never,
      });
      closeWhenDone(host);
      return host;
    },
  };
}

async function openHearts(): Promise<Room> {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await hearts.setup(1, tab.store);
  return {
    ...room,
    host: room.host as never,
    guest: room.guests[0] as never,
    async reloadHost() {
      await settled();
      room.net.disconnect("host");
      tab.reload(room.host);
      const host = new HostRoom({
        transport: room.net.join("host-2"),
        ...hearts.hostOptions(
          room.clock,
          store,
          undefined,
          room.random.child("reloaded"),
        ),
        restore: store.load() as never,
      });
      closeWhenDone(host);
      return host as never;
    },
  };
}

const FAIR_ROOMS: [string, () => Promise<Room>][] = [
  ...[...SEEDED_TABLES, ...MORE_SEEDED_TABLES].map(
    ({ name, open }): [string, () => Promise<Room>] => [
      name,
      async () => {
        const room = await open(1);
        return Object.assign(room, { guest: room.guests[0] as GuestRoom });
      },
    ],
  ),
  ["마이티", openMighty],
  ["하트", openHearts],
];

/** 게임을 시작하고, 참가자가 받은 끝 기록의 수와 검증 결과를 센다 */
async function playing(open: () => Promise<Room>) {
  const room = await open();
  const audits: AuditResult[] = [];
  let records = 0;
  room.guest.on("audit", (result) => audits.push(result));
  (
    room.guest as unknown as {
      transport: { onMessage(handler: (m: unknown) => void): void };
    }
  ).transport.onMessage((m) => {
    if ((m as { t?: unknown }).t === "audit") records++;
  });
  await room.host.start();
  await until(() => room.guest.match !== null, "첫 화면");
  return { room, audits, records: () => records };
}

/** 방장 기기가 맡은 일을 마치고, 그때 보낸 것이 닿는다 */
async function sent(host: HostRoom) {
  await (host.fair as unknown as Device).device.settled();
  await settled();
}

/** 방장 기기가 카드를 여는 값을 다 보내지 못해 끝 기록을 아직 내지 못한다 */
function stillSendingKeys({ host }: Room) {
  const { device } = host.fair as unknown as Device;
  vi.spyOn(device, "busy").mockReturnValue(true);
  vi.spyOn(device, "settled").mockReturnValue(new Promise(() => {}));
}

it.each(FAIR_ROOMS)(
  "%s: 끝 기록을 공개하기 전에 새로고침하면 다시 연 방이 한 번 공개한다",
  async (_, open) => {
    const { room, audits, records } = await playing(open);
    stillSendingKeys(room);
    room.host.abandon();
    const back = await room.reloadHost();
    await until(() => audits.length > 0, "검증");
    await sent(back);
    expect(audits).toEqual([{ ok: true }]);
    expect(records()).toBe(1);
    expect(room.incidents).toEqual([]);
  },
);

it("일반방: 끝난 직후 새로고침해도 결과는 하나다", async () => {
  const { room, audits } = await playing(() => openMighty(false));
  room.host.abandon();
  const back = await room.reloadHost();
  await until(() => back.lobby().seats[1]?.connected === true, "다시 이어짐");
  await until(() => audits.length > 0, "검증");
  expect(audits).toEqual([{ ok: true }]);
});

it("끝나지 않은 게임은 다시 연 방이 기록을 공개하지 않는다", async () => {
  const { room, audits, records } = await playing(openMighty);
  const back = await room.reloadHost();
  await until(() => back.lobby().seats[1]?.connected === true, "다시 이어짐");
  await sent(back);
  expect([records(), audits]).toEqual([0, []]);

  back.abandon();
  await until(() => audits.length > 0, "검증");
  expect(audits).toEqual([{ ok: true }]);
});
