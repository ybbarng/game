// @vitest-environment node
// 하트 암호화방: 카드 넘기기는 모두가 차례 없이 함께 고른다. 방장이 돌아와 고른 차례가 달라져도 게임을 이어 간다
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { settleDevices } from "@/net/fair-room-fixture";
import type { AuditResult } from "@/net/guest-room";
import { hostReloader } from "@/net/host-reloader-fixture";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { verdictIn } from "@/net/trick-room-fixture";
import { hostSwallows } from "@/net/unopened-round-fixture";

import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";
import { pass, viewOf } from "./last-pass-fixture";

it("방장이 돌아와 먼저 카드를 넘기면, 이어져 있던 참가자도 뒤늦게 이어진 참가자도 끝 결과가 확인하지 못한 게임이다", async () => {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(2, tab.store, undefined, 100);
  const { net, host, guests, incidents, clock, random } = room;
  const [late, linked] = guests;
  const audits: AuditResult[] = [];
  for (const guest of guests) guest.on("audit", (r) => audits.push(r));
  const reloadHost = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, seeds) => hostOptions(clock, kept, 100, seeds),
  });
  await host.start();
  await until(() =>
    [host, ...guests].every((r) => viewOf(r)?.hand.length === 13),
  );
  await settleDevices(host as never, guests as never);
  const beforePass = structuredClone(store.load());

  // 방장이 돌아와 다시 넘긴 뒤 이어지는 참가자는 마지막에 본 것과 같은 화면을 받는다
  for (const [seat, picker] of [
    [2, linked],
    [0, host],
  ] as const) {
    pass(picker);
    await until(() => host.match?.actionLog().at(-1)?.seat === seat);
    await settleDevices(host as never, guests as never);
  }

  const { load } = store;
  store.load = () => beforePass;
  net.disconnect("g0", "none");
  // 다시 이어진 참가자 기기는 앞서 넘긴 것을 다시 보낸다. 방장이 먼저 넘길 때까지 늦게 닿게 한다
  const linkedPass = hostSwallows(linked as never, "pass");
  const back = await reloadHost();
  store.load = load;
  closeWhenDone(back);
  const lastPassed = () => back.match?.actionLog().at(-1)?.seat;
  await until(() => linkedPass.count() === 1);
  pass(back);
  await until(() => lastPassed() === 0);
  linkedPass.release();
  await until(() => lastPassed() === 2);
  await settleDevices(back as never, [linked] as never);

  net.reconnect("g0");
  await until(() => back.lobby().seats[1]?.connected === true);
  await settleDevices(back as never, guests as never);
  pass(late);
  // 판이 끝나야 그 판에서 받은 화면을 모두 견준다
  await playUntil(
    back as never,
    guests as never,
    () => viewOf(back)?.decision?.kind === "continue",
    incidents,
  );
  await settleDevices(back as never, guests as never);

  back.abandon();
  await verdictIn({ host: back, guests, clock } as never, audits);
  expect(incidents).toEqual([]);
  const differs = {
    ok: true,
    unchecked:
      "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.",
  };
  expect(audits).toEqual([differs, differs]);
});
