// @vitest-environment node
/** 화투 암호화방: 새로고침한 참가자가 시드를 확인하기 전에, 화면 하나를 받은 뒤 방장이 지난 걸음을 처음부터 다시 보낸다 */
import { expect, it } from "vitest";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import { reloadAndRejoin } from "./trick-room-fixture";

it("지난 걸음에 이미 든 화면은 걸음으로 두 번 세지 않고, 이어 두어도 아무도 짚지 않는다", async () => {
  const [table] = SEEDED_TABLES as [(typeof SEEDED_TABLES)[number]];
  const room = await table.open(1);
  await room.host.start();
  await until(() => room.guests[0]?.match !== null);
  const moves = () => room.host.match?.actionLog().length ?? 0;
  const { transport, fair } = room.host as unknown as {
    transport: { send(message: { t?: string }, to?: string): void };
    fair: { history: unknown[] };
  };
  const send = transport.send.bind(transport);
  let shown: { t?: string } | undefined;
  let early = 0;
  transport.send = (message, to) => {
    if (message.t === "snapshot") shown ??= message;
    if (message.t === "fpHistory" && shown && early++ === 0) send(shown, to);
    send(message, to);
  };
  await room.play(() => moves() >= 1 && shown !== undefined);
  const guest = await reloadAndRejoin(table as never, room);
  expect(early).toBe(1);
  const heard = () => guest.fair?.hostSteps.at;
  await until(() => heard() !== undefined && heard() !== -1);
  expect(heard()).toBe(fair.history.length - 1);
  const from = moves();
  await room.play(() => moves() >= from + 2);
  expect(room.incidents).toEqual([]);
});
