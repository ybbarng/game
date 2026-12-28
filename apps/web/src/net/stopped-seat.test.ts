// @vitest-environment node
/** 마이티 암호화방: 방장의 진행이 전과 달라 멈춘 참가자를, 다른 참가자가 카드를 열어 주지 않은 사람으로 여기지 않는다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { countsOpenedKeys, delaysOpeningKeys } from "./unopened-round-fixture";

const STOPPED = { reporter: 1, seat: null, reason: UNDONE_DIFFERS };

function heardBy(guest: GuestRoom) {
  const heard: { reporter: number; seat: number | null; reason: string }[] = [];
  guest.on("incident", ({ reporter, seat, reason }) =>
    heard.push({ reporter, seat, reason }),
  );
  return heard;
}

/** 이 참가자가 한 사람에게 따로 보낸 부정 알림 수 */
function tellsAgain(guest: GuestRoom): () => number {
  const { transport } = guest as unknown as {
    transport: { send(message: { t?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let count = 0;
  transport.send = (message, to) => {
    if (message.t === "incident" && to !== undefined) count++;
    send(message, to);
  };
  return () => count;
}

it("마지막 턴에 멈춘 참가자의 까닭을 새로고침한 참가자도 한 번 듣고, 게임 끝 결과에 멈춘 사람의 이름이 없다", async () => {
  const table = TRICK_TABLES[0] as TrickTable;
  const room = await table.open(2);
  const { host, guests } = room;
  const [first, second] = guests as [GuestRoom, GuestRoom];
  const late = delaysOpeningKeys(first as never);
  const opened = countsOpenedKeys(second as never);
  const before = heardBy(second);
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  await room.play(() => late.count() > 0 && opened() > 0);
  await settleDevices(host, guests);
  first.fair?.device.seal();
  first.fair?.coordinator.incident({ seat: null, reason: UNDONE_DIFFERS });
  await until(() => before.length > 0);
  // 대기실 정보는 사람이 드나들 때마다 다시 온다.
  const again = tellsAgain(first);
  const lobby = host as unknown as { broadcastLobby(): void };
  for (let i = 0; i < 2; i++) {
    lobby.broadcastLobby();
    await settleDevices(host, guests);
  }
  expect(again()).toBe(1);

  const fresh = reloadTrickGuest(table, room, 1);
  const after = heardBy(fresh);
  await until(() => after.length > 0);
  await settleDevices(host, guests);
  expect([before, after]).toEqual([[STOPPED], [STOPPED]]);

  const audits = auditsOf(fresh);
  host.abandon();
  expect(await verdictIn(room, audits)).toEqual([
    { ok: true, unchecked: "카드가 다 열리지 않아 1판을 확인하지 못했어요." },
  ]);
});
