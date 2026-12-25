// @vitest-environment node
// 시작을 알린 바로 뒤 친구가 모두 끊긴 방에서, 일부만 돌아오거나 방장이 새로고침한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import {
  hideHostTab,
  holdReveal,
  hostLooks,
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

const answered = (host: HostRoom, seat: number) =>
  (
    host as unknown as { guests: Map<number, { secret: string | null }> }
  ).guests.get(seat)?.secret != null;

it.each(SEEDED_TABLES)(
  "$name: 한 명만 돌아오면 그 친구와 시작한다",
  async ({ open }) => {
    const room = await open(2);
    const { result } = await cutAtStart(room.host, room.net, ["g0", "g1"]);
    await waitLonger(room.clock);
    room.net.reconnect("g1");
    await until(() => answered(room.host, 2), "돌아온 친구의 비밀 값");
    await hostLooks(room.clock);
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
