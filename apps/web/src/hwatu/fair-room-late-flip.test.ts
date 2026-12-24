// @vitest-environment node
/**
 * 화투 암호화방: 카드를 낸 뒤 뒤집을 카드의 열쇠가 늦게 와도 낸 카드 그대로 이어지고, 정직한 방장은 짚이지 않는다.
 * 끝까지 두는 것은 `fair-room-late-flip-end.test.ts`
 */
import { DECK_STEP_UNKNOWN } from "@game/fair-play";
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";

import {
  type AnyHost,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";
import {
  cardsOf,
  type LateFlipRoom,
  MINHWATU,
  untilFlip,
  type Wire,
  waitTooLong,
} from "./late-flip-fixture";

/** 새로고침한 방장 */
function reloaded(
  room: LateFlipRoom,
  { kit, rules, bot }: typeof MINHWATU,
): AnyHost {
  const { net, store, tab, host, clock, random, incidents } = room;
  if (!store || !tab) throw new Error("방장 저장소가 없다");
  net.disconnect("host");
  tab.reload(host);
  const restore = store.load();
  const again = new HostRoom({
    transport: net.join("host1"),
    ...hwatuHostOptions({
      kit,
      rules,
      bot,
      botLevel: 0,
      clock,
      store: reloadTab(store).store,
      random: random.child("reloaded"),
    }),
    ...(restore ? { restore } : {}),
  } as never) as AnyHost;
  again.onIncident((n) => incidents.push(n));
  closeWhenDone(again);
  return again;
}

it("뒤집을 카드가 늦게 열려도 참가자가 낸 카드 그대로 이어진다", async () => {
  const room = await untilFlip(MINHWATU, 1);
  const { host, late, errors, before } = room;
  await waitTooLong(room);
  late.release();
  await until(
    () => cardsOf(host, 1).length > before.length || errors.length > 0,
    "낸 카드의 결과",
  );
  expect(errors).toEqual([]);
});

it("뒤집을 카드를 기다리다 새로고침한 방장은 낸 카드로 이어 가고 검증을 통과한다", async () => {
  const room = await untilFlip(MINHWATU, 0);
  const view = room.host.match?.current() as { hand: string[] } | undefined;
  const again = reloaded(room, MINHWATU);
  room.late.release();
  // 방장은 아무것도 누르지 않는다
  await until(() => cardsOf(again, 0).length > room.before.length, "낸 카드");
  expect(view?.hand).toContain(cardsOf(again, 0).at(-1));
  await room.play(again, () => room.audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true }]);
});

it("뒤집을 카드를 기다리다 방장이 그만둬도 방장을 짚지 않는다", async () => {
  const room = await untilFlip(MINHWATU, 0);
  room.host.match?.end();
  room.late.release();
  await until(() => room.audits.length > 0, "검증 결과");
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true }]);
});

it("뒤집을 카드가 열리지 않으면 누구를 기다리는지 방장 화면에 알린다", async () => {
  const room = await untilFlip(MINHWATU, 0);
  let waiting: number[] = [];
  room.host.fair?.coordinator.keyWait?.onChange((devices) => {
    waiting = devices;
  });
  await waitTooLong(room);
  expect(waiting).toEqual([1]);
  room.late.release();
  await until(() => waiting.length === 0, "뒤집힌 카드");
});

it("예전 화면의 방장은 짚지 않고, 확인하지 못했다고 알린다", async () => {
  // 예전 화면은 더미를 열 때 무엇을 두는지 싣지 않는다
  const room = await setupHwatu({
    ...MINHWATU,
    guests: 1,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { transport } = room.host as unknown as {
    transport: { send(message: Wire, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = ({ by: _, ...message }, to) => send(message, to);
  await room.host.start();
  await playHwatu({
    ...room,
    bot: MINHWATU.bot,
    done: () => room.audits.length > 0,
  });
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});
