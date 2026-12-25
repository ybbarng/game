// @vitest-environment node
/** 화투 암호화방: 더미를 어떤 행동에 쓰는지 알리지 않는 예전 화면의 방장은 짚지 않고, 확인하지 못했다고 알린다 */
import { DECK_STEP_UNKNOWN } from "@game/fair-play";
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { HostRestore } from "@/net/host-store";
import { slowWelcome } from "@/net/slow-welcome-fixture";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";
import {
  MINHWATU,
  reloaded,
  untilFlip,
  waitTooLong,
} from "./late-flip-fixture";

interface OldWire {
  k?: string;
  by?: unknown;
  lobby?: { roomPlan?: number };
  items?: { message?: { k?: string } }[];
}

/** 예전 화면은 더미를 어떤 행동에 쓰는지 남기지도 않았다 */
const savedByOldScreen = (restore: HostRestore | null): HostRestore | null =>
  JSON.parse(
    JSON.stringify(restore, (key, value) =>
      key === "by" || key === "promise" ? undefined : value,
    ),
  );

/** 방장이 뒤집을 카드를 기다리다 새로고침해 새 화면이 됐고, 그 카드가 끝내 늦어 참가자가 낸 카드를 물렸다 */
async function refusedByReloadedHost() {
  const room = await untilFlip(MINHWATU, 1, { oldScreen: true });
  const host = reloaded(room, MINHWATU, savedByOldScreen);
  // 다시 이어진 참가자가 답을 듣지 못한 행동을 한 번 더 보낸다
  await until(() => !!host.match?.resumeState().preparing, "다시 보낸 행동");
  await waitTooLong({ ...room, host });
  await until(() => room.errors.length > 0, "거절");
  room.late.release();
  return { ...room, host };
}

it("예전 화면으로 끝까지 둔 방장", async () => {
  const room = await untilFlip(MINHWATU, 1, { oldScreen: true });
  room.late.release();
  await room.play(room.host, () => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});

it("뒤집을 카드를 기다리다 새로고침해 새 화면이 된 방장", async () => {
  const room = await refusedByReloadedHost();
  await room.play(room.host, () => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});

it("다시 맞아 주기 전에 연 더미를 다시 알려 주지 않는 방장을 짚지 않고, 게임이 이어진다", async () => {
  const { kit, rules, bot } = MINHWATU;
  const room = await setupHwatu({
    kit,
    rules,
    guests: 1,
    bot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, net } = room;
  const { transport } = host as unknown as {
    transport: { send(message: OldWire, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let opened = 0;
  transport.send = (message, to) => {
    const { by: _by, ...rest } = message;
    if (rest.k === "deck") opened++;
    if (rest.lobby) delete rest.lobby.roomPlan;
    if (rest.items)
      rest.items = rest.items.filter((item) => item.message?.k !== "deck");
    send(rest, to);
  };
  await host.start();
  const turn = () =>
    (host.match?.current() as { turn: number } | undefined)?.turn;
  const play = (done: () => boolean) => playHwatu({ ...room, bot, done });
  await play(() => turn() === 1);
  await play(() => turn() === 0);

  const welcome = slowWelcome(host);
  net.disconnect("g0", "none");
  net.reconnect("g0");
  await until(welcome.asked, "입장 요청");
  const before = opened;
  const card = bot.decide(host.match?.current() as never, { seed: 1 } as never);
  expect(host.match?.submit(card)).toEqual({ ok: true });
  await until(() => opened > before, "방장이 더미를 엶");
  welcome.sign();
  await play(() => turn() === 1);
  expect(room.incidents).toEqual([]);
});

it("낸 카드가 물린 뒤 새로고침한 참가자에게 지난 더미 요청을 다시 보낸 방장", async () => {
  const { net, host, guest, clock, random, incidents } =
    await refusedByReloadedHost();
  net.disconnect("g0");
  guest.leave();
  const fresh: AnyGuest = new GuestRoom({
    kit: MINHWATU.kit as never,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: guest.token,
    secret: guest.secret,
    startFacts: guest.startFacts,
    fairStore: (guest as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  fresh.on("incident", (n) => incidents.push(n));

  const requests = (room: { fair: unknown }) =>
    (
      room.fair as {
        coordinator: { ctxOf(round: number): { requests: unknown[] } | null };
      } | null
    )?.coordinator.ctxOf(1)?.requests.length;
  expect(requests(host)).toBe(1);
  await until(
    () => incidents.length > 0 || requests(fresh) === 1,
    "지난 더미 요청을 받아들임",
  );
  expect(incidents).toEqual([]);
});
