// @vitest-environment node
/** 새로고침한 하트 방장은 남은 카드를 모두 되살린 뒤에 행동을 처리한다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { openHearts } from "@/net/host-reload-fixture";
import type { HostRoom } from "@/net/host-room";

interface HeartsState {
  round: { hands: string[][] };
}
interface HostTable {
  device: { revealAll(deal: number): void };
  prepare(state: unknown, seat: number, action: object): Promise<unknown>;
}
const tableOf = (host: HostRoom) => host.fair as unknown as HostTable;

/** 아직 열지 않은 카드는 자리 번호로만 있다 */
const unopened = (host: HostRoom) =>
  (host.match?.rawState() as HeartsState | undefined)?.round.hands
    .flat()
    .filter((card) => card.startsWith("?"));

it("하트: 돌아온 방장은 남은 카드를 모두 되살린 뒤에 답한다", async () => {
  const room = await openHearts();
  await room.host.start();
  await until(() => room.guest.match !== null, "첫 화면");
  let opening = false;
  // 방장이 남은 카드를 열기 시작한 때에 새로고침한다
  tableOf(room.host).device.revealAll = () => {
    opening = true;
  };
  await room.play(() => opening);

  const host = await room.reloadHost();
  expect(unopened(host)).toHaveLength(4);
  await tableOf(host).prepare(host.match?.rawState(), 1, { type: "없음" });
  expect(unopened(host)).toEqual([]);
  expect(room.incidents).toEqual([]);
});
