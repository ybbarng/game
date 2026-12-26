// @vitest-environment node
// 하트 암호화방: 카드를 넘기는 때에 새로고침해도, 넘긴 카드는 낼 때까지 다른 사람에게 열리지 않는다
import type { MatchState } from "@game/hearts-engine";
import { expect, it } from "vitest";

import { memoryStore, settleDevices } from "@/net/fair-room-fixture";
import { hostReloader } from "@/net/host-reloader-fixture";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { reloadTrickGuest, TRICK_TABLES } from "@/net/trick-room-fixture";

import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";

/** 사람마다 기기 하나를 쓰고, 컴퓨터 자리(3번)의 카드는 방장 기기가 맡는다 */
interface Seat {
  fair: { device: { open(deal: number, slot: number): unknown } };
}
type Round = MatchState["round"];

const [, hearts] = TRICK_TABLES;

/** 이 판에서 낸 카드의 수 */
const playedIn = ({ tricks, trick }: Round) =>
  [...tricks, ...(trick ? [trick] : [])].flatMap((t) => t.plays).length;

/** 이제부터 이 참가자가 방장의 다시 맞춘 화면을 받았나 */
function seesResync(guest: unknown): () => boolean {
  const { fair } = guest as {
    fair: { snapshot(view: unknown, events: unknown, resync: boolean): void };
  };
  const take = fair.snapshot.bind(fair);
  let seen = false;
  fair.snapshot = (view, events, resync) => {
    take(view, events, resync);
    if (resync) seen = true;
  };
  return () => seen;
}

it("넘길 카드를 고르는 도중과 넘긴 뒤에 참가자와 방장이 새로고침해도, 낸 카드만 열리고 판이 이어진다", async () => {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const { net, host, guests, incidents, clock, random } = await setup(
    2,
    tab.store,
  );
  for (const g of guests)
    (g as unknown as { fairStore: unknown }).fairStore = memoryStore();
  const room = { net, host, guests, incidents, clock, random };
  const reloadHost = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, seeds) => hostOptions(clock, kept, undefined, seeds),
  });
  const reloadGuest = async (index: number) => {
    const fresh = reloadTrickGuest(hearts as never, room as never, index);
    await until(() => fresh.match !== null);
  };
  const round = (): Round => {
    const { match } = room.host as unknown as {
      match: { rawState(): MatchState };
    };
    return match.rawState().round;
  };
  const play = (done: () => boolean) =>
    playUntil(room.host as never, guests as never, done, incidents);
  /** 첫 판에서 모두에게 열린 카드의 수(가진 사람에게만 열린 것은 빼고)와 낸 카드의 수 */
  const counts = async () => {
    await settleDevices(room.host as never, guests as never);
    const seats = [room.host, ...guests] as unknown as Seat[];
    const opened = Array.from({ length: 52 }, (_, slot) =>
      seats.every((seat) => seat.fair.device.open(1, slot) !== null),
    ).filter(Boolean).length;
    return { opened, played: playedIn(round()) };
  };

  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  await play(() => round().passes.some(Boolean));
  expect(round().phase).toBe("passing");
  await reloadGuest(1);
  expect(await counts(), "고르는 도중 참가자").toEqual({
    opened: 0,
    played: 0,
  });

  await play(() => round().phase === "play");
  await reloadGuest(0);
  const afterGuest = await counts();
  expect(afterGuest.opened, "넘긴 뒤 참가자").toBe(afterGuest.played);
  const caughtUp = guests.map(seesResync);
  room.host = (await reloadHost()) as never;
  await until(() => caughtUp.every((seen) => seen()));
  const afterHost = await counts();
  expect(afterHost.opened, "넘긴 뒤 방장").toBe(afterHost.played);

  await play(() => round().trickIndex >= 1);
  const afterTrick = await counts();
  expect(afterTrick.played).toBeGreaterThanOrEqual(4);
  expect(afterTrick.opened, "첫 턴 뒤").toBe(afterTrick.played);
  expect(incidents).toEqual([]);
});
