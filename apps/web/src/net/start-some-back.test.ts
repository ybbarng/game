// @vitest-environment node
// 시작을 알린 바로 뒤 친구가 모두 끊긴 방에서, 일부만 돌아오거나 방장이 새로고침한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import {
  answered,
  hideHostTab,
  holdReveal,
  hostLooks,
  hostSeesAnswer,
  playAgain,
  resultOf,
  waitLonger,
} from "./fold-start-fixture";
import type { AuditResult } from "./guest-room";
import { openMighty } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import type { MemoryNetwork } from "./transport";

/** 게임을 시작하다, 시작을 알리는 순간 친구들이 끊긴 방. `result`는 시작한 결과다 */
async function cutAtStart(host: HostRoom, net: MemoryNetwork, ids: string[]) {
  const transport = host.transport as {
    send(message: { t?: string }, to?: string): void;
  };
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (message.t === "started" && !cut) {
      cut = true;
      for (const id of ids) net.disconnect(id);
    }
    send(message, to);
  };
  const result = resultOf(host.start());
  const friends = () => host.lobby().seats.filter((s) => s.kind === "guest");
  await until(() => cut && friends().every((s) => !s.connected), "모두 끊김");
  return { result };
}

it.each(SEEDED_TABLES)(
  "$name: 한 명만 돌아오면 그 친구와 시작한다",
  async ({ open }) => {
    const room = await open(2);
    const { result } = await cutAtStart(room.host, room.net, ["g0", "g1"]);
    await waitLonger(room.clock);
    room.net.reconnect("g1");
    await hostSeesAnswer(room, 2);
    expect(room.host.match).toBeNull();
    room.clock.advance(9_000);
    expect(await result).toBe("시작");
    expect(room.host.lobby().seats.map((s) => s.kind)).toEqual([
      "host",
      "bot",
      "guest",
    ]);
    expect(await playAgain(room, 1)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  },
);

/** 이어진 두 친구의 비밀 값이 모두 늦다가 한 명의 것만 닿은 방. `late`는 나머지 한 명이다 */
async function oneAnswersLate() {
  const [table] = SEEDED_TABLES as [SeededTable];
  const room = await table.open(2);
  const [late, first] = room.guests.map((g) => holdReveal(g as never)) as [
    ReturnType<typeof holdReveal>,
    ReturnType<typeof holdReveal>,
  ];
  const result = resultOf(room.host.start());
  await until(() => late.sent() && first.sent(), "둘 다 늦음");
  await waitLonger(room.clock);
  first.send();
  await hostSeesAnswer(room, 2);
  const kinds = () => room.host.lobby().seats.map((s) => s.kind);
  return { room, late, result, kinds };
}

it("둘 다 답이 없다가 한 명이 답하면, 조금 더 늦은 친구도 기다려 함께 시작한다", async () => {
  const { late, result, kinds } = await oneAnswersLate();
  late.send();
  expect(await result).toBe("시작");
  expect(kinds()).toEqual(["host", "guest", "guest"]);
});

it("둘 다 답이 없다가 한 명만 답하면, 그때부터 정한 시간이 지난 뒤 그 친구와 시작한다", async () => {
  const { room, result, kinds } = await oneAnswersLate();
  // 이 방이 기다리는 시간은 0.5초다
  room.clock.advance(500);
  await hostLooks(room.clock);
  expect(kinds()).toEqual(["host", "guest", "guest"]);
  room.clock.advance(1);
  expect(await result).toBe("시작");
  expect(kinds()).toEqual(["host", "bot", "guest"]);
});

it("방장 탭이 숨어 있던 사이 둘 다 돌아오면, 비밀 값이 늦은 친구도 기다린다", async () => {
  const [table] = SEEDED_TABLES as [SeededTable];
  const room = await table.open(2);
  const { result } = await cutAtStart(room.host, room.net, ["g0", "g1"]);
  await waitLonger(room.clock);
  const showTab = await hideHostTab();
  const late = holdReveal(room.guests[0] as never);
  for (const id of ["g0", "g1"]) room.net.reconnect(id);
  await until(
    () => answered(room.host, 2) && late.sent(),
    "둘 다 돌아와 한 명만 답함",
  );
  room.clock.advance(9_000);
  showTab();
  late.send();
  expect(await result).toBe("시작");
  expect(room.host.lobby().seats.map((s) => s.kind)).toEqual([
    "host",
    "guest",
    "guest",
  ]);
});

it.each([
  { name: "일반방", fair: false },
  { name: "암호화방", fair: true },
])(
  "$name: 기다리던 방장이 새로고침해도 친구가 돌아오면 함께 시작한다",
  async ({ fair }) => {
    const room = await openMighty(fair);
    const audits: AuditResult[] = [];
    room.guest.on("audit", (result) => audits.push(result));
    const { net } = room as unknown as { net: MemoryNetwork };
    await cutAtStart(room.host, net, ["g0"]);
    const host = await room.reloadHost();
    const starting = resultOf(host.start());
    net.reconnect("g0");
    expect(await starting).toBe("시작");
    expect(host.lobby().seats[1]?.kind).toBe("guest");
    await until(() => room.guest.match !== null, "첫 화면");
    host.abandon();
    await until(() => audits.length > 0, "검증");
    expect(audits).toEqual([{ ok: true }]);
  },
);
