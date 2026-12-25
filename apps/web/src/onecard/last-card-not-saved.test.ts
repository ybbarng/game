// @vitest-environment node
// 게임을 끝내는 카드를 낸 참가자가 그 카드를 탭에 남기지 못한 채 새로고침해도 방장이 의심받지 않는다
import { expect, it } from "vitest";

import {
  type AnyGuest,
  guestRandom,
  memoryFairStore,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { type FairSaved, GuestRoom, NOT_SAVED } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

it("마지막 카드를 잊은 참가자는 확인하지 못했다고 알리고 방장을 짚지 않는다", async () => {
  const room = await setupHwatu({
    kit: shortKit,
    rules: SHORT_RULES,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, clock, net, incidents } = room;
  const guest = room.guests[0] as AnyGuest;

  // 남긴 것을 행동 수마다 하나씩 들고 있다
  const kept: FairSaved[] = [];
  const { fairStore } = guest as unknown as {
    fairStore: ReturnType<typeof memoryFairStore>;
  };
  const save = fairStore.save;
  fairStore.save = (saved) => {
    save(saved);
    kept[saved.sent.length] = fairStore.load() as FairSaved;
  };
  // 끝 패를 열어 달라는 말이 닿기 전에 새로고침한다
  const { transport } = host as unknown as { transport: Transport };
  const send = transport.send.bind(transport);
  let ending = false;
  transport.send = (message, to, onLost) => {
    if ((message as { k?: unknown }).k === "all") ending = true;
    if (!ending) send(message, to, onLost);
  };

  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  await playToEnd(host, guest, incidents, undefined, () => ending);
  const last = guest.match?.sent.length ?? 0;
  net.disconnect("g0");
  transport.send = send;

  const store = memoryFairStore();
  store.save({ ...(kept[last - 1] as FairSaved), unsaved: true });
  const back = new GuestRoom({
    kit: shortKit,
    transport: net.join("g0-2"),
    name: "손님0",
    token: guest.token,
    secret: guest.secret,
    startFacts: guest.keptStart,
    fairStore: store,
    clock,
    testRandom: guestRandom(room.random, 0).child("reloaded"),
  } as never) as AnyGuest;
  closeWhenDone(host, [back]);
  back.on("incident", (n) => incidents.push(n as never));
  const audits: unknown[] = [];
  back.on("audit", (r) => audits.push(r));
  await until(() => audits.length > 0 || incidents.length > 0, "결과");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true, unchecked: NOT_SAVED }]);
});
