// @vitest-environment node
/** 더미는 앞 행동의 화면을 보낸 뒤에 연다. 참가자가 받은 차례로 본다 */
import { expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { DECK_TOO_EARLY } from "@/net/release-check";

import { until } from "./fair-room-fixture";
import { openTable, TABLES } from "./two-round-fixture";

interface Wire {
  t?: string;
  k?: string;
  view?: { decision: unknown };
}
type Transport = { send(message: Wire, to?: string): void };

it.each(TABLES)(
  "$name: 앞 화면보다 더미를 먼저 연 방장을 짚는다",
  async (table) => {
    const { host, guest, clock, viewOf, play } = await openTable(table);
    const { transport } = host as unknown as { transport: Transport };
    const send = transport.send.bind(transport);
    let held: [Wire, string | undefined][] = [];
    let early = false;
    const release = () => {
      const screens = held;
      held = [];
      for (const [screen, to] of screens) send(screen, to);
    };
    transport.send = (message, to) => {
      // 참가자가 둘 것이 없는 화면은 맡아 두었다가 더미를 연 뒤에 보낸다. 더미를 열지 않으면 다음 것보다 먼저 보낸다.
      if (!early && message.t === "snapshot" && !message.view?.decision) {
        held.push([message, to]);
        return;
      }
      if (!message.k) release();
      send(message, to);
      if (message.k !== "deck" || held.length === 0) return;
      early = true;
      release();
    };
    const audits: AuditResult[] = [];
    guest().on("audit", (result) => audits.push(result));
    let idle = 0;
    // 열 더미가 없어 모두 기다리기만 하면 맡아 둔 화면을 보낸다. 첫 판을 마치면 그만둔다.
    await play(() => {
      const busy = [host, guest()].some((r) => r.fair?.device.busy());
      idle = busy || held.length === 0 ? 0 : idle + 1;
      if (idle > 5) release();
      return viewOf(host)?.roundNumber === 2;
    });
    expect(early).toBe(true);
    host.abandon();
    await until(() => {
      clock.advance(1_000);
      return audits.length > 0;
    }, "게임 끝 검증");
    expect(audits).toEqual([{ ok: false, reason: DECK_TOO_EARLY }]);
  },
);
