// @vitest-environment node
/**
 * 고스톱 암호화방: 방장이 참가자의 「스톱」을 거짓으로 거절해 「고」를 고르게 한다. 고·스톱은 내 차례의 결정이라 그사이 기록을
 * 늘릴 사람이 없다. 방장이 기록 길이를 어떻게 말해도 게임 끝 검증이 짚는다(net/rejection.ts)
 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES, type GostopView } from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { playHwatu, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { FALSE_REJECTION } from "@/net/rejection";
import { hostRejects } from "@/net/unopened-round-fixture";

import { gostopRoomKit } from "./fair-table";

/** 이 씨앗이면 첫 판에서 참가자가 가장 먼저 고·스톱을 고른다 */
const GUEST_SCORES_FIRST = "gostop-guest-scores-2";

/** 참가자의 첫 「스톱」이 거절돼 「고」를 부르고, 첫 판이 끝난 뒤 방장이 그만둔 게임의 검증 결과 */
async function rejectedStop(claim?: (at: number) => Record<string, unknown>) {
  const { host, guests, incidents, audits } = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...GOSTOP3_RULES, rounds: 2 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: GUEST_SCORES_FIRST,
  });
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const lies = hostRejects(host, guest, "stop", claim);
  await host.start();
  const view = () => guest.match?.current() as GostopView | undefined;
  await playHwatu({
    host,
    guests,
    bot: {
      name: "gostop-stops",
      decide: (v: GostopView, rng) =>
        v.decision?.kind === "goStop"
          ? { type: lies.count() > 0 ? "go" : "stop" }
          : gostopBeginnerBot.decide(v, rng),
    },
    incidents,
    done: () => view()?.phase === "roundEnd",
  });
  expect(lies.count()).toBe(1);
  host.abandon();
  await until(() => audits.length === 1, "게임 끝 검증");
  return audits;
}

describe("고스톱 암호화방: 고친 방장이 「스톱」을 거짓으로 거절하기", () => {
  it("엔진이 거절했다고 하면 짚는다", async () => {
    expect(await rejectedStop()).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });

  it("다른 행동이 먼저 들어갔다고 하면 짚는다", async () => {
    expect(await rejectedStop((at) => ({ at: at + 1 }))).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });
});
