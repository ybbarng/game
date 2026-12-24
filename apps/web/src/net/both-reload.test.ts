// @vitest-environment node
/**
 * 암호화방: 방장이 새로고침해 되살아난 뒤 참가자도 새로고침하면, 되살아난 방장이 앞 판의 열쇠까지 모두 다시 보내야 참가자가 앞
 * 판을 확인할 수 있다. 정직한 방장이 짚이지 않는다
 */
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";

it("둘째 판에서 방장과 참가자가 차례로 새로고침해도 통과한다", async () => {
  const rules = presetRules("standard3");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(rules, 1, tab.store);
  const { net, guests, clock, random, incidents } = room;
  await room.host.start();
  await until(() => guests[0]?.match != null);
  const play = (host: HostRoom, round: number) =>
    playUntil(
      host,
      guests,
      () => host.match?.current().roundNumber === round || incidents.length > 0,
      true,
    );
  await play(room.host, 2);

  net.disconnect("host");
  tab.reload(room.host);
  const restore = store.load();
  if (!restore) throw new Error("남긴 방이 없다");
  const host = new HostRoom({
    transport: net.join("host-again"),
    ...hostOptions(rules, clock, reloadTab(store).store, random.child("again")),
    restore,
  });
  host.onIncident((n) => incidents.push(n));
  closeWhenDone(host);
  await until(() => host.lobby().seats.every((s) => s.connected));
  const again = { ...room, host, play: async () => {} } as TrickRoom;
  const fresh = reloadTrickGuest(TRICK_TABLES[0] as TrickTable, again);
  await until(() => fresh.match !== null);

  const audits = auditsOf(fresh);
  await play(host, 3);
  host.abandon();
  expect(await verdictIn(again, audits)).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});
