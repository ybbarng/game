// @vitest-environment node
/** 방장이 새 판을 섞기 전으로 돌아가 다시 섞을 때, 함께 새로고침한 참가자도 이름 없이 멈춘다 */
import { hwatuDealId, UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostStore } from "./host-store";
import { foundBy } from "./kill-again-fixture";
import { reloadTrickGuest, type TrickTable } from "./trick-room-fixture";

const SECOND = hwatuDealId(2, 0);

/** 방장 기기가 둘째 판을 섞기 시작한 것이 저장본에 있다 */
const begunIn = (kept: ReturnType<HostStore["load"]>) => {
  const match = kept?.saved.match as
    | { table?: { device: Record<number, unknown> } }
    | null
    | undefined;
  return match?.table?.device[SECOND] !== undefined;
};

it("셋이 하는 방에서 방장과 한 참가자가 함께 새로고침해도 모두 같은 까닭으로 멈춘다", async () => {
  const [table] = SEEDED_TABLES as [(typeof SEEDED_TABLES)[number]];
  const room = await table.open(2);
  const { guests, store } = room;
  await room.host.start();
  await until(() => guests.every((g) => g.match !== null));
  let kept = store.load();
  await room.play(() => {
    const saved = store.load();
    if (!begunIn(saved)) kept = saved;
    return guests.every((g) => g.fair?.device.myCards(SECOND).size);
  });
  store.load = () => structuredClone(kept);

  room.net.disconnect("g1");
  await room.reloadHost();
  const found = [
    foundBy(guests[0] as GuestRoom),
    foundBy(reloadTrickGuest(table as unknown as TrickTable, room, 1)),
  ];
  await room.play(() => found.every((own) => own.length > 0));
  const stopped = [{ seat: null, reason: UNDONE_DIFFERS }];
  expect(found).toEqual([stopped, stopped]);
});
