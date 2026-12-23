// @vitest-environment node
/**
 * 원카드 암호화방: 방장이 참가자의 외침을 삼키고 발표하지 않는다. 외침은 보낸 행동이 아니라 청구 통로로 가므로, 행동
 * 견주기가 아니라 청구의 빠뜨림 이의(`net/claim-hub.ts`)가 짚는다. 발표하고 기록에서만 뺀 것은 fair-room.test.ts
 */
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { CLAIM_RULES, isClaimWire } from "@/net/claim";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardRoomKit } from "./fair-table";

describe("원카드 암호화방: 방장이 외침을 삼키기", () => {
  it("발표하지 않은 외침은 유예가 지나면 보낸 사람이 짚는다", async () => {
    const { host, guests, incidents, clock } = await setupHwatu({
      kit: onecardRoomKit,
      rules: { ...STANDARD_ONECARD_RULES, players: 2 },
      guests: 1,
      bot: toKitBot(onecardBotFor(1)),
      botLevel: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const [guest] = guests;
    if (!guest) throw new Error("참가자가 없다");
    await host.start();
    await until(() => guest.match !== null && guest.claims !== null, "첫 화면");
    // 방장이 외침만 못 받은 척하고 핑에는 답하는 것과, 외침만 빼고 보내는 것은 참가자에게 똑같이 보인다
    const { transport } = guest as unknown as { transport: Transport };
    const send = transport.send.bind(transport);
    transport.send = (message, to) => {
      if (!isClaimWire(message) || message.kind !== "claim") send(message, to);
    };
    const view = guest.match?.current() as OnecardView;
    expect(guest.claims?.claim({}, { seen: view.turnNo })).not.toBeNull();
    // 망은 지연이 없지만 핑과 답은 마이크로태스크로 오가, 유예가 지날 때까지 나눠 옮긴다
    let passed = 0;
    await until(() => {
      if (incidents.length > 0) return true;
      clock.advance(100);
      passed += 100;
      return false;
    }, "이의");
    expect(passed).toBeGreaterThanOrEqual(CLAIM_RULES.graceMs);
    expect(incidents[0]).toMatchObject({
      reporter: 1,
      seat: 0,
      reason: `방장이 1번 자리의 청구(${view.turnNo}번 판)를 발표하지 않았어요.`,
    });
  });
});
