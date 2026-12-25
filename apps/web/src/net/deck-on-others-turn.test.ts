// @vitest-environment node
/** 다른 참가자의 차례에 온 더미 요청: 그 사람이 카드를 낸 것을 보기 전에는 내 값을 내지 않는다 */
import type { HwatuGuestSeat } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { startPairRoom } from "./late-peer-link-fixture";

/** `wakeDeck`은 요청을 받고 차례인 사람의 카드를 기다리는 동안에만 있다 */
type Seat = Pick<
  HwatuGuestSeat<never, never, never, never, never>,
  "coordinator"
> & { wakeDeck: (() => void) | null };

it("차례인 참가자가 카드를 내기 전에 온 더미 요청에, 다른 참가자는 값을 내지 않고 차례인 참가자는 방장을 짚는다", async () => {
  const room = await startPairRoom();
  const turn = (i: number) =>
    (room.guests[i]?.match?.current() as { turn?: number } | undefined)?.turn;
  const second = room.guests[1]?.fair as unknown as Seat;
  await room.playUntil(
    () => turn(0) === room.guests[0]?.seat && turn(1) === turn(0),
  );
  const ctx = second.coordinator.ctxOf(1);
  if (!ctx) throw new Error("판이 없다");
  const slot = ctx.layout.deck[ctx.deckNext] as number;
  const given: unknown[] = [];
  room.host.transport.onMessage((message, from) => {
    const { k, keys } = message as { k?: string; keys?: [number, string][] };
    if (from === "g1" && k === "keys" && keys?.some(([s]) => s === slot))
      given.push(message);
  });

  (room.host as unknown as { send(m: unknown): void }).send({
    t: "fp",
    k: "deck",
    deal: ctx.dealId,
    slot,
    to: -1,
  });

  await until(() => room.incidents.some((i) => i.own), "차례인 참가자의 알림");
  await until(
    () => second.wakeDeck !== null || given.length > 0,
    "다른 참가자가 요청을 본 때",
  );
  expect(given).toEqual([]);
  expect(room.incidents.filter((i) => i.own)).toMatchObject([
    {
      seat: 0,
      reason:
        "방장이 차례인 사람이 카드를 내기 전에 더미를 열라고 했어요(미리 보기).",
    },
  ]);
});
