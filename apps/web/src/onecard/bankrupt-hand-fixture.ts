/** 시험 도우미: 원카드 암호화방에서 한 사람이 파산해 나간 뒤, 그 패를 넣어 다시 섞어야 하는 차례까지 간다 */
import type { OnecardDeck } from "@game/fair-play";
import type { Action } from "@game/onecard-engine";
import { expect } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  DEFAULT_FAIR_SEED,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { losesUntilBack } from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { type OnecardRoom, stateOf, turnShown, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { type OnecardKit, onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

export const BANKRUPT_AT = 15;

/** 특수 카드 없는 스물여덟 장: 셋이 다섯 장씩, 펼칠 카드 하나, 더미 열둘. 한 사람이 열다섯 장을 들고 나가면 열세 장만 남는다 */
const DECK = (["H", "D", "S", "C"] as const).flatMap((suit) =>
  (["3", "4", "5", "6", "8", "9", "10"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);
const kit: OnecardKit = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
};

/** 파산하면 제 패를 여는 것을 모르는 예전 화면: 들어올 때 그렇다고 알리지 않는다 */
export function outdatedGuest(options: never): AnyGuest {
  const { transport } = options as {
    transport: { send(message: unknown, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const { bankruptBack: _, ...rest } = message as { bankruptBack?: true };
    send(rest, to);
  };
  return new GuestRoom(options) as AnyGuest;
}

/** 셋이 앉은 방을 열고 시작한다. `outdated`면 참가자가 모두 예전 화면이다 */
export async function startScarce({
  outdated = false,
  seed = DEFAULT_FAIR_SEED,
} = {}): Promise<OnecardRoom> {
  const table = {
    kit,
    rules: { ...SHORT_RULES, players: 3, bankruptAt: BANKRUPT_AT },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
  };
  const room = await setupHwatu({
    ...table,
    guests: 2,
    HostRoom: HostRoom as never,
    GuestRoom: (outdated
      ? function Outdated(options: never) {
          return outdatedGuest(options);
        }
      : GuestRoom) as never,
    hostStore: true,
    seed,
  });
  const { host, guests } = room;
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  return { ...room, table, guest: guests[0] as AnyGuest };
}

const DRAW: Action = { type: "draw" };
type Choose = (seat: number, play: Action | undefined) => Action | undefined;

/** 차례인 사람이 `choose`대로 한 번 두고(없으면 먹는다) 그 걸음이 들어갈 때까지. 다시 섞기는 기다리지 않는다 */
export async function move(room: OnecardRoom, choose: Choose): Promise<void> {
  const { host, guests, incidents } = room;
  await turnShown(host, guests);
  const { turn, version } = stateOf(host);
  const mover = [host, ...guests][turn] as AnyHost | AnyGuest;
  const play = viewOf(mover).moves.find((m) => m.type === "play");
  expect(mover.match?.submit(choose(turn, play) ?? DRAW)).toEqual({ ok: true });
  await until(
    () => stateOf(host).version !== version || incidents.length > 0,
    "다음 걸음",
  );
  expect(incidents).toEqual([]);
}

/** `seat`이 파산해 나가고, 더미가 비어 다음에 먹으면 다시 섞어야 하는 차례까지 */
export async function toEmptyDeck(room: OnecardRoom, seat: number) {
  const { host } = room;
  for (;;) {
    const { bankrupt, deck, hands, version, phase } = stateOf(host);
    const out = bankrupt.includes(seat);
    if (out && phase === "play" && deck.length === 0) break;
    if (version > 80) throw new Error("이 씨앗으로는 그 차례가 오지 않는다");
    await move(room, (turn, play) =>
      out || turn === seat || (hands[turn]?.length ?? 0) < 3 ? DRAW : play,
    );
  }
}

/** 남은 둘이 끝까지 둔다. `drawer`는 먹기만 하고 다른 사람은 낼 수 있으면 낸다 */
export async function playOut(room: OnecardRoom, drawer: number) {
  while (stateOf(room.host).phase !== "over")
    await move(room, (turn, play) => (turn === drawer ? DRAW : play));
}

/** 첫 참가자가 파산해 나갔고, 그 패를 연 열쇠가 닿지 않아 방장이 다시 섞기에서 기다린다. `lost.back()` 뒤로는 닿는다 */
export async function waitingForHand() {
  const room = await startScarce();
  await toEmptyDeck(room, 1);
  const lost = losesUntilBack(room.guest as never, (m) => m.k === "keys");
  await move(room, () => undefined);
  await until(() => lost.count() > 0, "파산한 사람의 패");
  await room.host.fair?.device.settled();
  expect(stateOf(room.host).phase).toBe("reshuffle");
  return { ...room, lost };
}

/** 파산한 패를 넣어 다시 섞고 이어지다가 그만두면, 두 참가자 모두 통과한다 */
export async function goesOn(room: OnecardRoom) {
  const { clock, audits, incidents } = room;
  await turnShown(room.host, room.guests);
  expect(refills(room.host).at(-1)).toBeGreaterThanOrEqual(BANKRUPT_AT);
  room.host.abandon();
  await until(() => {
    if (audits.length === 2) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
}

/** 이 기기가 본 다시 섞기마다 새 더미의 장 수 */
export function refills(room: AnyHost | AnyGuest): number[] {
  const { deck } = room.fair as unknown as { deck: OnecardDeck };
  const [round] = deck.snapshot().rounds;
  return (round?.reshuffles ?? []).map((cards) => cards.length);
}
