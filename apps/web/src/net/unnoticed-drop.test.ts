// @vitest-environment node
/** 방장이 모르는 사이 참가자와의 연결이 끊겼다 이어졌다. 그사이 방장이 둔 수를 참가자가 받아야 한다 */
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { type OmokView, STANDARD_RULES } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

const random = roomRandom("unnoticed-drop");
const bot = omokBotFor(0);

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

describe("일반방: 방장이 끊김을 모른다", () => {
  it.each([
    ["참가자만 끊김을 알아챘다", "self"],
    ["둘 다 모르고 연결만 바뀌었다", "none"],
  ] as const)(
    "%s: 다시 이어지면 놓친 수를 받아 이어 두고, 검증을 통과한다",
    async (_name, noticed) => {
      const net = new MemoryNetwork();
      const clock = new ManualClock();
      const host = new HostRoom({
        kit: omokKit,
        transport: net.join("host"),
        clock,
        hostName: "방장",
        rules: STANDARD_RULES,
        revealTimeoutMs: 500,
        bot,
        botLevel: 0,
        testRandom: random.host,
      });
      const guest = new GuestRoom({
        kit: omokKit,
        transport: net.join("g"),
        clock,
        name: "손님",
        token: null,
        testRandom: random.guest(0),
      });
      closeWhenDone(host, [guest]);
      const audits: AuditResult[] = [];
      guest.on("audit", (r) => audits.push(r));
      await until(() => guest.seat !== null, "자리");
      await host.start();
      await until(() => guest.match !== null, "대국");
      const log = () => host.match?.actionLog() ?? [];
      const guestView = () => guest.match?.current() as OmokView;

      const hostView = () => host.match?.current() as OmokView;
      // 참가자가 먼저 두는 판이다
      guest.match?.submit(bot.decide(guestView(), { seed: 3 }));
      await until(() => hostView().decision !== null, "방장 차례");
      await until(() => guest.match?.awaiting() === false, "첫 수의 결과");

      net.disconnect("g", noticed);
      host.match?.submit(bot.decide(hostView(), { seed: 1 }));
      expect(log().map((e) => e.seat)).toEqual([1, 0]);
      expect(host.lobby().seats[1]?.connected).toBe(true);
      net.reconnect("g");

      await until(() => guestView().decision !== null, "참가자 차례");
      guest.match?.submit(bot.decide(guestView(), { seed: 2 }));
      await until(() => log().length === 3, "참가자가 둔 수");
      host.match?.submit({ type: "resign" });
      await until(() => audits.length > 0, "게임 끝 검증");
      expect(audits).toEqual([{ ok: true }]);
    },
  );
});
