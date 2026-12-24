// @vitest-environment node
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { HostMessage } from "@/net/protocol";

import { setupHwatu, until } from "./fair-room-fixture";

const openTable = () =>
  setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, rounds: 2 },
    guests: 2,
    bot: minhwatuIntermediateBot,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });

describe("화투 암호화방: 시작하는 중에 자리가 비면 남은 사람끼리 첫 판을 섞는다", () => {
  it("시작을 듣자마자 끊겨 돌아오지 않은 사람", async () => {
    const { net, clock, host, guests, audits, incidents } = await openTable();
    const send = host.transport.send.bind(host.transport);
    host.transport.send = (message, to) => {
      if ((message as HostMessage).t === "started") net.disconnect("g1");
      send(message, to);
    };
    void host.start();
    await until(() => {
      clock.advance(100);
      return guests[0]?.match != null;
    }, "첫 화면");
    expect(host.lobby().seats[2]?.kind).toBe("bot");
    host.abandon();
    await until(() => audits.length > 0, "검증");
    expect([audits, incidents]).toEqual([[{ ok: true }], []]);
  });

  it("한 판 더에서 새 약속을 내지 못한 사람", async () => {
    const { net, clock, host, guests, audits, incidents } = await openTable();
    await host.start();
    await until(() => guests.every((g) => g.match !== null), "첫 화면");
    host.abandon();
    await until(() => audits.length === 2, "첫 게임 검증");
    net.disconnect("g1");
    await until(() => host.lobby().seats[2]?.connected === false, "끊김");
    void host.rematch();
    await until(() => host.gameNo === 2, "새 게임");
    await until(() => {
      clock.advance(1_000);
      return guests[0]?.gameNo === 2 && guests[0]?.match != null;
    }, "새 게임 첫 화면");
    host.abandon();
    await until(() => audits.length > 2, "새 게임 검증");
    expect([audits.slice(2), incidents]).toEqual([[{ ok: true }], []]);
  });
});
