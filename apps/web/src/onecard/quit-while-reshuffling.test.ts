// @vitest-environment node
/**
 * 원카드 암호화방: 마지막 한 장을 먹으려고 버린 카드를 다시 섞는데, 그 한 장이면 파산해 게임이 끝나는 판이다. 방장은 섞기가
 * 끝나기 전에 모두의 열쇠를 부탁하므로, 그때 섞기가 멈춘 채 그만두면 다시 섞은 카드는 끝내 열리지 않는다. 정직한 방장을 짚지
 * 않고, 방장이 일부러 멈췄어도 통과시키지 않는다
 */
import type { Action } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { HOST_WITHHELD } from "@/net/end-verdict";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  countsOpenedKeys,
  hidesHostKeys,
  neverSends,
} from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { type OnecardKit, onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

/** 특수 카드 없는 스물한 장: 둘이 다섯 장씩, 펼칠 카드 하나, 더미 열 */
const DECK = (["H", "D", "S"] as const).flatMap((suit) =>
  (["3", "4", "5", "6", "8", "9", "10"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);
const kit: OnecardKit = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
};
const BANKRUPT_AT = 15;

/** 방장이 한 장만 더 먹으면 파산하는데 더미가 비어 다시 섞어야 하는 차례까지. 씨앗은 그 차례가 빨리 오는 것으로 골랐다 */
async function toLastDraw() {
  const room = await setupHwatu({
    kit,
    rules: { ...SHORT_RULES, players: 2, bankruptAt: BANKRUPT_AT },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: "reshuffle-0",
  });
  const { host, incidents } = room;
  const guest = room.guests[0] as AnyGuest;
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  for (;;) {
    const { version, turn, deck, hands, pile } = stateOf(host);
    if (version > 40) throw new Error("이 씨앗으로는 그 차례가 오지 않는다");
    await until(() => viewOf(guest).version === version, "같은 화면");
    const full = hands[0]?.length === BANKRUPT_AT - 1;
    if (turn === 0 && full && deck.length === 0 && pile.length > 1)
      return { ...room, guest, opened: countsOpenedKeys(guest as never) };
    // 방장은 파산하기 바로 앞까지 먹기만 하고, 참가자는 손패가 넉넉하고 방장이 다 먹지 않았으면 낸다
    const mover = turn === 0 ? host : guest;
    const play = viewOf(mover).moves.find((m) => m.type === "play");
    const draw: Action = { type: "draw" };
    const keeps = turn === 0 ? full : !full && (hands[1]?.length ?? 0) > 2;
    mover.match?.submit(keeps && play ? play : draw);
    await until(() => stateOf(host).version !== version, "다음 걸음");
    expect(incidents).toEqual([]);
  }
}
type Room = Awaited<ReturnType<typeof toLastDraw>>;

const STOPPED = {
  ok: true,
  unchecked: "방장님 기기가 카드 섞기를 마치지 못해 이 판을 확인하지 못했어요.",
};

it.each<[string, (room: Room) => void, object]>([
  [
    "참가자의 섞은 카드가 닿지 않아 멈췄으면, 정직한 방장을 짚지 않고 확인하지 못했다고 한다",
    ({ guest }) => neverSends(guest as never, "chain"),
    STOPPED,
  ],
  [
    "방장이 제 차례에서 일부러 섞기를 멈춰도, 통과가 아니라 확인하지 못했다고 한다",
    ({ host }) => neverSends(host as never, "chain"),
    STOPPED,
  ],
  [
    "섞기가 멈췄어도, 이미 다 섞은 카드의 제 열쇠를 숨긴 방장은 짚는다",
    ({ host, guest }) => {
      neverSends(guest as never, "chain");
      hidesHostKeys(host as never);
    },
    { ok: false, reason: HOST_WITHHELD },
  ],
])(
  "파산할 한 장을 먹으려고 다시 섞는 중에 그만두기: %s",
  async (_name, spoil, expected) => {
    const room = await toLastDraw();
    const { host, guest, opened, incidents, audits, clock } = room;
    spoil(room);
    host.match?.submit({ type: "draw" });
    await until(() => opened() > 0, "참가자 열쇠");
    await guest.fair?.device.settled();
    host.abandon();
    await until(() => {
      if (audits.length > 0) return true;
      clock.advance(1_000);
      return false;
    }, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([expected]);
  },
);
