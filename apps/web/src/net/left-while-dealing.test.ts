// @vitest-environment node
// 첫 판을 섞고 나누는 동안 한 명이 나가거나 내보내져도, 남은 참가자는 게임을 접을 줄 모르는 예전 화면의 방장을 짚지
// 않는다(지금 방장은 접는다: fold-start.test.ts)
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  type DealingTable,
  losesFirstDeck,
  SEEDED_TABLES,
  type SeededTable,
  shufflingAt,
} from "./dealing-room-fixture";
import { resultOf } from "./fold-start-fixture";
import type { FoldedNotice, Missing } from "./folded-start";
import type { HostMessage } from "./protocol";
import { reloadTrickGuest, type TrickRoom } from "./trick-room-fixture";

const [minhwatu, onecard] = SEEDED_TABLES as [SeededTable, SeededTable];

const LEAVES = {
  나가도: ({ guests }: TrickRoom) => guests[1]?.leave(),
  내보내져도: ({ host }: TrickRoom) => host.kick(2),
};

/** 첫째 참가자가 방장에게 놓친 것을 다시 받는 길 */
const RETURNS = {
  "이어진 채 다시 청해": ({ clock }: TrickRoom) => clock.advance(KEY_ASK_MS),
  "끊겼다 이어져": async ({ net, host }: TrickRoom) => {
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    net.reconnect("g0");
  },
};

/** 게임을 접지 않고 대기실만 알리는 예전 화면의 방장 */
const neverFolds = (host: TrickRoom["host"]) => {
  const old = host as unknown as {
    fold(notice: FoldedNotice, missing?: Missing): void;
    vacate(seat: number): void;
    broadcastLobby(): void;
  };
  old.fold = (_, missing) => {
    for (const { seat } of missing?.friends ?? []) old.vacate(seat);
    old.broadcastLobby();
  };
};

/** 첫째 참가자가 둘째 참가자의 덱을 받지 못해 방장이 기다리는데, 둘째 참가자의 자리가 빈다 */
async function leavesWhileDealing(
  table: DealingTable,
  leave: keyof typeof LEAVES,
  start: (host: TrickRoom["host"]) => Promise<unknown> = (host) => host.start(),
  ready: (room: TrickRoom) => Promise<void> = async () => {},
): Promise<TrickRoom> {
  const room = await table.open(2);
  await ready(room);
  neverFolds(room.host);
  const lost = losesFirstDeck(room);
  void resultOf(start(room.host));
  await until(
    () => lost() && shufflingAt(room, table.deal) === 1,
    "첫째 참가자를 기다림",
  );
  LEAVES[leave](room);
  await until(() => room.host.lobby().seats[2]?.kind === "bot", "자리가 빔");
  return room;
}

/** 첫째 참가자가 놓친 덱을 받아 제 몫을 섞었다 */
const catchesUp = (room: TrickRoom, { deal }: DealingTable) =>
  until(() => shufflingAt(room, deal) !== 1, "첫째 참가자가 섞음");

it.each([
  { table: minhwatu, leave: "나가도", back: "이어진 채 다시 청해" },
  { table: minhwatu, leave: "내보내져도", back: "끊겼다 이어져" },
  { table: onecard, leave: "나가도", back: "끊겼다 이어져" },
  { table: onecard, leave: "내보내져도", back: "이어진 채 다시 청해" },
] as const)(
  "$table.name: 둘째 참가자가 $leave 첫째 참가자가 $back 놓친 덱을 받고, 방장을 짚지 않는다",
  async ({ table, leave, back }) => {
    const room = await leavesWhileDealing(table, leave);
    await RETURNS[back](room);
    await catchesUp(room, table);
    expect(room.incidents).toEqual([]);
  },
);

it("한 판 더의 첫 판을 나누는 동안 한 명이 나가도 방장을 짚지 않는다", async () => {
  const room = await leavesWhileDealing(
    minhwatu,
    "나가도",
    (host) => host.rematch(),
    async ({ host, guests }) => {
      await host.start();
      await until(() => guests.every((g) => g.match !== null), "첫 화면");
      host.abandon();
    },
  );
  room.clock.advance(KEY_ASK_MS);
  await catchesUp(room, minhwatu);
  expect(room.incidents).toEqual([]);
});

it("한 명이 나간 뒤 새로고침한 참가자도 나간 사람의 값까지 받아 방장을 짚지 않는다", async () => {
  const room = await leavesWhileDealing(minhwatu, "나가도");
  reloadTrickGuest(minhwatu as never, room);
  await catchesUp(room, minhwatu);
  expect(room.incidents).toEqual([]);
});

it("나간 사람의 값을 빼고 다시 보내는 예전 화면의 방장도 짚지 않는다", async () => {
  const room = await leavesWhileDealing(minhwatu, "나가도");
  const { transport } = room.host;
  const send = transport.send.bind(transport);
  let told = 0;
  transport.send = (message, to) => {
    const seed = message as HostMessage;
    if (seed.t !== "seed") return send(message, to);
    told += 1;
    send({ ...seed, reveals: seed.reveals.filter((r) => r.seat !== 2) }, to);
  };
  room.clock.advance(KEY_ASK_MS);
  await catchesUp(room, minhwatu);
  expect([told, room.incidents]).toEqual([1, []]);
});

it("나간 참가자는 놓친 것을 다시 청하지 않는다", async () => {
  const room = await leavesWhileDealing(minhwatu, "나가도");
  const asks = vi.spyOn(
    room.guests[1] as unknown as { sendJoin(): Promise<void> },
    "sendJoin",
  );
  room.clock.advance(KEY_ASK_MS * 3);
  expect(asks).toHaveBeenCalledTimes(0);
});
