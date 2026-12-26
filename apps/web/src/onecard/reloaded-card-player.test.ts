// @vitest-environment node
/**
 * 원카드 암호화방: 낸 카드를 여는 값이 다른 참가자에게만 닿지 않은 사람이 새로고침했다. 그 카드를 다시 섞는 데까지 가도 이어
 * 두고, 아무도 짚지 않는다
 */
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  guestRandom,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { opensPlayed } from "@/net/late-peer-link-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, turnShown, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

/** 특수 카드 없는 스물한 장: 셋이 다섯 장씩, 펼칠 카드 하나, 더미 다섯 */
const DECK = (["H", "D", "S"] as const).flatMap((suit) =>
  (["3", "4", "5", "6", "8", "9", "10"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);
const KIT = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
};

it("새로고침한 사람이 앞서 낸 카드를 다시 섞어도, 아무도 짚지 않고 이어 둔다", async () => {
  const room = await setupHwatu({
    kit: KIT,
    rules: { ...SHORT_RULES, players: 3 },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 2,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, guests, clock, net, random, incidents } = room;
  const old = guests[1] as AnyGuest;
  const { transport } = old;
  const send = transport.send.bind(transport);
  let lost = 0;
  transport.send = (message, to) => {
    if (to !== undefined || !opensPlayed(message)) return send(message, to);
    lost++;
    send(message, "host");
  };
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");

  /** 다시 섞기 전에는 방장이 먹기만 하고 참가자가 낸다. 다시 섞은 뒤에는 모두 먹는다 */
  const step = async () => {
    await turnShown(host, guests);
    const { version, turn, reshuffles } = stateOf(host);
    const mover = [host, ...guests][turn];
    const play = viewOf(mover as AnyGuest).moves.find((m) => m.type === "play");
    const plays = turn !== 0 && (reshuffles ?? 0) === 0;
    const action = (plays && play) || { type: "draw" };
    expect(mover?.match?.submit(action)).toEqual({ ok: true });
    await until(() => stateOf(host).version !== version, "다음 걸음");
  };
  while (lost === 0) await step();
  expect(stateOf(host).reshuffles ?? 0).toBe(0);

  net.disconnect("g1");
  old.leave();
  const again: AnyGuest = new GuestRoom({
    kit: KIT as never,
    transport: net.join("g1-again"),
    name: "손님1",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("again"), 1),
  });
  closeWhenDone(host, [again]);
  again.on("incident", (n) => incidents.push(n));
  guests[1] = again;
  await until(() => again.match !== null, "돌아온 사람의 화면");

  while ((stateOf(host).reshuffles ?? 0) === 0) await step();
  // 다시 섞기를 확인하지 못하고 있으면 청하고 짚을 만큼 지난다
  for (let wait = 0; wait < 5; wait++) {
    clock.advance(KEY_ASK_MS);
    await step();
  }
  expect(incidents).toEqual([]);
});
