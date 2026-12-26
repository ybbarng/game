// @vitest-environment node
// 게임을 하다 새로고침한 참가자가 방에 다시 들어가지 못했을 때 듣는 결과
import { describe, expect, it } from "vitest";

import { HOST_LEFT_UNREAD } from "./audit-text";
import { resultOf } from "./fold-start-fixture";
import {
  type AuditAbout,
  type FairSaved,
  type GuestRoom,
  OTHER_GAME_ROOM,
  START_UNHEARD,
  UNSEEN,
} from "./guest-room";
import type { HostRoom } from "./host-room";
import type { HostMessage } from "./protocol";
import type { StartFacts } from "./start-facts";
import {
  openRoom as openStartRoom,
  type StartRoom,
  until,
} from "./start-room-fixture";

/** 탭마다 저장된 시작(`seat` 알림을 받은 때의 것). undefined면 남기지 못했다 */
const saved = new Map<GuestRoom, StartFacts | null | undefined>();

/** 이 참가자가 들은 것을 차례대로 적고, 탭처럼 시작을 저장한다 */
function hear(guest: GuestRoom, facts?: StartFacts | null) {
  const heard: unknown[] = [];
  const about: AuditAbout[] = [];
  saved.set(guest, facts);
  guest.on("seat", () => saved.set(guest, structuredClone(guest.keptStart)));
  guest.on("audit", (result, _, of) => {
    heard.push(result);
    about.push(of);
  });
  guest.on("full", () => heard.push("자리 없음"));
  guest.on("kicked", () => heard.push("내보냄"));
  return { heard, about };
}

async function openRoom(options: Parameters<typeof openStartRoom>[0] = {}) {
  const room = await openStartRoom(options);
  const { heard } = hear(room.a, null);
  return Object.assign(room, { heard });
}

let tabs = 0;
/** 이 탭이 새로고침해 다시 청한다. `facts`는 탭에 남은 시작이고, "lost"면 남아 있지 않다 */
function reload(
  room: StartRoom,
  from: GuestRoom,
  facts: StartFacts | null | undefined | "lost" = saved.get(from),
) {
  const { token, secret } = from;
  from.transport.leave();
  const kept = facts === "lost" ? undefined : facts;
  const guest = room.sit(`refused-${++tabs}`, {
    token,
    secret,
    ...(kept !== undefined ? { startFacts: kept } : {}),
  });
  return { guest, ...hear(guest, kept) };
}

/** 새로고침해 자리가 없다는 말을 들을 때까지 */
async function refused(room: StartRoom, from: GuestRoom) {
  const tab = reload(room, from);
  await until(() => tab.heard.includes("자리 없음"));
  return tab;
}

/** 방장이 철수의 자리를 모른다. 돌려주는 함수를 부르면 다시 안다 */
function forget(host: HostRoom, kicked = false): () => void {
  const inner = host as unknown as {
    guests: Map<number, { token: string }>;
    kickedTokens: Set<string>;
  };
  const before = [...inner.guests];
  inner.guests.clear();
  if (kicked) inner.kickedTokens.add(before[0]?.[1].token ?? "");
  return () => {
    for (const [seat, guest] of before) inner.guests.set(seat, guest);
  };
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
    const { heard, about } = await refused(room, room.a);
    expect(heard).toEqual([{ ok: true, unchecked: UNSEEN }, "자리 없음"]);
    expect(about).toEqual([{ gameNo: 2, refused: true }]);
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
  const { heard } = await refused(room, room.a);
  expect(heard).toEqual([{ ok: false, reason }, "자리 없음"]);
});

