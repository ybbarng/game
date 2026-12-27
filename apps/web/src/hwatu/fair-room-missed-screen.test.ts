// @vitest-environment node
// 다시 이어진 참가자가 지난 더미 요청을 지금 화면과 견주는지
import type { HwatuGuestSeat } from "@game/fair-play";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import type { FairLog } from "@/net/fair-log";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { tagFair } from "@/net/protocol";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

interface Wire {
  t?: string;
  k?: string;
  resync?: boolean;
  keys?: [number, string][];
}

type Seat = HwatuGuestSeat<never, never, never, never, never>;

it("지난 더미 요청은 지금 화면이 올 때까지 열쇠를 내지 않고, 카드를 내기 전에 연 것이면 방장을 짚는다", async () => {
  const room = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = room.guests[0] as AnyGuest;
  const host = room.host as unknown as {
    fpLog: FairLog;
    gameNo: number;
    transport: {
      send(message: Wire, to?: string): void;
      onMessage(handler: (message: unknown) => void): void;
    };
  };
  await room.host.start();
  await playHwatu({
    ...room,
    bot: minhwatuBeginnerBot,
    done: () =>
      (guest.match?.current() as { turn?: number } | undefined)?.turn === 1,
  });
  const seat = guest.fair as unknown as Seat;
  const ctx = seat.coordinator.ctxOf(1);
  if (!ctx) throw new Error("판이 없다");
  const slot = ctx.layout.deck[ctx.deckNext] as number;
  const given: Wire[] = [];
  host.transport.onMessage((m) => {
    const message = m as Wire;
    if (message.k === "keys" && message.keys?.some(([s]) => s === slot))
      given.push(message);
  });
  const send = host.transport.send.bind(host.transport);
  let showNow: (() => void) | null = null;
  host.transport.send = (message, to) => {
    if (message.t === "snapshot" && message.resync)
      showNow = () => send(message, to);
    else send(message, to);
  };

  room.net.disconnect("g0");
  host.fpLog.keep(
    0,
    tagFair(
      { t: "fp", k: "deck", deal: ctx.dealId, slot, to: -1 },
      host.gameNo,
    ),
  );
  room.net.reconnect("g0");
  await until(() => showNow !== null, "지난 요청을 다시 보냄");
  // 뒤따라 보낸 채팅이 닿았으면 지난 요청도 닿았다
  let heard = false;
  guest.on("chat", () => {
    heard = true;
  });
  room.host.chat("안녕하세요.");
  await until(() => heard, "채팅");
  await seat.device.idle();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(room.incidents).toEqual([]);
  expect(given).toEqual([]);

  (showNow as (() => void) | null)?.();
  await until(() => room.incidents.some((i) => i.own), "참가자 알림");
  expect(room.incidents.filter((i) => i.own)).toMatchObject([
    {
      seat: 0,
      reason:
        "방장이 차례인 사람이 카드를 내기 전에 더미를 열라고 했어요(미리 보기).",
    },
  ]);
  expect(given).toEqual([]);
});
