// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 정직한 방장이 판을 끝내는 걸음을 약속하고 참가자의 열쇠를 기다린다. 그사이 누가 새로고침하거나 오래
 * 기다려도 약속한 걸음으로 끝나고, 아무도 짚이지 않는다
 */
import { KEY_WAIT_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import {
  countsOpenedKeys,
  delaysOpeningKeys,
  losesToOne,
} from "@/net/unopened-round-fixture";
import { ONLINE_CALL_SECONDS } from "@/nyrongppong/settings";

import { until } from "./fair-room-fixture";
import {
  openNyrongppong,
  reloadGuest,
  reloadHost,
  shown,
} from "./nyrongppong-reload-guest-fixture";

type Room = Awaited<ReturnType<typeof openNyrongppong>>;

const over = (room: Room) => shown(room.now.host)?.phase === "gameOver";

/** 셋이 하는 판에서 참가자가 약을 내어 끝낸다 */
const GUEST_ENDS = "nyrongppong-bot-7";
/** 둘이 하는 판에서 더미가 떨어지고 뽕을 부를 시간이 지나 끝난다 */
const TIME_ENDS = "nyrongppong-guest-first";

/** 판을 끝내는 걸음에서 참가자의 열쇠를 기다리는 방 */
async function waitingRoom(seed: string, players: 2 | 3) {
  const room = await openNyrongppong(seed, players);
  const keys = delaysOpeningKeys(room.guest as never);
  await room.host.start();
  await until(() => room.guest.match !== null, "첫 화면");
  await room.play(() => keys.count() > 0);
  await room.host.fair?.device.settled();
  const promised = room.host.fair?.promised;
  expect(promised).toBeTruthy();
  return { ...room, keys, promised };
}

const lastAction = (room: Room) => {
  const last = room.now.host.match?.actionLog().at(-1);
  return { seat: last?.seat, action: last?.action };
};

it("판을 끝내는 행동을 보낸 참가자가 새로고침해도 제 행동인 줄 알고 약속한 걸음으로 끝난다", async () => {
  const room = await waitingRoom(GUEST_ENDS, 3);
  expect(room.promised).toMatchObject({ seat: 1 });
  const { fresh, audits } = await reloadGuest(room, room.guest);
  room.guests[0] = fresh as never;
  await room.play(() => over(room));
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
  expect(lastAction(room)).toEqual({
    seat: room.promised?.seat,
    action: room.promised?.action,
  });
});

it.each([
  ["참가자가", GUEST_ENDS, 3, { seat: 1, action: { type: "declare" } }],
  // 참가자는 컴퓨터가 그 자리에서 정말 그 수를 고르는지도 다시 계산한다
  ["컴퓨터가", "nyrongppong-bot-31", 3, { seat: 2 }],
  ["뽕 시간이", TIME_ENDS, 2, { action: { type: "timeout" } }],
] as const)(
  "%s 판을 끝내는 걸음에서 방장이 새로고침해도 약속한 걸음부터 이어 끝난다",
  async (_name, seed, players, step) => {
    const room = await waitingRoom(seed, players);
    expect(room.promised).toMatchObject(step);
    await reloadHost(room);
    expect(room.now.host.fair?.promised).toEqual(room.promised);
    room.keys.release();
    await room.play(() => over(room));
    await until(() => room.audits.length > 0, "게임 끝 검증");
    expect(room.incidents).toEqual([]);
    expect(room.audits).toEqual([{ ok: true }]);
    expect(lastAction(room)).toEqual({
      seat: room.promised?.seat,
      action: room.promised?.action,
    });
  },
);

it("한 사람의 걸음을 약속한 동안 닿은 다른 사람의 늦은 행동은 거절만 하고 아무도 짚지 않는다", async () => {
  const room = await waitingRoom(GUEST_ENDS, 3);
  expect(room.promised).toMatchObject({ seat: 1 });
  const { fair, match } = room.host;
  const late = await fair?.prepare(match?.rawState() as never, 2, {
    type: "draw",
  } as never);
  expect(late).toMatchObject({ ok: false });
  expect(room.incidents).toEqual([]);
});

it("방장과의 연결만 끊긴 사이 게임이 끝난 참가자도, 다른 사람이 모두 연 것을 보고 제 열쇠를 내어 모두 통과한다", async () => {
  const room = await openNyrongppong(GUEST_ENDS, 3, 2);
  const { host, net, guests, audits, incidents } = room;
  const opened = countsOpenedKeys(guests[1] as never);
  let link: "살아 있음" | "끊김" | "돌아옴" = "살아 있음";
  losesToOne(host as never, ["g0", "g1"], "g0", (m) => {
    if (link === "살아 있음" && m.k === "all") link = "끊김";
    return link === "끊김";
  });
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  await room.play(() => opened() > 0);
  await until(() => room.guest.fair?.device.busy() === false, "받은 열쇠");
  host.abandon();
  link = "돌아옴";
  net.disconnect("g0", "self");
  net.reconnect("g0");
  await until(() => audits.length === 2, "두 사람의 게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});

it("뽕을 부르는 시간보다 오래 기다린 뒤 끝나도 시간을 의심하지 않는다", async () => {
  const room = await waitingRoom(TIME_ENDS, 2);
  room.clock.advance(KEY_WAIT_MS + ONLINE_CALL_SECONDS * 2_000);
  room.keys.release();
  await room.play(() => over(room));
  await until(() => room.audits.length > 0, "게임 끝 검증");
  expect(lastAction(room)).toEqual({
    seat: room.promised?.seat,
    action: room.promised?.action,
  });
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([{ ok: true }]);
});
