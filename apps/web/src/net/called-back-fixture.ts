/** 시험 도우미: 새 게임에 함께하지 못해 자리를 잃은 친구(영희, 2번 자리)가 있는 방 */
import { expect } from "vitest";

import { holdReveal, hostSeesAnswer, resultOf } from "./fold-start-fixture";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

export type Guest = Awaited<ReturnType<StartRoom["join"]>>;

export const seatKinds = ({ host }: StartRoom) =>
  host.lobby().seats.map((s) => s.kind);

/** 이 친구가 들은 결과와 부정 알림 */
export function hears(guest: Guest) {
  const heard: unknown[] = [];
  guest.on("audit", (result) => heard.push(result));
  guest.on("incident", (notice) => heard.push(notice));
  return heard;
}

/** 영희의 비밀 값이 늦어, 철수와만 시작한 방 */
export async function startedWithout(fair: boolean) {
  const room = await openRoom({ fair });
  const late = await room.join("b", "영희");
  const heard = hears(late);
  let full = 0;
  late.on("full", () => full++);
  const reveal = holdReveal(late);
  const starting = resultOf(room.host.start());
  await until(reveal.sent);
  await hostSeesAnswer(room, 1);
  room.clock.advance(9_000);
  expect(await starting).toBe("시작");
  await until(() => full === 1 && room.a.match !== null);
  return { room, late, heard, reveal };
}
