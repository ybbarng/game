// @vitest-environment node
// 암호화방: 방장이 모르는 사이 참가자와의 연결이 끊겼다 이어졌다. 그사이 방장이 낸 카드의 열쇠와 더미 요청도 다시 받는다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

interface View {
  turn: number;
  decision: unknown;
}

it.each([
  ["참가자만 끊김을 알아챘다", "self"],
  ["둘 다 모르고 연결만 바뀌었다", "none"],
] as const)(
  "%s: 방장이 낸 카드를 다시 받아 내 차례가 오고, 정직한 방장을 짚지 않는다",
  async (_name, noticed) => {
    const { net, host, guests, incidents } = await setupHwatu({
      kit: minhwatuRoomKit,
      rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
      guests: 1,
      bot: minhwatuBeginnerBot,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const guest = guests[0] as AnyGuest;
    await host.start();
    const { match } = host;
    if (!match) throw new Error("시작하지 않았다");
    const mine = () => match.current() as View;
    const theirs = () => guest.match?.current() as View | undefined;
    await playHwatu({
      host,
      guests,
      bot: minhwatuBeginnerBot,
      incidents,
      skipHost: true,
      done: () => mine().turn === 0 && mine().decision !== null,
    });
    await until(() => theirs()?.turn === 0, "참가자 화면에 방장 차례");

    net.disconnect("g0", noticed);
    match.submit(
      minhwatuBeginnerBot.decide(mine() as never, { seed: 1 } as never),
    );
    // 카드 열쇠와 더미 요청까지 보냈지만 하나도 닿지 않았다
    const table = host.fair as unknown as {
      coordinator: { ctxOf(round: number): { requests: unknown[] } };
      device: { idle(): Promise<void> };
    };
    await until(
      () => table.coordinator.ctxOf(1).requests.length > 0,
      "더미 요청",
    );
    await table.device.idle();
    net.reconnect("g0");

    await until(
      () => theirs()?.turn === 1 && theirs()?.decision != null,
      "참가자 차례",
      5_000,
    );
    expect(incidents).toEqual([]);
  },
);
