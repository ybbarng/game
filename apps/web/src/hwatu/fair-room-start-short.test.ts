// @vitest-environment node
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { resultOf } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { HostMessage } from "@/net/protocol";

import { playHwatu, setupHwatu, until } from "./fair-room-fixture";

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
  /** 둘째 참가자가 시작을 듣자마자 끊겨, 그 자리를 컴퓨터가 맡은 게임 */
  const startShort = async () => {
    const room = await openTable();
    const { net, clock, host, guests } = room;
    const send = host.transport.send.bind(host.transport);
    host.transport.send = (message, to) => {
      if ((message as HostMessage).t === "started") net.disconnect("g1");
      send(message, to);
    };
    void resultOf(host.start());
    await until(() => {
      clock.advance(100);
      return guests[0]?.match != null;
    }, "첫 화면");
    expect(host.lobby().seats[2]?.kind).toBe("bot");
    return room;
  };

  it("시작을 듣자마자 끊겨 돌아오지 않은 사람", async () => {
    const { host, audits, incidents } = await startShort();
    host.abandon();
    await until(() => audits.length > 0, "검증");
    expect([audits, incidents]).toEqual([[{ ok: true }], []]);
  });

  it("그렇게 시작한 게임도 한 판을 마치고 다음 판에서 그만두면 통과한다", async () => {
    const { clock, host, guests, audits, incidents } = await startShort();
    const view = () =>
      guests[0]?.match?.current() as
        | { roundNumber: number; decision: unknown; totals: number[] }
        | undefined;
    await playHwatu({
      host,
      guests,
      bot: minhwatuIntermediateBot,
      incidents,
      done: () => view()?.roundNumber === 2 && !!view()?.decision,
      tick: () => clock.advance(50),
    });
    // 첫 판의 점수가 쌓였다
    expect(view()?.totals.some((total) => total !== 0)).toBe(true);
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
    void resultOf(host.rematch());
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
