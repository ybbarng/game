/** 시험용: 마이티 둘째 판의 섞기가 막힌 방과, 참가자가 놓친 것을 다시 청해 받은 것 */
import { KEY_ASK_MS } from "@game/fair-play";

import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { fairDealOf } from "./host-room";
import {
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
} from "./trick-room-fixture";

export const MIGHTY = TRICK_TABLES[0] as TrickTable;

export interface Sent {
  t: string;
  k?: string;
  deal?: number;
  have?: number[];
  items?: { message: never }[];
}
type Transport = { send(message: Sent, to?: string): void };
export const transportOf = (room: unknown) =>
  (room as { transport: Transport }).transport;

/** 이제부터 이 기기가 보내는 것을 보내기 전에 `see`에 보인다 */
export function watchSent(room: unknown, see: (message: Sent) => void): void {
  const transport = transportOf(room);
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    see(message);
    send(message, to);
  };
}

/** 이제부터 방장이 모아 다시 보내는 것 모두의 섞기 번호와 종류(`1:chain`) */
export function resentBy({ host }: TrickRoom): Set<string> {
  const resent = new Set<string>();
  watchSent(host, ({ t, items }) => {
    if (t !== "fpRelay") return;
    for (const { message } of items ?? [])
      resent.add(`${fairDealOf(message)}:${(message as { k: string }).k}`);
  });
  return resent;
}

/** 참가자가 보고 있는 판 */
export const roundOf = (guest: GuestRoom | undefined) =>
  guest?.match?.current().roundNumber;

/** 둘째 판에서 방장이 섞은 덱이 참가자에게 닿지 않아, 참가자가 놓친 것을 다시 청해 받은 것 */
export async function asksInSecondRound(room: TrickRoom): Promise<Set<string>> {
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
  await until(() => room.guests.every((guest) => roundOf(guest) === 2));
  return resent;
}
