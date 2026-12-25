// @vitest-environment node
// 섞는 일이 끝나지 않아 놓친 것을 다시 청하면, 이미 다 가진 앞 판의 덱과 열쇠는 다시 받지 않는다
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { fairDealOf } from "./host-room";
import {
  auditsOf,
  openLongTrickRoom,
  reloadAndRejoin,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";

const MIGHTY = TRICK_TABLES[0] as TrickTable;

interface Sent {
  t: string;
  k?: string;
  deal?: number;
  items?: { message: never }[];
}
type Transport = { send(message: Sent, to?: string): void };
const transportOf = (room: unknown) =>
  (room as { transport: Transport }).transport;

/** 방장이 모아 다시 보낸 묶음마다, 섞기 번호와 종류(`1:chain`)의 모음 */
function resentBy({ host }: TrickRoom): Set<string>[] {
  const transport = transportOf(host);
  const send = transport.send.bind(transport);
  const resent: Set<string>[] = [];
  transport.send = (message, peer) => {
    if (message.t === "fpRelay")
      resent.push(
        new Set(
          (message.items ?? []).map(
            ({ message: m }) => `${fairDealOf(m)}:${(m as { k: string }).k}`,
          ),
        ),
      );
    send(message, peer);
  };
  return resent;
}

/** 둘째 판에서 방장이 섞은 덱이 참가자에게 닿지 않아, 참가자가 놓친 것을 다시 청해 받은 첫 묶음 */
async function asksInSecondRound(room: TrickRoom): Promise<Set<string>> {
  const transport = transportOf(room.host);
  const send = transport.send.bind(transport);
  let lost = false;
  transport.send = (message, to) => {
    if (lost || message.k !== "chain" || message.deal !== 2)
      return send(message, to);
    lost = true;
  };
  await room.play(() => lost);
  await settleDevices(room.host, room.guests);
  const resent = resentBy(room);
  room.clock.advance(KEY_ASK_MS);
  await until(() => resent.length > 0);
  return resent[0] as Set<string>;
}

it("다 가진 앞 판의 덱·열쇠·증명은 빼고 받아 판을 잇고, 게임 끝 확인도 그대로 된다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  const resent = await asksInSecondRound(room);
  expect([...resent].filter((kind) => kind.startsWith("1:"))).toEqual([
    "1:log",
  ]);
  expect(resent).toContain("2:chain");

  const guest = room.guests[0] as GuestRoom;
  await until(() => guest.match?.current().roundNumber === 2);
  const audits = auditsOf(guest);
  room.host.abandon();
  expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("새로고침한 참가자는 다시 청해도 앞 판의 것까지 모두 받는다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  await reloadAndRejoin(MIGHTY, room);
  const resent = await asksInSecondRound(room);
  expect(resent).toContain("1:chain");
  expect(resent).toContain("1:keys");
});

it("끊겼다 돌아온 사람에게는 가진 것을 알려도 모두 다시 보낸다", async () => {
  const room = await openLongTrickRoom(MIGHTY);
  const { net, host, guests } = room;
  const transport = transportOf(guests[0]);
  const send = transport.send.bind(transport);
  const resent = resentBy(room);
  net.disconnect("g0");
  await until(() => host.lobby().seats.some((seat) => !seat.connected));
  transport.send = (message, to) =>
    send(
      message.t === "join" ? ({ ...message, have: [1] } as Sent) : message,
      to,
    );
  net.reconnect("g0");
  await until(() => resent.length > 0);
  expect(resent[0]).toContain("1:chain");
});
