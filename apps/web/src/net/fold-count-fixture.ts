/** 시험 도우미: 첫 판을 나누다 되풀이해 접는 방 */
import { until } from "@/hwatu/fair-room-fixture";

import type { SeededRoom, SeededTable } from "./dealing-room-fixture";
import { connected, dealing, playAgain, resultOf } from "./fold-start-fixture";

export const TWICE = "이 게임 전에 2번 시작하지 못했어요.";

/** 다시 시작해 첫 판을 나누는 중이다. 접으면 풀리는 약속을 준다 */
export async function dealsAgain({ host }: SeededRoom) {
  const result = resultOf(host.start());
  await until(() => host.fair !== null, "다시 나누는 중");
  return { result };
}

/** 둘째 참가자가 끊긴 채 60초가 지나 접고, 돌아온다. `meToo`면 첫째 참가자도 그사이 끊겼다 돌아온다 */
export async function dropsOut(
  room: SeededRoom,
  result: Promise<string>,
  { meToo = false } = {},
) {
  const cut = meToo ? [2, 1] : [2];
  for (const seat of cut) {
    room.net.disconnect(`g${seat - 1}`);
    await until(() => connected(room, seat) === false, "끊김");
  }
  room.clock.advance(60_000);
  await result;
  for (const seat of cut) {
    room.net.reconnect(`g${seat - 1}`);
    await until(() => connected(room, seat) === true, "돌아옴");
  }
  await until(
    () => room.guests.every((g) => g.gameNo === room.host.gameNo),
    "접은 것을 들음",
  );
}

/** 게임을 하고, 두 참가자의 결과에 남은 횟수를 차례로 준다 */
export async function foldsOf(
  room: SeededRoom,
  guests = 2,
  begin?: () => Promise<unknown>,
) {
  const folds: (string | undefined)[] = [];
  for (const [i, guest] of room.guests.entries())
    guest.on("audit", (result) => {
      folds[i] = result.folds;
    });
  await playAgain(room, guests, begin);
  return folds;
}

/** 둘째 참가자가 두 번 끊겨 두 번 접은 방 */
export async function foldedTwice(table: SeededTable) {
  const { room, result } = await dealing(table);
  await dropsOut(room, result);
  await dropsOut(room, (await dealsAgain(room)).result);
  return room;
}