describe("앞 게임의 결과를 알린 뒤 다른 게임에서 찾은 문제가 남아 있으면, 시작을 들은 것이 사라져도 그 문제를 알린다", () => {
  const reason = "섞기 증명이 맞지 않아요.";
  const passed = { ok: true } as const;
  const failed = { ok: false, reason: HOST_LEFT_UNREAD } as const;
  it.each([
    { told: passed, savedNo: 2, gameNo: 2 },
    { told: failed, savedNo: 2, gameNo: 2 },
    // 몇 번째 게임의 것인지 모른다
    { told: passed, savedNo: 0, gameNo: null },
    { told: passed, savedNo: undefined, gameNo: null },
  ])("$told, 남긴 번호 $savedNo", async ({ told, savedNo, gameNo }) => {
    const room = await openRoom();
    await room.start();
    const { fairStore } = room.a as unknown as {
      fairStore: { save(saved: FairSaved): void };
    };
    fairStore.save({
      ...(savedNo === undefined ? {} : { gameNo: savedNo }),
      snapshots: {},
      sent: [],
      foundIncident: { seat: 0, reason },
      lastTold: { gameNo: 1, result: told },
    });
    forget(room.host);
    const { heard, about } = reload(room, room.a, "lost");
    await until(() => heard.includes("자리 없음"));
    expect(heard).toEqual([{ ok: false, reason }, "자리 없음"]);
    expect(about).toEqual([{ gameNo, refused: true }]);
  });
});

it("알린 실패가 있고 남긴 문제가 어느 게임의 것인지 모르면, 알린 실패를 그대로 보인다", async () => {
  const room = await openRoom();
  await room.start();
  const failed = { ok: false, reason: HOST_LEFT_UNREAD } as const;
  const { fairStore } = room.a as unknown as {
    fairStore: { save(saved: FairSaved): void };
  };
  fairStore.save({
    snapshots: {},
    sent: [],
    foundIncident: { seat: 0, reason: "섞기 증명이 맞지 않아요." },
    lastTold: { gameNo: 1, result: failed },
  });
  forget(room.host);
  const { heard } = reload(room, room.a, "lost");
  await until(() => heard.includes("자리 없음"));
  expect(heard).toEqual([failed, "자리 없음"]);
});

describe("새로고침할 때마다 처음 알린 결과를 다시 보인다", () => {
  /** 두 번 새로고침해 두 번 모두 거절된다 */
  async function refusedTwice(room: StartRoom, from = room.a) {
    forget(room.host);
    const first = await refused(room, from);
    const second = await refused(room, first.guest);
    return [first.heard[0], second.heard[0]];
  }

  it("확인하지 못한 게임", async () => {
    const room = await openRoom();
    await room.start();
    const unseen = { ok: true, unchecked: UNSEEN };
    expect(await refusedTwice(room)).toEqual([unseen, unseen]);
    expect(room.a.lastTold).toBeNull();
  });

  it("방장이 끝을 공개하지 않고 내보낸 게임", async () => {
    const room = await openRoom();
    await room.start();
    room.host.transport.send({ t: "kicked" } as HostMessage, "a");
    await until(() => room.heard.includes("내보냄"));
    const [failure] = room.heard;
    expect(failure).toMatchObject({ ok: false });
    expect(await refusedTwice(room)).toEqual([failure, failure]);
  });

  it("방장이 끝을 공개하지 않고 나간 게임", async () => {
    const room = await openRoom();
    await room.start();
    room.net.disconnect("host");
    await until(() => {
      room.clock.advance(1_000);
      return room.heard.length > 0;
    });
    const failure = { ok: false, reason: HOST_LEFT_UNREAD };
    expect(room.heard).toEqual([failure]);
    room.net.reconnect("host");
    expect(await refusedTwice(room)).toEqual([failure, failure]);
  });

  it("시작을 듣지 못한 채 끝까지 본 게임", async () => {
    const room = await openRoom();
    await room.start();
    await room.reload("nothing");
    const { heard } = hear(room.a);
    await room.end();
    await until(() => saved.get(room.a)?.over === true);
    const [result] = heard;
    expect(result).toEqual({ ok: true, unchecked: START_UNHEARD });
    // 끝난 화면을 다시 받아도 알린 결과는 그대로다
    const { guest } = reload(room, room.a);
    let onScreen: unknown;
    guest.on("match", () => {
      onScreen ??= guest.lastTold;
    });
    await until(() => guest.match !== null);
    expect(onScreen).toEqual({ gameNo: 1, result });
    expect(await refusedTwice(room, guest)).toEqual([result, result]);
  });
});

