// @vitest-environment node
/**
 * 암호화방: 방장과 참가자가 모두 새로고침하면, 되살아난 방장이 앞 판에 오간 것까지 모두 다시 보내야 참가자가 앞 판을 확인할 수
 * 있다. 정직한 방장이 짚이지 않는다. 다른 참가자가 고친 메시지를 보냈어도 같다
 */
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import {
  hostOptions,
  playUntil,
  settleDevices,
  setup,
  until,
} from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import type { FairMessage } from "./protocol";
import { reloadTab } from "./reload-tab";
import type { Transport } from "./transport";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";

type Send = Transport["send"];
type Shuffled = Extract<FairMessage, { k: "chain" }>;

/** 마이티 3인, 참가자 하나. `spoil`이 있으면 참가자가 둘이고, 먼저 섞는 첫 참가자가 섞은 덱을 `spoil`대로 보낸다 */
async function openRoom(spoil?: (deck: Shuffled, send: Send) => void) {
  const rules = presetRules("standard3");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(rules, spoil ? 2 : 1, tab.store);
  const { net, guests, clock, random, incidents } = room;
  if (spoil) {
    const { transport } = guests[0] as unknown as { transport: Transport };
    const send = transport.send.bind(transport);
    transport.send = (message, to) => {
      const chain = message as Shuffled;
      if (chain.k === "chain" && chain.stage === "shuffle") spoil(chain, send);
      else send(message, to);
    };
  }
  await room.host.start();
  await until(() => guests.every((g) => g.match != null));
  let { host } = room;
  const last = guests.length - 1;
  const playTo = (done: () => boolean) =>
    playUntil(host, guests, () => done() || incidents.length > 0, true);
  return {
    playTo,
    view: () => host.match?.current(),
    settled: () => settleDevices(host, guests),
    /** 방장이 새로고침한다. 참가자가 이어지는 것은 기다리지 않는다 */
    reloadHost: () => {
      net.disconnect("host");
      tab.reload(host);
      const restore = store.load();
      if (!restore) throw new Error("남긴 방이 없다");
      host = new HostRoom({
        transport: net.join("host-again"),
        ...hostOptions(
          rules,
          clock,
          reloadTab(store).store,
          random.child("again"),
        ),
        restore,
      });
      host.onIncident((n) => incidents.push(n));
      closeWhenDone(host);
    },
    everyoneBack: () =>
      until(() => host.lobby().seats.every((s) => s.connected)),
    /** 마지막 참가자의 탭이 닫힌다 */
    dropGuest: () => {
      net.disconnect(`g${last}`);
      guests[last]?.leave();
    },
    /** 마지막 참가자가 같은 자리로 다시 들어온다 */
    reloadGuest: async (): Promise<GuestRoom> => {
      const current = { ...room, host, play: async () => {} } as TrickRoom;
      const table = TRICK_TABLES[0] as TrickTable;
      const fresh = reloadTrickGuest(table, current, last);
      await until(() => fresh.match !== null);
      return fresh;
    },
    /** 방장이 게임을 그만둔 뒤 참가자의 게임 끝 검증 결과 */
    quit: async (guest = guests[last] as GuestRoom) => {
      const audits = auditsOf(guest);
      host.abandon();
      const results = await verdictIn({ ...room } as never, audits);
      expect(incidents).toEqual([]);
      return results;
    },
  };
}

it("둘째 판에서 방장과 참가자가 차례로 새로고침해도 통과한다", async () => {
  const room = await openRoom();
  await room.playTo(() => room.view()?.roundNumber === 2);
  room.reloadHost();
  await room.everyoneBack();
  const guest = await room.reloadGuest();
  await room.playTo(() => room.view()?.roundNumber === 3);
  expect(await room.quit(guest)).toEqual([{ ok: true }]);
});

it.each<[string, (view?: PlayerView) => boolean, number]>([
  ["판과 판 사이에", (view) => view?.phase === "roundEnd", 2],
  ["둘째 판을 하다가", (view) => view?.roundNumber === 2, 3],
])(
  "%s 방장과 참가자가 함께 새로고침해도 통과한다",
  async (_when, reloads, last) => {
    const room = await openRoom();
    await room.playTo(() => reloads(room.view()));
    room.dropGuest();
    room.reloadHost();
    const guest = await room.reloadGuest();
    await room.playTo(() => room.view()?.roundNumber === last);
    expect(await room.quit(guest)).toEqual([{ ok: true }]);
  },
);

/** 값은 그대로이고 앞에 0만 덧댄 덱 */
const padded = (chain: Shuffled): Shuffled => ({
  ...chain,
  deck: chain.deck.map((card) => card.padStart(400, "0")),
});

it("다른 참가자가 덧댄 덱에 이어 같은 차례의 다른 덱을 방장에게 보내고 방장이 그 판 도중에 새로고침해도 뒤에 섞은 사람이 짚이지 않는다", async () => {
  const room = await openRoom((chain, send) => {
    send(padded(chain));
    send({ ...chain, deck: chain.deck.toReversed() }, "host");
  });
  await room.playTo(() => room.view()?.trickIndex === 1);
  room.reloadHost();
  await room.everyoneBack();
  await room.settled();
  await room.playTo(() => room.view()?.roundNumber === 2);
  expect(await room.quit()).toEqual([{ ok: true }]);
});

it("다른 참가자가 덧댄 덱을 한 번만 보내고 판이 끝난 뒤 방장과 참가자가 함께 새로고침해도 방장이 짚이지 않는다", async () => {
  const sent = new Set<number>();
  const room = await openRoom((chain, send) => {
    if (sent.has(chain.deal)) return;
    sent.add(chain.deal);
    send(padded(chain));
  });
  await room.playTo(() => room.view()?.phase === "roundEnd");
  room.dropGuest();
  room.reloadHost();
  const guest = await room.reloadGuest();
  await room.playTo(() => room.view()?.roundNumber === 2);
  expect(await room.quit(guest)).toEqual([{ ok: true }]);
});
