// @vitest-environment node
/** 암호화방: 앞자리로 돌아온 방장에게 참가자 기기가 전에 보낸 행동을 스스로 다시 보내는 때 */
import { KEY_WAIT_MS, type ManualClock } from "@game/fair-play";
import { expect, it } from "vitest";

import { SEEDED_TABLES, type SeededRoom } from "./dealing-room-fixture";
import { playUntil, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { openMighty } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import { keepStore } from "./stale-store-fixture";

/** 참가자의 마지막 행동 바로 앞까지만 남긴 방장이 돌아온 뒤, 참가자 기기가 스스로 다시 보낸 행동의 수 */
async function repeatedAfter(
  change: (fair: NonNullable<GuestRoom["fair"]>) => void,
): Promise<number> {
  const room = await openMighty();
  const { guest } = room;
  await room.host.start();
  await until(() => guest.match !== null);
  const moves = () => room.host.match?.actionLog().length ?? 0;
  const myTurn = () =>
    guest.match?.current().decision != null && !guest.match.awaiting();
  await playUntil(room.host, [guest], () => moves() >= 8 && myTurn());
  const kept = keepStore(room.store);
  expect(kept).toBe(moves());
  await playUntil(room.host, [guest], () => moves() > kept);
  change(guest.fair as NonNullable<GuestRoom["fair"]>);
  let again = 0;
  const { transport } = guest;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if ((message as { again?: boolean }).again) again++;
    send(message, to);
  };
  const screens = guest.match?.seen.length;
  const back = await room.reloadHost();
  await until(() => back.lobby().seats[1]?.connected === true);
  // 다시 보냈으면 결과를 기다리고, 아니면 내 차례가 보인다
  await until(() => again > 0 || guest.match?.current().decision != null);
  expect(guest.match?.seen).toHaveLength(screens ?? 0);
  return again;
}

it("걸음이 모두 전과 같고 같은 덱이면 한 번 다시 보낸다", async () => {
  expect(await repeatedAfter(() => {})).toBe(1);
});

it("전과 다르게 알린 걸음이 있었으면 다시 보내지 않는다", async () => {
  const count = await repeatedAfter(({ hostSteps }) => {
    hostSteps.past([{ events: [] }, { events: ["다른 걸음"] }]);
  });
  expect(count).toBe(0);
});

it("다시 보낸 행동이 거절되면 다시 보낸 때부터 걸린 시간을 잰다", async () => {
  const room = await openMighty();
  const { clock } = room as unknown as { clock: ManualClock };
  const { guest } = room;
  await room.host.start();
  await until(() => guest.match !== null);
  const sent = () => guest.match?.sent.length ?? 0;
  const play = (done: () => boolean) => playUntil(room.host, [guest], done);
  await play(() => sent() >= 1 && !guest.match?.awaiting());
  keepStore(room.store);
  const before = sent();
  await play(() => sent() >= before + 2 && !guest.match?.awaiting());
  clock.advance(KEY_WAIT_MS);
  const { transport } = guest;
  const send = transport.send.bind(transport);
  let back: HostRoom | null = null;
  transport.send = (message, to) => {
    const { t, nth, id } = message as { t?: string; nth: number; id: string };
    if (t !== "action") return send(message, to);
    const why = { error: "test", at: 0, why: "keys" };
    back?.transport.send({ t: "rejected", nth, id, ...why }, "g0");
  };
  back = await room.reloadHost();
  await playUntil(back, [], () => guest.match?.rejections.length === 1);
  expect(guest.match?.rejections).toMatchObject([
    { action: guest.match?.sent[before], refuted: true },
  ]);
});

it("원카드도 방장이 알린 걸음을 세고, 지난 걸음이 다르면 다른 것으로 남긴다", async () => {
  const [, onecard] = SEEDED_TABLES;
  const room = (await onecard?.open(1)) as SeededRoom;
  const [guest] = room.guests as [GuestRoom];
  await room.host.start();
  await until(() => guest.match !== null);
  await room.play(() => (guest.match?.seen.length ?? 0) > 3);
  const { fair } = guest;
  const told = [fair?.hostSteps.at, fair?.hostSteps.same];
  expect(told).toEqual([(guest.match?.seen.length ?? 0) - 1, true]);
  fair?.history([{ events: [] }, { events: ["다른 걸음"] }]);
  expect(fair?.hostSteps.same).toBe(false);
});

it("그 행동을 보낸 덱이 지금 덱이 아니면 다시 보내지 않는다", async () => {
  const count = await repeatedAfter((fair) => {
    fair.keyDeal = () => 9;
  });
  expect(count).toBe(0);
});
