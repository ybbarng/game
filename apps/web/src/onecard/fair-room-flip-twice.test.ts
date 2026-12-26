// @vitest-environment node
/** 다시 편 카드도 특수 카드라 두 번 넘게 다시 펴는 원카드 온라인 방 */
import type { Card } from "@game/mighty-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { resultOf } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";

/** 두 번 펴기 쉽게 특수 카드를 많이 넣은 덱 */
const DECK = ["H", "D", "S"].flatMap((suit) =>
  ["A", "2", "4", "5", "7", "J", "Q", "K"].map((r) => `${suit}${r}`),
) as Card[];

interface Wire {
  k?: string;
  to?: number;
  slot?: number;
  keys?: [number, string][];
}

it("다시 편 카드를 여는 값을 한 참가자만 받지 못해도, 방장에게 다시 청해 게임을 시작한다", async () => {
  const kit = {
    ...onecardKit,
    fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
  };
  const { host, guests, clock, incidents } = await setupHwatu({
    kit: kit as never,
    rules: { ...STANDARD_ONECARD_RULES, players: 3, handSize: 5 },
    guests: 2,
    bot: toKitBot(onecardBotFor(1)) as never,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    // 처음 펼친 카드와 그다음 카드가 모두 특수 카드인 씨앗
    seed: "c",
  });
  const [g0, g1] = guests as [AnyGuest, AnyGuest];
  /** 방장이 다시 편 자리 */
  const flipped: number[] = [];
  g0.transport.onMessage((message) => {
    const { k, to, slot } = message as Wire;
    if (k === "deck" && to === -1) flipped.push(slot as number);
  });
  // 첫 번째로 다시 편 카드를 여는 g1의 값이 g0에게 닿지 않는다
  const send = g1.transport.send.bind(g1.transport);
  let lost = false;
  g1.transport.send = (message, peer) => {
    const { k, keys } = message as Wire;
    const first = flipped[0];
    if (k !== "keys" || peer || !keys?.some(([slot]) => slot === first))
      return send(message, peer);
    lost = true;
    send(message, "host");
  };

  void resultOf(host.start());
  await until(() => flipped.length > 1, "두 번 다시 펴기");
  expect(lost).toBe(true);
  await until(() => {
    clock.advance(1000);
    return guests.every((g) => g.match != null) || incidents.length > 0;
  }, "첫 화면");
  expect(incidents).toEqual([]);
});
