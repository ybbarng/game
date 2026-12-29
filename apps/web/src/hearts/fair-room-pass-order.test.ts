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

import { hostOptions, setup, until } from "./fair-room-fixture";
import { inPlay, pass, viewOf } from "./last-pass-fixture";

it("방장이 돌아와 참가자보다 먼저 카드를 넘겨도 게임은 이어지고, 끝 결과는 확인하지 못한 게임이다", async () => {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(1, tab.store);
  const { net, host, guests, incidents, clock, random } = room;
  const [guest] = guests as [(typeof guests)[0]];
  const audits: AuditResult[] = [];
  guest.on("audit", (result) => audits.push(result));
  const reloadHost = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, seeds) => hostOptions(clock, kept, undefined, seeds),
  });
  await host.start();
  await until(() => [host, guest].every((r) => viewOf(r)?.hand.length === 13));
  await settleDevices(host as never, guests as never);
  const beforePass = structuredClone(store.load());

  pass(guest);
  await until(() => host.match?.actionLog().at(-1)?.seat === 1);
  await settleDevices(host as never, guests as never);

  const { load } = store;
  store.load = () => beforePass;
  // 다시 이어진 참가자 기기는 앞서 넘긴 것을 다시 보낸다. 방장이 먼저 넘길 때까지 늦게 닿게 한다
  const guestPass = hostSwallows(guest as never, "pass");
  const back = await reloadHost();
  store.load = load;
  closeWhenDone(back);
  await until(() => guestPass.count() === 1);
  pass(back);
  await until(() => back.match?.actionLog().at(-1)?.seat === 0);
  guestPass.release();
  await inPlay(back, guest);
  await settleDevices(back as never, guests as never);

  back.abandon();
  await verdictIn({ host: back, guests, clock } as never, audits);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([
    {
      ok: true,
      unchecked:
        "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.",
    },
  ]);
});
