// @vitest-environment node
/** 참가자가 낸 카드의 결과를 기다리는 동안 방장이 한 걸음 앞에서 돌아온다 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect, it } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { keepStore } from "./stale-store-fixture";

/** 같은 화면이면 늘 같은 카드 */
const pick = (room: HostRoom | GuestRoom) =>
  minhwatuBeginnerBot.decide(
    room.match?.current() as never,
    {
      seed: 1,
    } as never,
  ) as never;

it("그 화면이 다시 오면 기다리던 카드를 이어 내고, 게임 끝 확인까지 문제없이 마친다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const [guest] = room.guests as [GuestRoom];
  const moves = () => room.host.match?.actionLog().length ?? 0;
  const turnOf = (player: HostRoom | GuestRoom) =>
    player.match?.current().decision != null;
  await room.host.start();
  await until(() => guest.match !== null);
  // 방장이 바닥의 두 장 가운데 먹을 것을 고르면 참가자 차례다
  await room.play(() => moves() >= 4 && turnOf(room.host));
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(keepStore(room.store)).toBe(moves());
  const hosts = pick(room.host);
  room.host.match?.submit(hosts);
  await until(() => turnOf(guest));
  room.net.disconnect(room.host.transport.selfId);
  expect(guest.match?.submit(pick(guest)).ok).toBe(true);
  expect(guest.match?.awaiting()).toBe(true);

  room.host = await room.reloadHost();
  await until(() => turnOf(room.host));
  // 참가자가 앞자리 화면을 받아 기다림을 푼 뒤에 방장이 둔다
  await until(() => guest.match?.awaiting() === false);
  room.host.match?.submit(hosts);
  await room.play(() => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true }]);
});