it("한 연결에서 거절을 거듭 들으면 결과는 한 번만 알린다", async () => {
  const room = await openRoom();
  await room.start();
  forget(room.host);
  const { heard } = await refused(room, room.a);
  // 방장이 불러 다시 청했지만 그사이 빈자리가 없다
  room.host.transport.send({ t: "comeBack" } as HostMessage);
  await until(() => heard.length > 2);
  expect(heard).toEqual([
    { ok: true, unchecked: UNSEEN },
    "자리 없음",
    "자리 없음",
  ]);
});

describe("알린 뒤 그 게임을 이어서 보면", () => {
  /** 한 번 거절됐다가 다시 들어와 그 게임의 화면을 받는다 */
  async function backInGame(fair = false) {
    const room = await openRoom({ fair });
    await room.start();
    const remember = forget(room.host);
    const { guest } = await refused(room, room.a);
    expect(guest.lastTold).toEqual({
      gameNo: 1,
      result: { ok: true, unchecked: UNSEEN },
    });
    remember();
    const back = reload(room, guest);
    await until(() => back.guest.match !== null);
    return { room, ...back };
  }

  it("알린 것을 잊고 게임 끝의 결과를 알린다", async () => {
    const { room, guest, heard, about } = await backInGame();
    expect(guest.lastTold).toBeNull();
    room.host.abandon();
    await until(() => heard.length > 0);
    expect(heard).toEqual([{ ok: true }]);
    expect(about).toEqual([{ gameNo: 1, refused: false }]);
  });

  it("그 뒤에 찾은 문제는 다음에 거절될 때 알린다", async () => {
    const { room, guest } = await backInGame(true);
    const reason = "섞기 증명이 맞지 않아요.";
    guest.fair?.coordinator.incident({ seat: 0, reason });
    forget(room.host);
    const { heard } = await refused(room, guest);
    expect(heard).toEqual([{ ok: false, reason }, "자리 없음"]);
  });
});

it("알린 실패는 그 게임을 이어서 봐도 바뀌지 않는다", async () => {
  const room = await openRoom();
  await room.start();
  room.host.transport.send({ t: "kicked" } as HostMessage, "a");
  await until(() => room.heard.includes("내보냄"));
  const { guest, heard } = reload(room, room.a);
  await until(() => guest.match !== null);
  room.host.abandon();
  await until(() => heard.length > 0);
  expect(heard).toEqual([room.heard[0]]);
});

it("도중에 끝났다고 알린 게임을 두고 방장이 받지 않으면, 새로고침했어도 실패로 알린다", async () => {
  const room = await openRoom();
  await room.start();
  await room.host.finish();
  await until(() => room.heard.length > 0);
  expect(room.heard).toEqual([{ ok: true, midway: true }]);
  forget(room.host);
  const { heard } = await refused(room, room.a);
  expect(heard).toEqual([
    {
      ok: false,
      reason: "방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.",
    },
    "자리 없음",
  ]);
});

describe("확인할 게임이 없으면 까닭만 듣는다", () => {
  it("대기실에서 새로고침했다", async () => {
    const room = await openRoom();
    forget(room.host, true);
    const { heard } = reload(room, room.a);
    await until(() => heard.includes("내보냄"));
    expect(heard).toEqual(["내보냄"]);
  });

  it("문제없이 끝난 게임의 결과를 듣고 새로고침했다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    await until(() => saved.get(room.a)?.over === true);
    forget(room.host);
    const { heard } = await refused(room, room.a);
    expect(heard).toEqual(["자리 없음"]);
  });

  it("끝까지 본 게임인데 알린 결과가 남아 있지 않다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    await until(() => saved.get(room.a)?.over === true);
    const { fairStore } = room.a as unknown as {
      fairStore: { clear(): void };
    };
    fairStore.clear();
    forget(room.host);
    const { heard } = await refused(room, room.a);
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
