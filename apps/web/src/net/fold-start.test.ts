// @vitest-environment node
// 첫 판을 나누다 한 명이 빠지면 게임을 접고, 남은 사람끼리 새 약속부터 다시 시작한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  MORE_SEEDED_TABLES,
  SEEDED_TABLES,
  type SeededTable,
} from "./dealing-room-fixture";
import { connected, dealing, playAgain } from "./fold-start-fixture";
import { type GuestRoom, START_UNHEARD } from "./guest-room";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

it.each(SEEDED_TABLES)(
  "$name: 나누다 한 명이 나가면 접고, 남은 사람끼리 다시 시작해 끝까지 확인한다",
  async (table) => {
    const { room, result } = await dealing(table);
    const [stays, leaves] = room.guests as [GuestRoom, GuestRoom];
    leaves.leave();
    expect(await result).toBe("손님1이 나가 게임을 시작하지 못했어요.");
    await until(() => stays.foldedNotice !== null, "대기실");
    expect(stays.foldedNotice).toEqual({ why: "left", seat: 2, name: "손님1" });
    expect([room.host.told, stays.lobby?.seats.map((s) => s.kind)]).toEqual([
      false,
      ["host", "guest", "bot"],
    ]);

    expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
    expect([room.incidents, stays.foldedNotice]).toEqual([[], null]);
  },
);

it.each(MORE_SEEDED_TABLES)(
  "$name: 나누다 한 명이 나가면 접는다",
  async (table) => {
    const { room, result } = await dealing(table);
    room.guests[1]?.leave();
    expect(await result).toBe("손님1이 나가 게임을 시작하지 못했어요.");
  },
);

it("나누다 방장이 한 명을 내보내도 접고 다시 시작한다", async () => {
  const { room, result } = await dealing(minhwatu);
  room.host.kick(2);
  expect(await result).toBe("손님1을 내보내 게임을 시작하지 못했어요.");
  room.guests[1]?.leave();
  expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
});

it("끊긴 사람을 기다리다 방장이 방을 닫으면, 60초 뒤에도 방이 다시 남지 않는다", async () => {
  const { room } = await dealing(minhwatu);
  room.net.disconnect("g1");
  await until(() => connected(room, 2) === false, "끊김");
  room.host.close();
  room.clock.advance(60_000);
  // 방은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(room.store.load()).toBeNull();
});

it("방을 닫은 뒤에 방장 기기의 섞기 계산이 끝나도 방이 다시 남지 않는다", async () => {
  const { room } = await dealing(minhwatu);
  const { device } = room.host.fair as unknown as {
    device: { emit(event: "persist"): void };
  };
  room.host.close();
  device.emit("persist");
  // 방은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(room.store.load()).toBeNull();
});

it("화면을 받은 게임은 방장이 접었다고 해도 끝을 숨긴 것으로 본다", async () => {
  const room = await minhwatu.open(1);
  await room.host.start();
  await until(() => room.guests[0]?.match !== null, "첫 화면");
  const { transport } = room.host as unknown as {
    transport: { send(message: unknown): void };
  };
  transport.send({ t: "rematch", gameNo: 2, folded: { why: "left", seat: 2 } });
  await until(() => room.audits.length > 0, "검증");
  expect(room.audits).toEqual([
    {
      ok: false,
      reason: "방장이 판 끝 기록을 공개하지 않고 새 게임을 시작했어요.",
    },
  ]);
});

it("아무도 끊기지 않았는데 접었으면 다음 게임을 확인하지 못했다고 알린다", async () => {
  const { room, result } = await dealing(minhwatu);
  (room.host as unknown as { fold(notice: { why: string }): void }).fold({
    why: "lost",
  });
  await result;
  expect(await playAgain(room, 2)).toEqual([
    { ok: true, unchecked: START_UNHEARD },
    { ok: true, unchecked: START_UNHEARD },
  ]);
});
