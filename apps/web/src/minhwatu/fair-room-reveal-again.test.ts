// @vitest-environment node
// 민화투 암호화방: 고친 방장이 거절과 새로고침을 되풀이해 앞 판에서 낸 카드를 새 판에서 다시 보내게 해도, 새 손패의 열쇠를
// 얻지 못한다(행동에는 카드의 자리 번호만 있다)
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { type MinhwatuView, STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { hostRejects } from "@/net/unopened-round-fixture";

import { minhwatuRoomKit } from "./fair-table";

interface Wire {
  transport: { selfId: string; send(message: unknown, to?: string): void };
}
const wire = (room: unknown) => (room as Wire).transport;

it("둘째 판 첫 카드와 「계속」을 차례로 거절하고 새로고침시켜도 새 손패를 열지 않는다", async () => {
  const { net, host, guests, clock, random, incidents } = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 2 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const [first] = guests;
  if (!first) throw new Error("참가자가 없다");
  /** 이 참가자 기기가 낸 카드라며 열쇠를 공개한 자리(「판:자리」) */
  const shownBy = (guest: AnyGuest): Set<string> => {
    const shown = new Set<string>();
    const line = wire(guest);
    const forward = line.send.bind(line);
    line.send = (message, to) => {
      const m = message as {
        k?: string;
        reason?: string;
        deal?: number;
        keys?: [number, string][];
      };
      if (m.k === "keys" && m.reason === "play")
        for (const [slot] of m.keys ?? []) shown.add(`${m.deal}:${slot}`);
      forward(message, to);
    };
    return shown;
  };
  const before = shownBy(first);
  await host.start();
  const view = () => first.match?.current() as MinhwatuView;
  await playHwatu({
    host,
    guests,
    bot: minhwatuBeginnerBot,
    incidents,
    done: () => view()?.roundNumber === 2 && view().decision?.kind === "play",
  });
  const lies = hostRejects(host, first, "play");
  first.match?.submit(minhwatuBeginnerBot.decide(view(), { seed: 1 }));
  await until(() => !first.match?.awaiting(), "거절");
  expect(lies.count()).toBe(1);

  /** 방장이 기록에서 숨긴 참가자 행동 수. 새로고침할 때마다 하나씩 는다 */
  let hidden = 0;
  const hostWire = wire(host);
  const send = hostWire.send.bind(hostWire);
  hostWire.send = (message, to) => {
    const m = message as { t?: string; mine?: number };
    send(m.t === "snapshot" ? { ...m, mine: Number(m.mine) - hidden } : m, to);
  };
  /** 새로고침한 뒤 공개한 자리 */
  const after: Set<string>[] = [];
  const reload = async (old: AnyGuest, peer: string): Promise<AnyGuest> => {
    hidden++;
    net.disconnect(wire(old).selfId);
    old.leave();
    const fresh: AnyGuest = new GuestRoom({
      kit: minhwatuRoomKit,
      transport: net.join(peer),
      name: "손님0",
      token: old.token,
      secret: old.secret,
      startFacts: old.startFacts,
      fairStore: (old as unknown as { fairStore: never }).fairStore,
      clock,
      testRandom: guestRandom(random.child(peer), 0),
    });
    closeWhenDone(host, [fresh]);
    after.push(shownBy(fresh));
    // 「계속」을 다시 보내면 그것도 거절해 보낸 목록의 끝을 앞 판에서 낸 카드로 만든다
    hostRejects(host, fresh, "continue");
    await until(() => fresh.match !== null, "새로고침한 참가자 화면");
    await until(() => !fresh.match?.awaiting(), "거절");
    await fresh.fair?.device.settled();
    return fresh;
  };
  await reload(await reload(first, "g0-1"), "g0-2");
  // 이미 공개한 자리만 다시 보낸다
  expect(after.map((s) => [...s].sort())).toEqual([
    [...before].sort(),
    [...before].sort(),
  ]);
});
