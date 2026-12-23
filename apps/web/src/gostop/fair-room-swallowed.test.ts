// @vitest-environment node
/**
 * 고스톱 암호화방: 방장이 내 고·스톱을 삼킨다. 고·스톱은 내 차례의 결정이라 삼키면 판이 거기서 멈춘다. 방장이 다른
 * 답을 지어내 이어 가면 짚고, 그 자리에서 그만두면 짚지 못하지만 그 판은 점수가 없다(docs/13 4절의 남은 한계)
 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES, type GostopView } from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { playHwatu, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { hostSwallows } from "@/net/unopened-round-fixture";

import { gostopRoomKit } from "./fair-table";

/** 이 씨앗이면 첫 판에서 참가자가 가장 먼저 고·스톱을 고른다 */
const GUEST_SCORES_FIRST = "gostop-guest-scores-2";

/** 첫 판에서 참가자가 「스톱」을 보내고 방장이 그것을 삼킨 데까지 */
async function swallowedStop() {
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...GOSTOP3_RULES, rounds: 2 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: GUEST_SCORES_FIRST,
  });
  const { host, guests, incidents } = room;
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const swallowed = hostSwallows(guest, "stop");
  await host.start();
  const view = () => guest.match?.current() as GostopView | undefined;
  await playHwatu({
    host,
    guests,
    bot: {
      name: "gostop-stops",
      decide: (v: GostopView, rng) =>
        v.decision?.kind === "goStop"
          ? { type: "stop" }
          : gostopBeginnerBot.decide(v, rng),
    },
    incidents,
    done: () => swallowed.count() > 0 || view()?.phase === "roundEnd",
  });
  expect(swallowed.count()).toBe(1);
  return { ...room, view };
}

describe("고스톱 암호화방: 방장이 「스톱」을 삼키기", () => {
  it("방장이 「고」를 부른 것으로 지어내고 그만두면 짚는다", async () => {
    const { host, audits } = await swallowedStop();
    const steps = () => host.match?.actionLog().length ?? 0;
    const before = steps();
    host.match?.submitAs(1, { type: "go" });
    await until(() => steps() > before, "지어낸 「고」");
    host.abandon();
    await until(() => audits.length === 1, "게임 끝 검증");
    expect(audits).toEqual([
      { ok: false, reason: "기록 속 내 행동이 내가 보낸 것과 달라요." },
    ]);
  });

  it("방장이 그 자리에서 그만두면 짚지 못하지만, 그 판은 결과도 점수도 없다", async () => {
    const { host, audits, view } = await swallowedStop();
    host.abandon();
    await until(() => audits.length === 1, "게임 끝 검증");
    expect(audits).toEqual([{ ok: true }]);
    expect(view()?.phase).toBe("gameOver");
    expect(view()?.result).toBeNull();
    expect(view()?.scores).toEqual([0, 0, 0]);
  });
});
