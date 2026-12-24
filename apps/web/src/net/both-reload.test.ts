// @vitest-environment node
/**
 * 암호화방: 방장과 참가자가 모두 새로고침하면, 되살아난 방장이 앞 판에 오간 것까지 모두 다시 보내야 참가자가 앞 판을 확인할 수
 * 있다. 정직한 방장이 짚이지 않는다
 */
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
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

/** 마이티 3인, 참가자 하나 */
async function openRoom() {
  const rules = presetRules("standard3");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(rules, 1, tab.store);
  const { net, guests, clock, random, incidents } = room;
  await room.host.start();
  await until(() => guests[0]?.match != null);
  let { host } = room;
  const playTo = (done: () => boolean) =>
    playUntil(host, guests, () => done() || incidents.length > 0, true);
  return {
    playTo,
    view: () => host.match?.current(),
    /** 방장이 새로고침한다. 참가자가 이어지는 것은 기다리지 않는다 */
    reloadHost: () => {
      net.disconnect("host");
      tab.reload(host);
      const restore = store.load();
      if (!restore) throw new Error("남긴 방이 없다");
      host = new HostRoom({
        transport: net.join("host-again"),
        ...hostOptions(
          rules,
          clock,
          reloadTab(store).store,
          random.child("again"),
        ),
        restore,
      });
      host.onIncident((n) => incidents.push(n));
      closeWhenDone(host);
    },
    everyoneBack: () =>
      until(() => host.lobby().seats.every((s) => s.connected)),
    /** 참가자 탭이 닫힌다 */
    dropGuest: () => {
      net.disconnect("g0");
      guests[0]?.leave();
    },
    /** 참가자가 같은 자리로 다시 들어온다 */
    reloadGuest: async (): Promise<GuestRoom> => {
      const current = { ...room, host, play: async () => {} } as TrickRoom;
      const fresh = reloadTrickGuest(TRICK_TABLES[0] as TrickTable, current);
      await until(() => fresh.match !== null);
      return fresh;
    },
    /** 방장이 게임을 그만둔 뒤 참가자의 게임 끝 검증 결과 */
    quit: async (guest: GuestRoom) => {
      const audits = auditsOf(guest);
      host.abandon();
      const results = await verdictIn({ ...room } as never, audits);
      expect(incidents).toEqual([]);
      return results;
    },
  };
}

it("둘째 판에서 방장과 참가자가 차례로 새로고침해도 통과한다", async () => {
  const room = await openRoom();
  await room.playTo(() => room.view()?.roundNumber === 2);
  room.reloadHost();
  await room.everyoneBack();
  const guest = await room.reloadGuest();
  await room.playTo(() => room.view()?.roundNumber === 3);
  expect(await room.quit(guest)).toEqual([{ ok: true }]);
});

it.each<[string, (view?: PlayerView) => boolean, number]>([
  ["판과 판 사이에", (view) => view?.phase === "roundEnd", 2],
  ["둘째 판을 하다가", (view) => view?.roundNumber === 2, 3],
])(
  "%s 방장과 참가자가 함께 새로고침해도 통과한다",
  async (_when, reloads, last) => {
    const room = await openRoom();
    await room.playTo(() => reloads(room.view()));
    room.dropGuest();
    room.reloadHost();
    const guest = await room.reloadGuest();
    await room.playTo(() => room.view()?.roundNumber === last);
    expect(await room.quit(guest)).toEqual([{ ok: true }]);
  },
);
