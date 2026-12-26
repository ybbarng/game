// @vitest-environment node
/** 한 사람만 볼 카드와 화면은, 다시 이어진 사람이 자리 토큰을 증명한 뒤에 그 사람에게 보낸다 */
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import { setup } from "@/hearts/fair-room-fixture";

import { openRoom, until } from "./start-room-fixture";

/** 카드를 넘기는 하트 암호화방. 참가자의 연결이 바뀌고, 입장 요청은 `prove`를 부를 때 닿는다 */
async function passingRoom() {
  const { net, host, guests, incidents } = await setup(1);
  const guest = guests[0] as NonNullable<(typeof guests)[0]>;
  const view = (room: typeof host | typeof guest) =>
    room.match?.current() as unknown as PlayerView | undefined;
  await host.start();
  await until(() => [host, guest].every((r) => view(r)?.hand.length === 13));

  const wire = guest.transport as unknown as {
    send(m: unknown, to?: string): void;
    onMessage(h: (m: unknown) => void): void;
  };
  const send = wire.send.bind(wire);
  const joins: (() => void)[] = [];
  let hold = false;
  wire.send = (m, to) => {
    if (hold && (m as { t?: string }).t === "join")
      joins.push(() => send(m, to));
    else send(m, to);
  };
  const handovers: unknown[] = [];
  wire.onMessage((m) => {
    if ((m as { k?: string }).k === "handover") handovers.push(m);
  });
  const match = host.match as NonNullable<typeof host.match>;
  return {
    host,
    guest,
    view,
    handovers,
    incidents,
    pass: (room: typeof host | typeof guest) =>
      room.match?.submit(
        heartsNormalBot.decide(view(room) as PlayerView, { seed: 9 }) as never,
      ),
    /** 참가자가 넘긴 횟수 */
    passed: () => match.actionLog().filter((e) => e.seat === 1).length,
    idle: () =>
      (
        host.fair as unknown as { device: { idle(): Promise<void> } }
      ).device.idle(),
    async relink() {
      hold = true;
      net.disconnect("g0", "none");
      net.reconnect("g0");
      await until(() => joins.length > 0);
    },
    prove() {
      hold = false;
      for (const join of joins) join();
    },
  };
}

it("넘긴 카드를 여는 값은 증명한 뒤에 받고, 넘기기는 한 번만 들어간다", async () => {
  const room = await passingRoom();
  const { host, guest, view, handovers } = room;
  room.pass(guest);
  await until(() => room.passed() === 1);
  await room.relink();
  room.pass(host);
  await until(() => view(host)?.phase === "play");
  await room.idle();
  expect(handovers).toEqual([]);

  room.prove();
  await until(() => view(guest)?.phase === "play");
  expect([...(view(guest)?.received ?? [])].sort()).toEqual(
    [...(view(host)?.myPass ?? [])].sort(),
  );
  expect(room.passed()).toBe(1);
  expect(room.incidents).toEqual([]);
});

it("일반방에서 그 자리의 화면은 증명한 뒤에 보낸다", async () => {
  const { host, net, start } = await openRoom();
  await start();
  const match = host.match as NonNullable<typeof host.match>;
  // 방장 차례까지 간다.
  await until(() => match.current().decision !== null);
  const got: string[] = [];
  const wire = net.join("a");
  wire.onMessage((m, from) => {
    if (from === "host") got.push((m as { t: string }).t);
  });
  await until(() => got.includes("lobby"));
  const sent: string[] = [];
  match.subscribeSeat(1, () => sent.push("snapshot"));
  match.submit(heuristicBot.decide(match.current(), { seed: 1 }));
  await until(() => sent.length > 0);
  // 화면보다 나중에 보낸 소식이 닿았으면 화면도 닿았을 때다.
  const lobbies = got.filter((t) => t === "lobby").length;
  (host as unknown as { broadcastLobby(): void }).broadcastLobby();
  await until(() => got.filter((t) => t === "lobby").length > lobbies);
  expect(got).not.toContain("snapshot");
});
