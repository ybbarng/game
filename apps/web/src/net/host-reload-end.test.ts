// @vitest-environment node
// 게임이 끝났지만 방장이 끝 기록을 공개하기 전에 새로고침한다
import { expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";

const [minhwatu] = SEEDED_TABLES as [SeededTable];

/** 방장 기기가 카드 열쇠를 다 보내지 못해 끝 기록을 아직 내지 못한다 */
function stillSendingKeys({ host }: SeededRoom) {
  const { device } = host.fair as unknown as {
    device: { busy(): boolean; settled(): Promise<void> };
  };
  vi.spyOn(device, "busy").mockReturnValue(true);
  vi.spyOn(device, "settled").mockReturnValue(new Promise(() => {}));
}

it("다시 열린 방장이 끝 기록을 공개해, 참가자가 문제없음을 확인한다", async () => {
  const room = await minhwatu.open(1);
  await room.host.start();
  await until(() => room.guests[0]?.match != null, "첫 화면");
  stillSendingKeys(room);
  room.host.abandon();
  await room.reloadHost();
  await until(() => room.audits.length > 0, "검증");
  expect(room.audits).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
