// @vitest-environment node
/** 참가자가 방장에게 보낸 행동이 연결은 살아 있는데 닿지 못하고 사라졌다 */
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { type OmokView, STANDARD_RULES } from "@game/omok-engine";
import { expect, it } from "vitest";

import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

const bot = omokBotFor(0);

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

it("방장과의 연결만 닫고 다시 들어가, 사라진 행동을 다시 보낸다", async () => {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const random = roomRandom("guest-send-failed");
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
  const wire = net.join("g");
  const cuts: string[] = [];
  let failed: (peerId: string, message: unknown) => void = () => {};
  const lost: unknown[] = [];
  let losing = false;
  const guest = new GuestRoom({
    kit: omokKit,
    transport: {
      ...wire,
      send: (message, to) => {
        if (losing && (message as { t?: string }).t === "action")
          lost.push(message);
        else wire.send(message, to);
      },
      onSendFailed: (handler) => {
        failed = handler;
      },
      cut: (peerId) => {
        cuts.push(peerId);
        net.disconnect("g");
      },
    },
    clock,
    name: "손님",
    token: null,
    testRandom: random.guest(0),
  });
  closeWhenDone(host, [guest]);
  await until(() => guest.seat !== null, "자리");
  await host.start();
  await until(() => guest.match !== null, "대국");
  const hostView = host.match?.current() as OmokView;
  if (hostView.decision) host.match?.submit(bot.decide(hostView, { seed: 1 }));
  const view = () => guest.match?.current() as OmokView;
  await until(() => view().decision !== null, "참가자 차례");
  const guestMoves = () =>
    (host.match?.actionLog() ?? []).filter((e) => e.seat === 1).length;

  losing = true;
  guest.match?.submit(bot.decide(view(), { seed: 2 }));
  losing = false;
  failed("다른 참가자", lost[0]);
  expect(cuts).toEqual([]);

  failed("host", lost[0]);
  expect(cuts).toEqual(["host"]);
  await until(() => host.lobby().seats[1]?.connected === false, "끊김");
  expect(guestMoves()).toBe(0);
  net.reconnect("g");
  await until(() => guestMoves() === 1, "다시 보낸 행동");
});
