// @vitest-environment node
/** 화투 암호화방: 더미를 어떤 행동에 쓰는지 알리지 않는 예전 화면의 방장은 짚지 않고, 확인하지 못했다고 알린다 */
import { DECK_STEP_UNKNOWN } from "@game/fair-play";
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import type { HostRestore } from "@/net/host-store";

import { type AnyGuest, guestRandom, until } from "./fair-room-fixture";
import {
  MINHWATU,
  reloaded,
  untilFlip,
  waitTooLong,
} from "./late-flip-fixture";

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
