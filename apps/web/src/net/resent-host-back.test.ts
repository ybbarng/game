// @vitest-environment node
/** 새로고침한 참가자가 다시 보낸 카드를 기다리는데, 방장이 그 차례보다 앞에서 돌아온다 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect, it } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { keepStore } from "./stale-store-fixture";
import {
  auditsOf,
  reloadAndRejoin,
  reloadTrickGuest,
} from "./trick-room-fixture";
import { losesUntilBack } from "./unopened-round-fixture";

const turnOf = (player: HostRoom | GuestRoom) =>
  player.match?.current().decision != null;

const pick = (player: HostRoom | GuestRoom) =>
  minhwatuBeginnerBot.decide(
    player.match?.current() as never,
    { seed: 1 } as never,
  );

it("돌아온 방장에게 없는 차례의 카드는 보내지 않고, 한 번 더 새로고침해 다시 고르면 게임 끝 확인을 통과한다", async () => {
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

  // 처음 보낸 것도, 새로고침한 뒤 다시 보낸 것도 방장에게 닿지 않는다
  const isAction = ({ t }: Record<string, unknown>) => t === "action";
  losesUntilBack(before as never, isAction);
  const first = pick(before);
  expect(before.match?.submit(first as never)).toEqual({ ok: true });
  const fresh = reloadTrickGuest(ONE_ROUND_MINHWATU as never, room as never);
  const lost = losesUntilBack(fresh as never, isAction);
  await until(() => lost.count() > 0);
  room.net.disconnect(room.host.transport.selfId);
  lost.back();
  room.host = await room.reloadHost();
  await until(() => turnOf(room.host) && fresh.match?.awaiting() === false);
  await settleDevices(room.host, room.guests);
  expect(fresh.match?.rejections).toEqual([]);

  const audits = auditsOf(
    await reloadAndRejoin(ONE_ROUND_MINHWATU as never, room),
  );
  const [guest] = room.guests as [GuestRoom];
  room.host.match?.submit(hosts as never);
  await until(() => turnOf(guest));
  expect(guest.match?.submit(first as never)).toEqual({ ok: true });
  await room.play(() => audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
