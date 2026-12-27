// @vitest-environment node
/** 암호화방: 참가자의 연결이 끊기거나 방장이 앞에서 이어 한 뒤, 이 기기가 어디까지를 전과 같은 것으로 세는가 */
import { expect, it } from "vitest";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { playUntil, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { openMighty } from "./host-reload-fixture";
import { keepStore } from "./stale-store-fixture";
import {
  reloadAndRejoin,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
} from "./trick-room-fixture";

/** 주공이 된 방장이 이어서 둘을 고르는 자리까지 둔 마이티. 그동안 참가자는 할 일이 없다 */
async function atHostChoices() {
  const opened = await openMighty();
  const room = opened as typeof opened & TrickRoom;
  await room.host.start();
  await until(() => room.guest.match !== null);
  const play = (done: () => boolean) =>
    playUntil(room.host, room.guests, done, true);
  const moves = () => room.host.match?.actionLog().length ?? 0;
  const connected = () => room.host.lobby().seats[1]?.connected === true;
  await play(() => room.host.match?.current().decision?.kind === "exchange");
  return {
    room,
    connected,
    play,
    /** 방장이 하나를 고른다 */
    hostChooses: async () => {
      const before = moves();
      await play(() => moves() > before);
    },
    /** 참가자가 이 기록 길이의 화면까지 받았다 */
    caughtUp: (guest: GuestRoom) =>
      until(() => guest.fair?.hostSteps.at === moves()),
  };
}

/** 이 참가자 기기가 알기에 방장이 앞으로 돌아갔으면 그 자리까지의 것 */
const keptBy = ({ match, fair }: GuestRoom) =>
  match?.keptUpTo(fair?.hostSteps.kept ?? null);

it("끊긴 사이 놓친 데로 방장이 돌아가면, 다시 온 화면의 차례가 달라도 아무도 짚지 않는다", async () => {
  const { room, connected, play, hostChooses, caughtUp } =
    await atHostChoices();
  const { guest } = room;
  await caughtUp(guest);
  const mine = guest.match?.sent.length;
  room.net.disconnect("g0");
  await until(() => !connected());
  await hostChooses();
  keepStore(room.store);
  await hostChooses();
  room.net.reconnect("g0");
  await until(connected);
  await caughtUp(guest);
  room.host = await room.reloadHost();
  await until(connected);
  await until(() => keptBy(guest) != null);
  expect(keptBy(guest)?.moves).toBe(mine);
  // 지나간 판의 화면은 다음 판이 끝날 때 모두 견준다
  const named: (number | null)[] = [];
  guest.on("incident", ({ seat }) => named.push(seat));
  await play(() => named.length > 0);
  expect(named).toEqual([null]);
});

it("방장이 돌아간 자리는 참가자가 새로고침해도 남는다", async () => {
  const { room, connected, play } = await atHostChoices();
  const sent = () => room.guest.match?.sent.length ?? 0;
  await play(() => sent() >= 2);
  // 기록에 든 행동까지만 센다. 방금 보낸 것은 아직 들지 않았을 수 있다
  await until(() => room.guest.match?.awaiting() === false);
  keepStore(room.store);
  const moves = sent();
  await play(() => sent() >= moves + 2);
  room.host = await room.reloadHost();
  await until(connected);
  await until(() => keptBy(room.guest) != null);
  await play(() => sent() >= moves + 3);
  await until(() => room.guest.match?.awaiting() === false);
  const guest = await reloadAndRejoin(TRICK_TABLES[0] as TrickTable, room);
  expect(keptBy(guest)).toEqual({ screens: 0, moves });
});

it("돌아간 자리까지 받은 화면은 이어서 받은 것도, 다시 이어져 받은 것도 모두 센다", async () => {
  const { room, connected, hostChooses, caughtUp } = await atHostChoices();
  const { guest } = room;
  await caughtUp(guest);
  room.net.disconnect("g0");
  await until(() => !connected());
  await hostChooses();
  room.net.reconnect("g0");
  await until(connected);
  await caughtUp(guest);
  keepStore(room.store);
  const screens = guest.match?.seen.length;
  await hostChooses();
  await caughtUp(guest);
  room.host = await room.reloadHost();
  await until(() => keptBy(guest) != null);
  expect(keptBy(guest)?.screens).toBe(screens);
});

it("새로고침한 참가자의 연결이 잠깐 끊긴 것은 방장이 돌아간 것이 아니다", async () => {
  const { room, connected, hostChooses, caughtUp } = await atHostChoices();
  const guest = await reloadAndRejoin(TRICK_TABLES[0] as TrickTable, room);
  const { selfId } = guest.transport;
  await until(connected);
  room.net.disconnect(selfId);
  await until(() => !connected());
  await hostChooses();
  room.net.reconnect(selfId);
  await until(connected);
  await caughtUp(guest);
  expect(keptBy(guest)).toBeNull();
});

it("참가자 둘이 저마다 다시 보내도 차례가 전과 같아 둘 다 판 확인을 마친다", async () => {
  const room = await (SEEDED_TABLES[0] as SeededTable).open(2);
  const log = () => room.host.match?.actionLog() ?? [];
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  await room.play(() => log().length >= 4);
  const kept = keepStore(room.store);
  await room.play(() => log().length >= kept + 6);
  const before = log().map((e) => JSON.stringify(e));
  const back = await room.reloadHost();
  await until(() => back.lobby().seats.every((s) => s.connected));
  const checked = room.guests.map(() => [] as (number | null)[]);
  for (const [i, guest] of room.guests.entries()) {
    guest.on("incident", ({ seat }) => checked[i]?.push(seat));
    guest.on("roundVerified", () => checked[i]?.push(-1));
  }
  await room.play(() => checked.every((c) => c.length > 0));
  const again = log().map((e) => JSON.stringify(e));
  expect(again.slice(0, before.length)).toEqual(before);
  expect(checked).toEqual([[-1], [-1]]);
});
