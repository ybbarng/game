// @vitest-environment node
// 첫 판을 나누는 동안 방장이 기다리는 사람: 제 할 일을 마친 친구는 넣지 않는다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dealing } from "./fold-start-fixture";

/** 둘째 참가자가 방장에게 보내는 이 종류의 말이 늦는다. 방장이 나머지 할 일을 모두 마칠 때까지 기다린다 */
async function slowSecond({ open }: SeededTable, kind: string) {
  const room = await open(2);
  const { transport } = room.guests[1] as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  const held: (() => void)[] = [];
  transport.send = (message, to) => {
    if (message.k !== kind || held.length > 0) return send(message, to);
    held.push(() => send(message, "host"));
    send(message, "g0");
  };
  const starting = room.host.start();
  await until(() => held.length > 0, "늦는 말");
  return { room, starting, release: () => held[0]?.() };
}

it.each([
  ["섞은 덱이", "chain"],
  ["카드를 여는 값이", "keys"],
  ["나눠 받았다는 말이", "ready"],
])("민화투: %s 늦은 친구만 기다린다", async (_, kind) => {
  const { room, starting, release } = await slowSecond(
    SEEDED_TABLES[0] as SeededTable,
    kind,
  );
  const { host } = room;
  await until(() => host.dealingWaitsFor.join() === "2", "둘째만 기다림");
  release();
  await starting;
  expect(host.dealingWaitsFor).toEqual([]);
});

it("원카드: 카드를 여는 값이 늦은 친구만 기다린다", async () => {
  const { room, starting, release } = await slowSecond(
    SEEDED_TABLES[1] as SeededTable,
    "keys",
  );
  const { host } = room;
  await until(() => host.dealingWaitsFor.join() === "2", "둘째만 기다림");
  release();
  await starting;
  expect(host.dealingWaitsFor).toEqual([]);
});

it("섞은 덱을 받지 못해 제 차례를 하지 못하는 친구를 기다린다", async () => {
  const { room } = await dealing(SEEDED_TABLES[0] as SeededTable);
  expect(room.host.dealingWaitsFor).toEqual([1]);
});
