// @vitest-environment node
/** 원카드 암호화방: 더미를 어느 걸음에 쓴다던 방장의 말은 방장이 새로고침해도 남는다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  reloadGuest,
  reloadHost,
  startOnecard,
  stateOf,
  turnShown,
} from "./brink-fixture";
import { playToEnd } from "./short-game-fixture";

it("더미를 연 뒤 방장과 참가자가 차례로 새로고침해도, 어느 걸음에 쓴 카드인지 끝까지 확인한다", async () => {
  const room = await startOnecard();
  const { guests, incidents, audits } = room;
  await turnShown(room.host, guests);
  const { version, turn } = stateOf(room.host);
  const mover = [room.host, ...guests][turn];
  expect(mover?.match?.submit({ type: "draw" })).toEqual({ ok: true });
  await until(() => stateOf(room.host).version !== version, "먹은 뒤");
  await turnShown(room.host, guests);

  const host = await reloadHost(room);
  // 새로고침한 참가자는 지난 요청을 방장이 다시 보낸 것으로만 안다
  const guest = reloadGuest(room);
  await until(() => guest.match !== null, "돌아온 참가자의 화면");
  await playToEnd(host, guest, incidents);
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
