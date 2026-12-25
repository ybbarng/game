// @vitest-environment node
/** 고스톱 암호화방: 둘째 판 준비를 마친 방장이 새로고침해도 보인 총통은 그대로 받아들인다 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { MATGO_RULES } from "@game/gostop-engine";
import { expect, it } from "vitest";

import {
  type AnyHost,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";

import { gostopRoomKit } from "./fair-table";

const OPTIONS = {
  kit: gostopRoomKit,
  rules: { ...MATGO_RULES, rounds: 2 },
  bot: gostopBeginnerBot,
  botLevel: 0,
};

/** 두 판짜리 맞고에서 이 씨앗이면 둘째 판에 이 자리가 총통을 받는다 */
it.each([
  ["방장이", 0, "second-four-30"],
  ["참가자가", 1, "second-four-128"],
])("%s 둘째 판에 받은 총통", async (_name, winner, seed) => {
  const room = await setupHwatu({
    ...OPTIONS,
    guests: 1,
    hostStore: true,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed,
  });
  const { net, clock, host, incidents, audits, random, store, tab } = room;
  if (!store || !tab) throw new Error("저장소가 없다");
  await host.start();
  const { coordinator } = host.fair as unknown as {
    coordinator: { readyAll(round: number): boolean };
  };
  await playHwatu({
    ...room,
    ...OPTIONS,
    done: () => host.match?.rawState().phase === "roundEnd",
  });
  // 둘째 판은 첫 판이 끝나자마자 섞는다. 「계속」을 누르기 전이다.
  await until(() => coordinator.readyAll(2), "둘째 판 준비");
  expect(host.match?.current()).toMatchObject({ roundNumber: 1 });

  net.disconnect("host");
  tab.reload(host);
  const again: AnyHost = new HostRoom({
    transport: net.join("host-again"),
    ...hwatuHostOptions({
      ...OPTIONS,
      clock,
      store: reloadTab(store).store,
      random: random.child("again"),
    }),
    restore: store.load(),
  } as never);
  again.onIncident((n) => incidents.push(n));
  closeWhenDone(again);
  await until(() => again.match != null, "이어 온 게임");
  await playHwatu({
    ...room,
    ...OPTIONS,
    host: again,
    done: () => audits.length > 0,
  });

  expect(again.match?.current()).toMatchObject({
    roundNumber: 2,
    result: { kind: "chongtong", winner },
  });
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
