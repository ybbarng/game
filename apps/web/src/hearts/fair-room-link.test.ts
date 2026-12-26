// @vitest-environment node
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { expect, it } from "vitest";

import { MemoryNetwork } from "@/net/transport";

import { playUntil, setup, until } from "./fair-room-fixture";

interface Seat {
  match: { current(): unknown; submit(action: never): unknown } | null;
}
type Link = (net: MemoryNetwork) => void;
const viewOf = (room: Seat) => room.match?.current() as PlayerView | undefined;

/** 넘길 석 장을 고른 참가자(`g1`)의 연결이 카드를 넘기는 사이 끊겼다가 다시 이어진다 */
it.each([
  [
    "다른 참가자와만",
    (net: MemoryNetwork) => {
      net.keepUnlinked("g0", "g1");
      net.noticeUnlinked("g0", "g1");
    },
    (net: MemoryNetwork) => net.link("g0", "g1"),
  ],
  [
    "방장과만",
    (net: MemoryNetwork) => {
      net.keepUnlinked("host", "g1");
      net.noticeUnlinked("host", "g1");
    },
    (net: MemoryNetwork) => net.link("host", "g1"),
  ],
  [
    "모두와",
    (net: MemoryNetwork) => net.disconnect("g1"),
    (net: MemoryNetwork) => net.reconnect("g1"),
  ],
  [
    "여러 인증서를 쓰는 화면이 모두와",
    (net: MemoryNetwork) => net.disconnect("g1"),
    (net: MemoryNetwork) => {
      net.certificates.set("g1", "g1-next");
      net.reconnect("g1");
    },
    ["g1"],
  ],
] as [string, Link, Link, string[]?][])(
  "카드를 넘기는 사이 %s 끊겼다 이어져도 첫 턴이 끝나고, 아무도 의심받지 않는다",
  async (_name, cut, back, many = []) => {
    const net = new MemoryNetwork();
    for (const id of many) net.manyCertificates.add(id);
    const room = await setup(
      2,
      undefined,
      undefined,
      undefined,
      undefined,
      net,
    );
    const { host, guests, incidents } = room;
    await host.start();
    const [g0, g1] = guests as unknown as [Seat, Seat];
    const seats = [host as unknown as Seat, g0, g1];
    await until(() => seats.every((s) => viewOf(s)?.hand.length === 13));
    const pass = (seat: Seat) =>
      seat.match?.submit(
        heartsNormalBot.decide(viewOf(seat) as PlayerView, {
          seed: 9,
        }) as never,
      );
    const passed = (seat: number) =>
      host.match?.actionLog().some((entry) => entry.seat === seat) === true;
    pass(g1);
    await until(() => passed(2));
    cut(net);
    pass(seats[0] as Seat);
    pass(g0);
    // 참가자 둘 사이만 끊겼으면 끊긴 채 기록에 든다. 방장이 끊김을 알면 다시 이어질 때까지 줄에서 기다린다.
    const last = JSON.parse(guests[0]?.match?.sent.at(-1) ?? "null") as never;
    await until(() => passed(1) || host.match?.isPreparing(1, last) === true);
    back(net);
    const done = () => viewOf(seats[0] as Seat)?.tricks.length ?? 0;
    await playUntil(
      host as never,
      guests as never,
      () => done() > 0,
      incidents,
    );
    expect(incidents).toEqual([]);
    expect(done()).toBe(1);
  },
);
