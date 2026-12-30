/** 시험 도우미: 참가자가 카드를 내고 새로고침한 뒤, 방장이 그 차례보다 앞에서 돌아온 민화투 방 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect } from "vitest";

import { ONE_ROUND_MINHWATU, type SeededRoom } from "./dealing-room-fixture";
import { settleDevices, until } from "./fair-room-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { keepStore } from "./stale-store-fixture";
import { reloadTrickGuest } from "./trick-room-fixture";
import { losesUntilBack } from "./unopened-round-fixture";

const turnOf = (player: HostRoom | GuestRoom) =>
  player.match?.current().decision != null;

const pick = (player: HostRoom | GuestRoom) =>
  minhwatuBeginnerBot.decide(
    player.match?.current() as never,
    { seed: 1 } as never,
  );

const isAction = ({ t }: Record<string, unknown>) => t === "action";

export interface ReturnedRoom {
  room: SeededRoom;
  /** 새로고침한 참가자 */
  fresh: GuestRoom;
  /** 방장과 `guest`가 전과 같은 카드를 다시 내고 게임을 끝까지 둔다. `audits`는 그 참가자의 끝 결과 */
  finish(guest: GuestRoom, audits: AuditResult[]): Promise<void>;
}

/** `taken`이면 방장이 카드를 받아들인 뒤에, 아니면 다시 보낸 카드도 방장에게 닿지 않은 채 방장이 돌아온다 */
export async function returnedAfterReload(
  taken: boolean,
): Promise<ReturnedRoom> {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const [before] = room.guests as [GuestRoom];
  const moves = () => room.host.match?.actionLog().length ?? 0;
  await room.host.start();
  await until(() => before.match !== null);
  await room.play(() => moves() >= 4 && turnOf(room.host));
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  keepStore(room.store);
  const hosts = pick(room.host);
  room.host.match?.submit(hosts as never);
  await until(() => turnOf(before));

  const was = moves();
  if (!taken) losesUntilBack(before as never, isAction);
  const first = pick(before);
  expect(before.match?.submit(first as never)).toEqual({ ok: true });
  if (taken) await until(() => moves() > was);
  const fresh = reloadTrickGuest(ONE_ROUND_MINHWATU as never, room as never);
  const lost = taken ? null : losesUntilBack(fresh as never, isAction);
  await until(() => fresh.match !== null && lost?.count() !== 0);
  await settleDevices(room.host, room.guests);
  room.net.disconnect(room.host.transport.selfId);
  lost?.back();
  room.host = await room.reloadHost();
  await until(() => turnOf(room.host) && fresh.match?.awaiting() === false);
  await settleDevices(room.host, room.guests);

  return {
    room,
    fresh,
    async finish(guest, audits) {
      room.host.match?.submit(hosts as never);
      await until(() => turnOf(guest));
      expect(guest.match?.submit(first as never)).toEqual({ ok: true });
      await room.play(() => audits.length > 0);
    },
  };
}
