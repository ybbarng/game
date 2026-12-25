// @vitest-environment node
// 게임이 끝날 즈음 방장이 새로고침한다. 참가자는 끝 기록을 받아 결과를 한 번 확인한다
import { expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { MORE_SEEDED_TABLES, SEEDED_TABLES } from "./dealing-room-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import { openHearts, openMighty, type ReloadRoom } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";

interface Device {
  device: { busy(): boolean; settled(): Promise<void> };
}

/** 보낸 것이 닿는다 */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const FAIR_ROOMS: [string, () => Promise<ReloadRoom>][] = [
  ...[...SEEDED_TABLES, ...MORE_SEEDED_TABLES].map(
    ({ name, open }): [string, () => Promise<ReloadRoom>] => [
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
async function playing(open: () => Promise<ReloadRoom>) {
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

/** 방장 기기가 바쁘다고 답해 끝 기록을 아직 내지 못한다 */
function busyDevice({ host }: ReloadRoom) {
  const { device } = host.fair as unknown as Device;
  vi.spyOn(device, "busy").mockReturnValue(true);
  vi.spyOn(device, "settled").mockReturnValue(new Promise(() => {}));
}

// 끝까지 둔 게임에서 카드를 여는 값이 실제로 늦는 것은 host-reload-keys.test.ts가 본다
it.each(FAIR_ROOMS)(
  "%s: 그만둔 게임의 끝 기록을 공개하기 전에 새로고침하면 다시 연 방이 한 번 공개한다",
  async (_, open) => {
    const { room, audits, records } = await playing(open);
    busyDevice(room);
    room.host.abandon();
    const back = await room.reloadHost();
    await until(() => audits.length > 0, "검증");
    await sent(back);
    expect(audits).toEqual([{ ok: true }]);
    expect(records()).toBe(1);
    expect(room.incidents).toEqual([]);
  },
);

it("일반방: 새로고침한 방장이 끝 기록을 다시 보내도 결과는 하나다", async () => {
  const { room, audits, records } = await playing(() => openMighty(false));
  room.host.abandon();
  await until(() => audits.length > 0, "검증");
  await room.reloadHost();
  await until(() => records() === 2, "다시 받은 기록");
  await settled();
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

it("방장이 두 번 새로고침해도 다시 이어진다", async () => {
  const { room, audits } = await playing(openHearts);
  await room.reloadHost();
  const back = await room.reloadHost();
  await until(() => back.lobby().seats[1]?.connected === true, "다시 이어짐");
  back.abandon();
  await until(() => audits.length > 0, "검증");
  expect(audits).toEqual([{ ok: true }]);
});
