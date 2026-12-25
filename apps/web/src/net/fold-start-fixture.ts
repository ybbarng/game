/** 시험 도우미: 첫 판을 나누다 접는 방 */
import { until } from "@/hwatu/fair-room-fixture";

import {
  losesFirstDeck,
  type SeededRoom,
  type SeededTable,
  shufflingAt,
} from "./dealing-room-fixture";

/** 방장이 첫째 참가자의 섞기를 기다리는 데서 멈춘 방. `result`는 시작한 결과(접었으면 그 글) */
export async function dealing({ open, deal }: SeededTable) {
  const room = await open(2);
  const lost = losesFirstDeck(room);
  const result = room.host.start().then(
    () => "시작",
    (error: Error) => error.message,
  );
  await until(() => lost() && shufflingAt(room, deal) === 1, "나누는 중");
  return { room, result };
}

/** 다시 시작해 몇 수 두고 끝낸다. 참가자마다 검증 결과를 준다 */
export async function playAgain(room: SeededRoom, guests: number) {
  await room.host.start();
  await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 3);
  room.host.abandon();
  await until(() => room.audits.length === guests, "검증");
  return room.audits;
}

export const connected = ({ host }: SeededRoom, seat: number) =>
  host.lobby().seats[seat]?.connected;
