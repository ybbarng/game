/** 참가자끼리의 연결은 짝마다 따로 이어진다. 두 참가자 사이만 늦게 이어지거나 끊기는 방의 시험 틀 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect } from "vitest";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";

const OPTIONS = {
  kit: minhwatuRoomKit as never,
  rules: { ...STANDARD_RULES, players: 3 as const },
  bot: minhwatuBeginnerBot,
  botLevel: 0,
};

/** 낸 카드를 여는 값인가 */
export const opensPlayed = (message: unknown): boolean => {
  const { k, reason } = message as { k?: string; reason?: string };
  return k === "keys" && reason === "play";
};
/** 섞은 덱인가 */
export const isDeck = (message: unknown): boolean =>
  (message as { k?: string }).k === "chain";

/** 방장과 참가자 둘(연결 `g0`·`g1`)이 첫 화면까지 온 방 */
export async function startPairRoom() {
  const room = await setupHwatu({
    ...OPTIONS,
    guests: 2,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: "late-peer-link",
  });
  const { net, clock, host, guests, incidents, random } = room;
  await host.start();
  await until(() => guests.every((g) => g.match != null), "첫 화면");

  const playUntil = (done: () => boolean, ms = 8_000) =>
    playHwatu({ ...room, ...OPTIONS, done, ms });

  /** 둘째 참가자가 `what`을 보내는 순간 탭이 닫힌다. 그 메시지는 `reaches`에게만 닿는다 */
  const closeSecondOn = async (
    what: (message: unknown) => boolean,
    reaches?: string,
  ) => {
    const { transport } = guests[1] as AnyGuest;
    const send = transport.send.bind(transport);
    let closed = false;
    transport.send = (message, to) => {
      if (closed) return;
      closed = what(message);
      if (!closed) send(message, to);
      else if (reaches) send(message, reaches);
    };
    await playUntil(() => closed);
  };

  /** 둘째 참가자가 새 연결(`g1-again`)로 돌아온다 */
  const reloadSecond = () => {
    const old = guests[1] as AnyGuest;
    net.disconnect("g1");
    old.leave();
    const again: AnyGuest = new GuestRoom({
      kit: minhwatuRoomKit,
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
  };

  /** 네 걸음을 더 두는 동안 멈추지 않고 아무도 의심받지 않는다 */
  const expectGoesOn = async () => {
    const steps = () => host.match?.actionLog().length ?? 0;
    const before = steps();
    await playUntil(() => steps() >= before + 4, 3_000);
    expect(incidents).toEqual([]);
  };
  return { ...room, playUntil, closeSecondOn, reloadSecond, expectGoesOn };
}
