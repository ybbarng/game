// @vitest-environment node
/**
 * 화투 암호화방: 카드를 낸 뒤 뒤집을 카드의 열쇠가 늦게 와도 낸 카드 그대로 이어지고, 정직한 방장은 짚이지 않는다.
 * 끝까지 두는 것은 `fair-room-late-flip-end.test.ts`, 예전 화면의 방장은 `fair-room-old-deck.test.ts`
 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  cardsOf,
  MINHWATU,
  reloaded,
  untilFlip,
  waitTooLong,
} from "./late-flip-fixture";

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
