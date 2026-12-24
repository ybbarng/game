// @vitest-environment node
// 방장이 공개한 끝 기록으로 게임이 끝났는지 가리는 것(docs/13-mental-poker.md)
import { intermediateBot } from "@game/mighty-ai";
import { describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import { START_UNHEARD } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import type { HostMessage } from "./protocol";
import { reloadTab } from "./reload-tab";
import {
  openRoom,
  playRound,
  random,
  rules,
  type StartRoom,
  until,
} from "./start-room-fixture";

const ROOMS: [string, boolean][] = [
  ["일반방", false],
  ["암호화방", true],
];

/** 게임이 이어지는 채로 지금까지의 기록을 공개한다 */
function sendRecordNow({ host }: StartRoom): void {
  const inner = host as unknown as {
    auditMessage(match: unknown): HostMessage;
  };
  host.transport.send(inner.auditMessage(host.match) as never);
}

describe("읽을 수 없는 끝 기록", () => {
  it.each([
    ["일반방", false, { log: null }],
    ["일반방", false, { log: [null] }],
    ["일반방", false, { reveals: null }],
    ["일반방", false, { commitments: [null] }],
    ["암호화방", true, { log: null }],
    ["암호화방", true, { log: [null] }],
  ])(
    "%s(암호화 %s)에서 %j인 기록은 검증 실패로 알린다",
    async (_name, fair, broken) => {
      const room = await openRoom({
        fair,
        say: (m) => (m.t === "audit" ? ({ ...m, ...broken } as never) : m),
      });
      await room.start();
      await room.end();
      expect(room.audits).toEqual([
        {
          ok: false,
          reason: expect.stringMatching(/^방장이 공개한 .* 읽을 수 없어요\.$/),
        },
      ]);
    },
  );
});

describe("게임이 끝나지 않은 기록", () => {
  it.each(ROOMS)(
    "%s: 판과 판 사이의 기록은 도중에 끝난 게임으로 알리고, 뒤에 온 화면은 받지 않는다",
    async (_name, fair) => {
      const room = await openRoom({ fair });
      await room.start();
      await playRound(room, "roundEnd");
      await until(() => room.a.match?.current().phase === "roundEnd");
      sendRecordNow(room);
      await until(() => room.audits.length > 0);
      const stopped = room.a.match?.current();
      room.host.abandon();
      await until(() => room.host.isOver());
      await room.host.finish();
      expect(room.audits).toEqual([{ ok: true, midway: true }]);
      expect(stopped).toMatchObject({ phase: "gameOver", decision: null });
      expect(room.a.match?.current()).toEqual(stopped);
    },
  );

  it("그 뒤에 한 판 더를 알리면 앞 게임을 실패로 알리고, 새 게임은 확인하지 못했다고 한다", async () => {
    const room = await openRoom();
    const problems: (string | null)[] = [];
    room.a.on("rematch", (_gameNo, problem) => problems.push(problem));
    await room.start();
    sendRecordNow(room);
    await until(() => room.audits.length > 0);
    room.host.abandon();
    await room.host.rematch();
    await until(() => room.a.match !== null && room.a.gameNo === 2);
    const left = "방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.";
    expect(problems).toEqual([left]);
    room.host.abandon();
    await until(() => room.audits.length === 3);
    expect(room.audits).toEqual([
      { ok: true, midway: true },
      { ok: false, reason: left },
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });
});

describe("끝내기로 끝난 게임", () => {
  it.each(ROOMS)(
    "%s: 끊겼다 돌아온 참가자에게 끝 기록이 마지막 화면보다 먼저 닿아도 문제가 없고, 끝난 화면을 본다",
    async (_name, fair) => {
      const room = await openRoom({ fair });
      await room.start();
      room.net.disconnect("a", "self");
      room.host.abandon();
      await until(() => room.host.isOver());
      room.net.reconnect("a");
      // 방장이 모두에게 보낸 기록이, 이 사람에게 놓친 화면을 다시 보내기 전에 닿는다
      sendRecordNow(room);
      await until(() => room.audits.length > 0);
      expect(room.audits).toEqual([{ ok: true }]);
      // `result`는 방장이 보낸 끝 화면에만 있다. 참가자가 스스로 끝낸 화면이면 다르다
      const { phase, result } = room.host.match?.viewFor(1) ?? {};
      await until(() => room.a.match?.current().phase === phase);
      expect(room.a.match?.current()).toMatchObject({ phase, result });
    },
  );

  it.each(ROOMS)(
    "%s: 방장이 새로고침한 뒤 한 판 더를 해도 두 게임 모두 문제가 없다",
    async (_name, fair) => {
      const store = memoryHostStore();
      const tab = reloadTab(store);
      const room = await openRoom({ fair, store: tab.store });
      await room.start();
      await room.end();
      tab.reload(room.host);
      const host = new HostRoom({
        kit: mightyRoomKit,
        transport: room.net.join("host2"),
        clock: room.clock,
        hostName: "방장",
        rules,
        revealTimeoutMs: 300,
        bot: intermediateBot,
        botLevel: 1,
        testRandom: random.host,
        store,
        ...(fair ? { fair: { group: "r255" as const } } : {}),
        restore: store.load() as NonNullable<ReturnType<typeof store.load>>,
      });
      await until(
        () => host.lobby().seats.find((s) => s.seat === 1)?.connected === true,
      );
      const first = room.a.match;
      await host.rematch();
      await until(() => room.a.match !== null && room.a.match !== first);
      host.abandon();
      await until(() => room.audits.length > 1);
      host.close();
      expect(room.audits).toEqual([{ ok: true }, { ok: true }]);
    },
  );
});
