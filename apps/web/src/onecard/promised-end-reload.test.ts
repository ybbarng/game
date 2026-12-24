// @vitest-environment node
/**
 * 원카드 암호화방: 정직한 방장이 게임이 끝나는 걸음을 약속하고 참가자의 열쇠를 기다리는 사이 누가 새로고침한다. 다시 누르지
 * 않아도 약속한 걸음으로 끝나고, 아무도 짚이지 않는다
 */
import { expect, it } from "vitest";

import { type AnyHost, until } from "@/hwatu/fair-room-fixture";
import {
  countsOpenedKeys,
  delaysOpeningKeys,
  holdsFromHost,
  losesToOne,
  losesUntilBack,
} from "@/net/unopened-round-fixture";

import {
  drawsLast,
  type OnecardRoom,
  reloadGuest,
  reloadHost,
  startOnecard,
  stateOf,
  toBrink,
} from "./brink-fixture";

/** `seat`이 게임이 끝나는 걸음을 냈고 방장이 참가자의 열쇠를 기다린다 */
async function waitingFor(seat: 0 | 1) {
  const room = await startOnecard({ bankrupt: true });
  await toBrink(room, { last: seat });
  const keys = delaysOpeningKeys(room.guest as never);
  (seat === 0 ? room.host : room.guest).match?.submit({ type: "draw" });
  await until(() => keys.count() > 0, "늦는 참가자 열쇠");
  await room.host.fair?.device.settled();
  return { ...room, keys };
}

type Waiting = Awaited<ReturnType<typeof waitingFor>>;

async function endsAsPromised(room: OnecardRoom, host: AnyHost, seat: number) {
  await until(() => stateOf(host).phase === "over", "게임 끝");
  await until(() => room.audits.length > 0, "게임 끝 검증");
  expect(host.match?.actionLog().at(-1)).toMatchObject(drawsLast(seat));
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true }]);
}

it("방장이 제 걸음으로 끝내다 새로고침하면, 다시 누르지 않아도 그 걸음으로 끝난다", async () => {
  const room = await waitingFor(0);
  const host = await reloadHost(room);
  room.keys.release();
  await endsAsPromised(room, host, 0);
});

it.each([
  ["그만두면", (room: Waiting) => room.host],
  ["새로고침한 뒤 그만두면", reloadHost],
])(
  "방장이 파산하는 걸음에서 열쇠를 기다리다 %s, 그 걸음에 연 더미 카드를 짚지 않는다",
  async (_name, hostAfter) => {
    const room = await waitingFor(0);
    const host = await hostAfter(room);
    host.abandon();
    await until(() => room.audits.length > 0, "게임 끝 검증");
    expect(room.incidents).toEqual([]);
    expect(room.audits).toEqual([{ ok: true }]);
  },
);

it("방장이 열쇠를 부탁하자마자 나가도, 제 열쇠를 다 보내고 나가 통과한다", async () => {
  const room = await startOnecard({ bankrupt: true });
  const { host, audits, incidents } = room;
  await toBrink(room);
  const leave = async () => {
    expect(host.fair?.device.busy()).toBe(true);
    await host.finish();
    host.close();
  };
  let left: Promise<void> | null = null;
  holdsFromHost(host as never, (m) => {
    if (m.k === "all") left = Promise.resolve().then(leave);
    return false;
  });
  host.match?.submit({ type: "draw" });
  await until(() => left !== null, "열쇠 부탁");
  await left;
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("방장과의 연결만 끊긴 사이 게임이 끝난 참가자도, 다른 사람이 모두 연 것을 보고 제 열쇠를 내어 모두 통과한다", async () => {
  const room = await startOnecard({ bankrupt: true, players: 3 });
  const { host, net, guests, audits, incidents } = room;
  await toBrink(room, { drawers: [2] });
  const opened = countsOpenedKeys(guests[1] as never);
  let cut = true;
  losesToOne(host as never, ["g0", "g1"], "g0", () => cut);
  host.match?.submit({ type: "draw" });
  await until(() => opened() > 0, "남은 참가자 열쇠");
  await until(() => room.guest.fair?.device.busy() === false, "받은 열쇠");
  host.abandon();
  cut = false;
  net.disconnect("g0", "self");
  net.reconnect("g0");
  await until(() => audits.length === 2, "두 사람의 게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});

it("참가자가 제 걸음으로 끝내다 새로고침하면, 그 걸음으로 끝난다", async () => {
  const room = await waitingFor(1);
  reloadGuest(room);
  await endsAsPromised(room, room.host, 1);
});

it("참가자가 제 걸음을 보내고 열쇠를 달라는 말이 오기 전에 새로고침해도, 제 행동인 줄 알고 열쇠를 내 끝난다", async () => {
  const room = await startOnecard({ bankrupt: true });
  await toBrink(room, { last: 1 });
  const lost = losesUntilBack(room.host as never, (m) => m.k === "all");
  room.guest.match?.submit({ type: "draw" });
  await until(() => lost.count() > 0, "열쇠 요청");
  lost.back();
  reloadGuest(room);
  await endsAsPromised(room, room.host, 1);
});
