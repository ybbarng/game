// @vitest-environment node
// 끊긴 사이 방장이 내보낸 친구가 같은 화면에서 돌아오면, 방장이 나간 것으로 보지 않고 내보냈다는 말을 바로 듣는다
import { expect, it } from "vitest";

import { until as untilNamed } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { connected, dealing, holdReveal, resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

const ROOMS = [
  { name: "일반방", fair: false },
  { name: "암호화방", fair: true },
];

/** 이 참가자가 들은 것을 차례대로 */
function hear(guest: GuestRoom): unknown[] {
  const heard: unknown[] = [];
  guest.on("audit", (result) => heard.push(result));
  guest.on("incident", (notice) => heard.push(notice));
  guest.on("full", () => heard.push("자리 없음"));
  guest.on("kicked", () => heard.push("내보냄"));
  guest.on("hostLeft", () => heard.push("방장이 나감"));
  return heard;
}

/** 철수가 끊긴 것을 방장이 안다 */
async function cut({ net, host }: StartRoom) {
  net.disconnect("a");
  await until(() => host.lobby().seats[1]?.connected === false);
}

/** 철수가 돌아와 들은 것. 60초가 지나도 더 들리지 않는다 */
async function returns(room: StartRoom, heard: unknown[], last: string) {
  room.net.reconnect("a");
  await until(() => heard.includes(last));
  room.clock.advance(60_000);
  return heard;
}

/** 이 기기가 느려 첫 화면의 카드를 아직 다 열지 못했다. 돌려주는 함수를 부르면 다 연다 */
function opensSlowly(guest: GuestRoom): () => void {
  const slow = guest as unknown as { deliver(...args: unknown[]): void };
  const deliver = slow.deliver.bind(guest);
  const held: unknown[][] = [];
  slow.deliver = (...args) => held.push(args);
  return () => {
    slow.deliver = deliver;
    for (const args of held) deliver(...args);
  };
}

it.each(ROOMS)(
  "$name: 시작을 들은 뒤 끊긴 친구를 내보냈다",
  async ({ fair }) => {
    const room = await openRoom({ fair });
    const heard = hear(room.a);
    const reveal = holdReveal(room.a);
    const starting = resultOf(room.host.start());
    await until(reveal.sent);
    await cut(room);
    room.host.kick(1);
    await starting;
    expect(await returns(room, heard, "내보냄")).toEqual(["내보냄"]);
  },
);

it("한 판 더의 시작을 들은 뒤 끊긴 친구를 내보냈다", async () => {
  const room = await openRoom();
  await room.start();
  await room.end();
  const heard = hear(room.a);
  const reveal = holdReveal(room.a);
  const again = resultOf(room.host.rematch());
  await until(reveal.sent);
  await cut(room);
  room.host.kick(1);
  await again;
  expect(await returns(room, heard, "내보냄")).toEqual(["내보냄"]);
});

it("앞 게임을 확인한 결과 화면에서 끊긴 친구를 내보냈다", async () => {
  const room = await openRoom();
  await room.start();
  await room.end();
  const heard = hear(room.a);
  await cut(room);
  const again = resultOf(room.host.rematch());
  await until(() => room.host.match === null);
  room.host.kick(1);
  await again;
  expect(await returns(room, heard, "내보냄")).toEqual(["내보냄"]);
});

it.each(ROOMS)(
  "$name: 앞 게임의 끝을 받지 못한 친구를 내보내도, 돌아오면 앞 게임을 확인한 결과부터 듣는다",
  async ({ fair }) => {
    const room = await openRoom({ fair });
    await room.start();
    const heard = hear(room.a);
    await cut(room);
    room.host.abandon();
    const again = resultOf(room.host.rematch());
    await until(() => room.host.match === null);
    room.host.kick(1);
    await again;
    expect(await returns(room, heard, "내보냄")).toEqual([
      { ok: true },
      "내보냄",
    ]);
  },
);

/**
 * 첫 판을 함께 섞는 게임의 첫 화면을 받지 못한 친구가, 내보낸 방에 돌아와 앞 게임을 확인하는 중이다. `finish`를 부르면
 * 확인을 마치고 내보냈다는 말을 들을 때까지 기다린다
 */
async function checkingLast() {
  const room = await (SEEDED_TABLES[0] as SeededTable).open(2);
  const heard = hear(room.guests[0] as GuestRoom);
  const { transport } = room.host as unknown as {
    transport: { send(message: { t?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if (message.t === "snapshot" && to === "g0") room.net.disconnect("g0");
    send(message, to);
  };
  await room.host.start();
  await untilNamed(() => connected(room, 1) === false, "끊김");
  transport.send = send;
  room.host.abandon();
  const again = resultOf(room.host.rematch());
  await untilNamed(() => room.host.match === null, "준비");
  room.host.kick(1);
  await again;
  const opened = opensSlowly(room.guests[0] as GuestRoom);
  let told = false;
  transport.send = (message, to) => {
    if (message.t === "kicked") told = true;
    send(message, to);
  };
  room.net.reconnect("g0");
  await untilNamed(() => told, "내보냈다는 말");
  const finish = async () => {
    opened();
    await untilNamed(() => heard.includes("내보냄"), "까닭");
  };
  return { room, heard, finish };
}

it("첫 판을 함께 섞는 게임의 첫 화면을 받지 못한 친구도, 앞 게임을 확인한 결과부터 듣는다", async () => {
  const { room, heard, finish } = await checkingLast();
  await finish();
  room.clock.advance(60_000);
  expect(heard).toEqual([{ ok: true }, "내보냄"]);
});

it("앞 게임을 확인하는 사이 다시 끊겼어도, 내보냈다는 말을 들은 뒤에는 방장을 기다리지 않는다", async () => {
  const { room, heard, finish } = await checkingLast();
  const states: string[] = [];
  room.guests[0]?.on("connection", (state) => states.push(state));
  room.net.disconnect("g0");
  await untilNamed(() => states.includes("reconnecting"), "다시 끊김");
  await finish();
  room.clock.advance(60_000);
  expect(heard).toEqual([{ ok: true }, "내보냄"]);
});

it("내보낸 뒤 연결이 닫힌 것을 알아도 방장을 기다리지 않는다", async () => {
  const room = await openRoom();
  const heard = hear(room.a);
  room.a.on("connection", (state) => heard.push(state));
  const { leave } = (
    room.net as unknown as {
      peers: Map<string, { leave: ((peerId: string) => void)[] }>;
    }
  ).peers.get("a") as { leave: ((peerId: string) => void)[] };
  room.host.kick(1);
  await until(() => heard.length > 0);
  for (const tell of leave) tell("host");
  room.clock.advance(60_000);
  expect(heard).toEqual(["내보냄"]);
});

it("첫 판을 나누다 끊긴 친구를 내보냈다", async () => {
  const { room, result } = await dealing(SEEDED_TABLES[0] as SeededTable);
  const heard = hear(room.guests[0] as GuestRoom);
  room.net.disconnect("g0");
  await untilNamed(() => connected(room, 1) === false, "끊김");
  room.host.kick(1);
  await result;
  room.net.reconnect("g0");
  await untilNamed(() => heard.length > 0, "까닭");
  room.clock.advance(60_000);
  expect(heard).toEqual(["내보냄"]);
});
