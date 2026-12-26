// @vitest-environment node
/** 원카드 암호화방: 다시 섞으려고 파산한 사람의 패를 기다리는 사이 방장이 게임을 끝낸다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { refills, waitingForHand } from "./bankrupt-hand-fixture";

it("끝난 뒤 그 사람이 돌아와도 다시 섞지 않고, 모두 통과한다", async () => {
  const { host, net, clock, lost, audits, incidents } = await waitingForHand();
  const before = refills(host).length;
  net.disconnect("g0", "self");
  host.abandon();
  lost.back();
  net.reconnect("g0");
  await until(() => {
    if (audits.length === 2) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  await host.fair?.device.settled();
  expect(refills(host)).toHaveLength(before);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});

it("그 사람이 돌아오지 않아도, 다시 섞기를 더 기다리지 않는다", async () => {
  const { host } = await waitingForHand();
  const reshuffle = { type: "reshuffle", order: [] };
  const waiting = host.fair?.prepare(host.match?.rawState(), 0, reshuffle);
  host.abandon();
  expect(await waiting).toEqual({ ok: false, error: "판을 멈췄어요." });
});
