/** 시험 도우미: 첫 판을 나누다 접는 방 */
import { until } from "@/hwatu/fair-room-fixture";

import {
  losesFirstDeck,
  type SeededRoom,
  type SeededTable,
  shufflingAt,
} from "./dealing-room-fixture";

/** 시작한 결과. 접었거나 멈췄으면 그 글 */
export const resultOf = (starting: Promise<unknown>): Promise<string> =>
  starting.then(
    () => "시작",
    (error: Error) => error.message,
  );

/** 게임을 시작해, 방장이 첫째 참가자의 섞기를 기다리는 데서 멈춘다 */
async function stopsAtFirstDeck(
  room: SeededRoom,
  deal: number,
  begin: () => Promise<unknown>,
) {
  const lost = losesFirstDeck(room);
  const result = resultOf(begin());
  await until(() => lost() && shufflingAt(room, deal) === 1, "나누는 중");
  return { room, result };
}

/** 첫 게임의 첫 판을 나누다 멈춘 방 */
export async function dealing({ open, deal }: SeededTable) {
  const room = await open(2);
  return stopsAtFirstDeck(room, deal, () => room.host.start());
}

/** 한 게임을 마치고 한 판 더의 첫 판을 나누다 멈춘 방 */
export async function dealingAgain({ open, deal }: SeededTable) {
  const room = await open(2);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null), "첫 화면");
  room.host.abandon();
  await until(() => room.audits.length === 2, "첫 게임 검증");
  return stopsAtFirstDeck(room, deal, () => room.host.rematch());
}

/** 다시 시작해 몇 수 두고 끝낸다. 참가자마다 그 게임의 검증 결과를 준다 */
export async function playAgain(
  room: SeededRoom,
  guests: number,
  begin: () => Promise<unknown> = () => room.host.start(),
) {
  const before = room.audits.length;
  await begin();
  await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 3);
  room.host.abandon();
  await until(() => room.audits.length === before + guests, "검증");
  return room.audits.slice(before);
}

export const connected = ({ host }: SeededRoom, seat: number) =>
  host.lobby().seats[seat]?.connected;
