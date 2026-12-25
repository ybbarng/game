// @vitest-environment node
/**
 * 원카드 암호화방: 참가자와의 연결만 바뀌어 방장이 다시 맞아 주는 사이, 방장이 여러 장을 먹다가 더미가 떨어져 다시 섞는다.
 * 다시 맞아 주기 전에 닿은 것을 어떻게 처리하든 정직한 방장을 짚지 않아야 한다
 */
import type { OnecardDeck } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { slowWelcome } from "@/net/slow-welcome-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, turnShown, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

/** 공격 카드가 2뿐인 열여덟 장: 둘이 다섯 장씩, 펼칠 카드 하나, 더미 일곱 */
const DECK = (["H", "D", "S"] as const).flatMap((suit) =>
  (["2", "3", "4", "5", "6", "8"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);

/** 더미가 한 장 남았을 때 참가자가 2를 낼 수 있는 판 */
const SEED = "g";

const isTwo = (move: { type: string; card?: string }) =>
  move.type === "play" && move.card?.endsWith("2");

/** 더미가 한 장 남은 때 참가자가 2로 공격해, 방장이 두 장을 먹을 차례 */
async function attackedOnLastCard() {
  const room = await setupHwatu({
    kit: {
      ...onecardKit,
      fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
    },
    rules: SHORT_RULES,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 1,
    seed: SEED,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, guests } = room;
  const guest = guests[0] as AnyGuest;
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  for (;;) {
    await turnShown(host, guests);
    const { version, turn, deck, attack } = stateOf(host);
    if (attack > 0) break;
    if (version > 20) throw new Error("이 씨앗으로는 공격할 차례가 없다");
    const mover = turn === 0 ? host : guest;
    const { moves, hand } = viewOf(mover);
    const two = moves.find(isTwo);
    const plain = moves.find((m) => m.type === "play" && !isTwo(m));
    const action =
      (turn === 1 && deck.length === 1 && two) ||
      (hand.length > 2 && plain) ||
      ({ type: "draw" } as const);
    expect(mover.match?.submit(action)).toEqual({ ok: true });
    await until(() => stateOf(host).version !== version, "다음 걸음");
  }
  expect(stateOf(host)).toMatchObject({ turn: 0, attack: 2 });
  expect(stateOf(host).deck).toHaveLength(1);
  return { ...room, guest };
}

/** 방장이 보내는 첫 더미 요청이 사라진다(새 연결이 이어지기 전에 보냈다) */
function losesFirstDraw(host: object) {
  const { transport } = host as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let lost = false;
  transport.send = (message, to) => {
    if (message.k === "deck" && !lost) lost = true;
    else send(message, to);
  };
}

/** 방장이 다시 맞아 주기 전에 더미를 열고 다시 섞은 뒤, 게임이 다음 차례로 이어진다 */
async function reshuffledBeforeWelcome(before: (host: object) => void) {
  const { host, guest, guests, net, incidents } = await attackedOnLastCard();
  const reshuffles = (room: { fair: unknown }) =>
    (room.fair as { deck: OnecardDeck }).deck.reshuffles(1);
  const welcome = slowWelcome(host);
  before(host);

  net.disconnect("g0", "none");
  net.reconnect("g0");
  await until(welcome.asked, "입장 요청");
  expect(host.match?.submit({ type: "draw" })).toEqual({ ok: true });
  await until(() => reshuffles(host) === 1, "방장이 다시 섞음");
  welcome.sign();

  await until(
    () => incidents.length > 0 || reshuffles(guest) === 1,
    "참가자도 다시 섞음",
  );
  expect(incidents).toEqual([]);
  await turnShown(host, guests);
  expect(stateOf(host).turn).toBe(1);
  expect(incidents).toEqual([]);
}

describe("방장이 다시 맞아 주기 전에 더미를 열고 다시 섞어도, 참가자는 방장을 짚지 않고 게임이 이어진다", () => {
  it("보낸 것이 모두 닿을 때", () => reshuffledBeforeWelcome(() => {}));
  it("첫 더미 요청이 사라졌을 때", () =>
    reshuffledBeforeWelcome(losesFirstDraw));
});
