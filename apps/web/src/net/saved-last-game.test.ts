// @vitest-environment node
/** 한 판 더를 준비하다 새로고침한 방장도, 돌아온 참가자에게 앞 게임의 끝을 보내 확인하게 한다 */
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import {
  hostBidsTop,
  hostOptions,
  playRounds,
  setup,
  until,
} from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import { hostReloader } from "./host-reloader-fixture";
import { memoryHostStore } from "./host-store";
import type { HostMessage } from "./protocol";
import { reloadTab } from "./reload-tab";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
} from "./trick-room-fixture";

/** `fpRelay`에 든 판 끝 기록 */
const roundLogs = (messages: unknown[] = []) =>
  (messages as HostMessage[])
    .flatMap((message) => (message.t === "fpRelay" ? message.items : []))
    .map(({ message }) => message)
    .filter(({ k }) => k === "log");

it("한 판을 마친 게임의 끝을 듣지 못하고 새로고침한 참가자도 그 게임을 확인한다", async () => {
  const rules = presetRules("standard2");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(rules, 1, tab.store);
  const { host, guests, incidents, clock, net } = room;
  const guest = guests[0] as GuestRoom;
  await host.start();
  await until(() => guest.match !== null);
  await playRounds(host, guests, 1, incidents, hostBidsTop);
  net.disconnect("g0");
  await until(() => host.lobby().seats[1]?.connected === false);
  host.abandon();
  void resultOf(host.rematch());
  await until(() => store.load()?.saved.endings !== undefined);
  // 판 끝 기록은 몇째 행동까지인지만 남아 있다
  expect(roundLogs(store.load()?.saved.endings?.messages)).toEqual([
    expect.objectContaining({ upTo: expect.any(Number) }),
  ]);

  const fresh = await hostReloader({
    ...room,
    store,
    tab,
    options: (kept, random) => hostOptions(rules, clock, kept, random),
  })();
  const sent: unknown[] = [];
  const { transport } = fresh;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    sent.push(message);
    send(message, to);
  };
  const back = reloadTrickGuest(
    TRICK_TABLES[0] as TrickTable,
    { ...room, host: fresh } as unknown as TrickRoom,
  );
  const audits = auditsOf(back);
  await until(() => audits.length > 0);

  expect(audits).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
  // 보낼 때는 행동을 되돌려 싣는다
  expect(roundLogs(sent)).toEqual([
    expect.objectContaining({ log: expect.any(Array) }),
  ]);
});
