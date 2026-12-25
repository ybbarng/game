// @vitest-environment node
/** 고스톱 암호화방: 뒤집을 카드를 열게 한 행동이 진짜 카드로는 규칙에 맞지 않으면, 방장이 아니라 그 행동을 보낸 참가자를 짚는다 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { type GostopView, MATGO_RULES } from "@game/gostop-engine";
import { monthOf } from "@game/hwatu";
import { expect, it, onTestFinished } from "vitest";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import { gostopFair } from "./fair";
import { gostopRoomKit } from "./fair-table";

/** 이 씨앗이면 참가자가 같은 달 넉 장을 받는다 */
const GUEST_FOUR = "refused-115";

interface Seat {
  keyDeal(): number;
  outgoing(action: Record<string, unknown>): unknown;
  device: {
    myCards(deal: number): ReadonlyMap<number, string>;
    reveal(deal: number, slots: readonly number[], reason: "play"): void;
    idle(): Promise<void>;
  };
}

interface HostTable {
  device: { open(deal: number, slot: number): string | null };
}

it("넉 장을 석 장이라며 흔든 참가자의 거짓이 뒤집을 카드를 기다리는 사이 드러나면, 그 참가자를 짚는다", async () => {
  // 넉 장을 받고도 총통을 알리지 않는 참가자
  const spec = gostopFair as { chongtong?: boolean };
  const { chongtong } = spec;
  spec.chongtong = false;
  onTestFinished(() => {
    spec.chongtong = chongtong as boolean;
  });
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...MATGO_RULES, rounds: 1 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: GUEST_FOUR,
  });
  const { host, incidents } = room;
  const guest = room.guests[0] as AnyGuest;
  await host.start();
  const view = () => guest.match?.current() as GostopView | undefined;
  await until(() => (view()?.hand.length ?? 0) > 0, "손패");
  const { hand } = view() as GostopView;
  const four = hand.filter(
    (c) => hand.filter((d) => monthOf(d) === monthOf(c)).length === 4,
  );
  expect(four).toHaveLength(4);
  await playHwatu({
    ...room,
    bot: gostopBeginnerBot,
    done: () => view()?.turn === guest.seat,
  });

  const seat = guest.fair as unknown as Seat;
  const deal = seat.keyDeal();
  const mine = [...seat.device.myCards(deal)];
  const slots = four.map((c) => mine.find(([, card]) => card === c)?.[0] ?? -1);
  const flip = holdsFromHost(
    guest as never,
    (m) => m.k === "keys" && m.reason === "deal",
  );
  const honest = seat.outgoing.bind(seat);
  seat.outgoing = (action) => {
    if (!action.shake) return honest(action);
    seat.device.reveal(deal, slots.slice(0, 3), "play");
    return { ...action, fairSlots: slots.slice(0, 3) };
  };
  guest.match?.submit({ type: "play", card: four[0], shake: true } as never);
  await until(() => flip.count() > 0, "뒤집을 카드를 여는 값");
  // 넷째 장이 방장에게 열린 뒤에 뒤집을 카드가 열린다
  seat.device.reveal(deal, slots.slice(3), "play");
  await seat.device.idle();
  const { device } = host.fair as unknown as HostTable;
  await until(() => device.open(deal, slots[3] as number) !== null, "넷째 장");
  flip.release();

  await until(() => incidents.length > 0, "알림");
  expect(incidents.map((i) => [i.seat, i.reason])).toContainEqual([
    guest.seat,
    "더미 카드를 열게 한 행동이 진짜 카드로는 규칙에 맞지 않아요.",
  ]);
  expect(incidents.filter((i) => i.seat === 0)).toEqual([]);
});
