// @vitest-environment node
// 첫 판을 나누다 끊기거나 멈춰도 방장이 다시 시작할 수 있다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain, resultOf } from "./fold-start-fixture";
import { START_UNHEARD } from "./guest-room";

const [minhwatu, onecard] = SEEDED_TABLES as [SeededTable, SeededTable];
const LOST = "손님1이 돌아오지 않아 게임을 시작하지 못했어요.";

/** 방장이 이 메시지를 보내려는 순간 둘째 참가자의 연결이 끊긴다 */
function cutsBefore(
  { host, net }: SeededRoom,
  is: (message: { t?: string; k?: string }) => boolean,
) {
  const { transport } = host as unknown as {
    transport: { send(message: object, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (!cut && is(message)) {
      cut = true;
      net.disconnect("g1");
    }
    send(message, to);
  };
}

it.each([
  ["나누기 전에", minhwatu, undefined, "seed"],
  ["원카드의 처음 카드를 다시 펴다", onecard, "a", "deck"],
] as const)(
  "%s 끊긴 사람도 60초 기다려 접고, 남은 사람끼리 다시 시작한다",
  async (_, table, seed, cutAt) => {
    const room = await table.open(2, seed);
    cutsBefore(room, (m) => m.t === cutAt || m.k === cutAt);
    const result = resultOf(room.host.start());
    await until(() => connected(room, 2) === false, "끊김");
    room.clock.advance(59_999);
    expect(room.host.told).toBe(true);
    room.clock.advance(1);
    expect(await result).toBe(LOST);

    room.host.kick(2);
    expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  },
);

it("원카드는 처음 카드를 다시 펴야 해도 방장 혼자 시작한다", async () => {
  const room = await onecard.open(0, "c");
  await room.host.start();
  expect(room.host.match?.viewFor(0)).toMatchObject({ phase: "play" });
});

it("나누다 문제를 찾아 멈췄으면 그대로 알리고, 다시 시작하면 새 약속부터 한다", async () => {
  const { room, result } = await dealing(minhwatu);
  const { coordinator } = room.host.fair as unknown as {
    coordinator: { incident(notice: object): void };
  };
  coordinator.incident({ seat: 2, reason: "섞기 증명이 맞지 않아요." });
  expect(await result).toBe("첫 판을 나누다 멈췄어요.");
  expect([room.host.told, room.host.foldedNotice]).toEqual([true, null]);

  expect(await playAgain(room, 2)).toEqual([
    { ok: true, unchecked: START_UNHEARD },
    { ok: true, unchecked: START_UNHEARD },
  ]);
});
