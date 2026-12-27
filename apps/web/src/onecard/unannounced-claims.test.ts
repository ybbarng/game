// @vitest-environment node
/** 외침을 모으는 사이에 게임이 끝나면, 아직 발표하지 않은 외침은 버린다 */
import { expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { RACE_GATHER } from "@/net/claim-race";

import { drawsLast, startOnecard, toBrink } from "./brink-fixture";

it("끝날 때 발표하지 않은 외침을 버린다", async () => {
  const room = await startOnecard({ bankrupt: true });
  const { host, guest, clock, incidents, audits } = room;
  await toBrink(room);
  // 방장 기기가 카드를 여는 값을 계산하느라 끝 기록이 늦게 나간다
  const device = host.fair?.device;
  if (!device) throw new Error("암호화방이 아니다");
  let finishWork = () => {};
  const work = new Promise<void>((resolve) => {
    finishWork = resolve;
  });
  const settled = vi.spyOn(device, "settled").mockReturnValue(work);
  const busy = vi.spyOn(device, "busy");

  guest.claims?.claim({});
  const { pending } = host.claims as unknown as { pending: unknown[] };
  await until(() => pending.length === 1, "방장이 외침을 받음");
  busy.mockReturnValue(true);
  host.match?.submit(drawsLast(0).action);
  await until(() => settled.mock.calls.length > 0, "끝 기록을 미룸");
  // 발표가 나가면 그때, 나가지 않으면 모으는 시간이 지난 뒤에 계산이 끝난다
  let announced = 0;
  host.claims?.onResolved(() => {
    announced++;
    finishWork();
  });
  clock.advance(RACE_GATHER.maxMs);
  await host.claims?.settled();
  busy.mockRestore();
  settled.mockRestore();
  finishWork();

  await until(() => audits.length > 0, "판 끝 검증");
  expect(audits).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
  expect(announced).toBe(0);
});
