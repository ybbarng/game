// 하트 암호화방: 넘긴 카드는 받는 사람에게 이미 건네졌다. 방장이 돌아와 다시 고르게 되어도 처음 건넨 석 장을 넘긴다
import { expect } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { settleDevices } from "@/net/fair-room-fixture";
import { hostReloader } from "@/net/host-reloader-fixture";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { auditsOf, verdictIn } from "@/net/trick-room-fixture";

import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";
import { cards, matchOf, pass, viewOf } from "./last-pass-fixture";

const DIFFERS =
  "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.";

/** `seats` 자리의 참가자가 다른 카드를 다시 고른다. 첫 판은 왼쪽(다음 자리)으로 넘긴다 */
export async function passesFirstGiven(seats: number[]) {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(Math.max(...seats), tab.store, undefined, 100);
  const { net, host, incidents, clock, random } = room;
  // 앉을 자리만 남기고 시작하기 전에 나간다
  const guests = room.guests.filter((g) => seats.includes(g.seat ?? 0));
  for (const guest of room.guests) if (!guests.includes(guest)) guest.leave();
  await until(
    () =>
      host.lobby().seats.filter((s) => s.kind === "guest").length ===
      seats.length,
  );
  const audits = guests.map((guest) => auditsOf(guest as never));
  const reloadHost = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, seeds) => hostOptions(clock, kept, 100, seeds),
  });
  const mayPass = (at: unknown) => viewOf(at)?.decision?.kind === "pass";
  const passes = () => guests.map((guest) => cards(viewOf(guest)?.myPass));
  await host.start();
  await until(() => [host, ...guests].every(mayPass));
  await settleDevices(host as never, guests as never);
  const beforePass = structuredClone(store.load());

  for (const [i, guest] of guests.entries()) {
    pass(guest);
    await until(() => host.match?.actionLog().at(-1)?.seat === seats[i]);
  }
  pass(host);
  await until(() =>
    [host, ...guests].every((at) => viewOf(at)?.phase === "play"),
  );
  await settleDevices(host as never, guests as never);
  const first = passes();

  // 참가자가 끊긴 사이에 방장이 돌아와 먼저 넘긴다
  for (const seat of seats) net.disconnect(`g${seat - 1}`, "none");
  const { load } = store;
  store.load = () => beforePass;
  const back = await reloadHost();
  store.load = load;
  closeWhenDone(back);
  await until(() => mayPass(back));
  pass(back);
  await until(() => !mayPass(back));
  for (const seat of seats) net.reconnect(`g${seat - 1}`);
  await until(() => seats.every((seat) => back.lobby().seats[seat]?.connected));
  await settleDevices(back as never, guests as never);
  expect(guests.map(mayPass)).toEqual(guests.map(() => true));
  for (const [i, guest] of guests.entries()) {
    const others = viewOf(guest)?.hand.filter((c) => !first[i]?.includes(c));
    const again = { type: "pass", cards: others?.slice(0, 3) };
    expect(matchOf(guest)?.submit(again as never)).toEqual({ ok: true });
    // 결과가 오기 전에는 방금 고른 카드가 보인다
    expect(matchOf(guest)?.sending()).toEqual(again);
  }
  await playUntil(
    back as never,
    guests as never,
    () => viewOf(back)?.trickIndex === 1,
    incidents,
  );

  expect(passes()).toEqual(first);
  back.abandon();
  for (const own of audits)
    await verdictIn({ host: back, guests, clock } as never, own);
  expect(incidents).toEqual([]);
  expect(audits).toEqual(guests.map(() => [{ ok: true, unchecked: DIFFERS }]));
}
