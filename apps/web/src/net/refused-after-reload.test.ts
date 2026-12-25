// @vitest-environment node
// 게임을 하다 새로고침한 참가자가 방에 다시 들어가지 못했을 때 듣는 결과
import { describe, expect, it } from "vitest";

import { resultOf } from "./fold-start-fixture";
import {
  type GuestRoom,
  OTHER_GAME_ROOM,
  START_UNHEARD,
  UNSEEN,
} from "./guest-room";
import type { HostRoom } from "./host-room";
import type { StartFacts } from "./start-facts";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

/** 이 참가자가 들은 것을 차례대로 */
function hear(guest: GuestRoom): unknown[] {
  const heard: unknown[] = [];
  guest.on("audit", (result) => heard.push(result));
  guest.on("full", () => heard.push("자리 없음"));
  guest.on("kicked", () => heard.push("내보냄"));
  return heard;
}

let tabs = 0;
/** 이 탭이 새로고침해 다시 청한다. `facts`는 탭에 남은 시작이고, "lost"면 남아 있지 않다 */
function reload(
  room: StartRoom,
  from: GuestRoom,
  facts: StartFacts | null | undefined | "lost" = from.keptStart,
) {
  const { token, secret } = from;
  from.transport.leave();
  const guest = room.sit(`refused-${++tabs}`, {
    token,
    secret,
    ...(facts !== undefined && facts !== "lost" ? { startFacts: facts } : {}),
  });
  return { guest, heard: hear(guest) };
}

/** 방장이 철수의 자리를 모른다 */
function forget(host: HostRoom, kicked = false) {
  const inner = host as unknown as {
    guests: Map<number, { token: string }>;
    kickedTokens: Set<string>;
  };
  const token = inner.guests.get(1)?.token ?? "";
  inner.guests.clear();
  if (kicked) inner.kickedTokens.add(token);
}

describe("끝을 보지 못한 게임이 있으면 확인하지 못했다고 알린다", () => {
  it.each([
    ["자리가 없으면", false, "자리 없음"],
    ["내보냈으면", true, "내보냄"],
  ])("%s", async (_, kicked, last) => {
    const room = await openRoom();
    await room.start();
    forget(room.host, kicked);
    const { heard } = reload(room, room.a);
    await until(() => heard.includes(last));
    expect(heard).toEqual([{ ok: true, unchecked: UNSEEN }, last]);
  });

  it("다른 게임의 방이 되어 있으면", async () => {
    const room = await openRoom();
    await room.start();
    const { guest, heard } = reload(room, room.a);
    guest.on("rejected", (why) => heard.push(why));
    const lobby = room.host.lobby.bind(room.host);
    Object.assign(room.host, { lobby: () => ({ ...lobby(), game: "hearts" }) });
    await until(() => heard.includes(OTHER_GAME_ROOM));
    expect(heard).toEqual([{ ok: true, unchecked: UNSEEN }, OTHER_GAME_ROOM]);
  });

  it("둘째 게임이면 그 게임의 결과로 알린다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    await room.host.rematch();
    await until(() => room.a.match !== null && room.a.gameNo === 2);
    forget(room.host);
    const { guest, heard } = reload(room, room.a);
    await until(() => heard.includes("자리 없음"));
    expect(heard).toEqual([{ ok: true, unchecked: UNSEEN }, "자리 없음"]);
    expect(guest.gameNo).toBe(2);
  });

  it("한 번 알렸으면 또 새로고침해도 다시 알리지 않는다", async () => {
    const room = await openRoom();
    await room.start();
    forget(room.host);
    const first = reload(room, room.a);
    await until(() => first.heard.includes("자리 없음"));
    const second = reload(room, first.guest);
    await until(() => second.heard.includes("자리 없음"));
    expect(second.heard).toEqual(["자리 없음"]);
  });

  it("시작을 들은 것이 남아 있지 않으면 확인하지 못한 게임이 있을 수 있다고 알린다", async () => {
    const room = await openRoom();
    await room.start();
    forget(room.host);
    const { heard } = reload(room, room.a, "lost");
    await until(() => heard.includes("자리 없음"));
    expect(heard).toEqual([
      { ok: true, unchecked: START_UNHEARD },
      "자리 없음",
    ]);
  });
});

it("새로고침하기 전에 찾은 문제가 있으면 그 문제를 알린다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  const reason = "섞기 증명이 맞지 않아요.";
  room.a.fair?.coordinator.incident({ seat: 0, reason });
  forget(room.host);
  const { heard } = reload(room, room.a);
  await until(() => heard.includes("자리 없음"));
  expect(heard).toEqual([{ ok: false, reason }, "자리 없음"]);
});

describe("확인할 게임이 없으면 까닭만 듣는다", () => {
  it("대기실에서 새로고침했다", async () => {
    const room = await openRoom();
    forget(room.host, true);
    const { heard } = reload(room, room.a);
    await until(() => heard.includes("내보냄"));
    expect(heard).toEqual(["내보냄"]);
  });

  it("끝난 게임의 결과를 듣고 새로고침했다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    await until(() => room.a.keptStart?.over === true);
    forget(room.host);
    const { heard } = reload(room, room.a);
    await until(() => heard.includes("자리 없음"));
    expect(heard).toEqual(["자리 없음"]);
  });
});

it("방장이 앞 게임의 끝을 두고 새 게임을 시작했으면, 돌아와 그 결과만 듣는다", async () => {
  const room = await openRoom();
  await room.start();
  const kept = room.a.keptStart;
  room.net.disconnect("a");
  await until(() => room.host.lobby().seats[1]?.connected === false);
  room.host.abandon();
  const again = resultOf(room.host.rematch());
  await until(() => room.host.match === null);
  room.host.kick(1);
  await again;
  const { heard } = reload(room, room.a, kept);
  await until(() => heard.includes("내보냄"));
  expect(heard).toEqual([{ ok: true }, "내보냄"]);
});
