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
import { hostRejects, losesUntilBack } from "@/net/unopened-round-fixture";

import { gostopRoomKit } from "./fair-table";

/** 이 씨앗이면 첫 판에서 참가자가 가장 먼저 고·스톱을 고른다 */
const GUEST_SCORES_FIRST = "gostop-guest-scores-2";

/** 참가자의 첫 「스톱」이 거절돼 「고」를 부르고, 첫 판이 끝난 뒤 방장이 그만둔 게임의 검증 결과 */
async function rejectedStop(
  claim?: (at: number) => Record<string, unknown>,
  /**
   * 방장이 연결을 끊었다 잇는 때. `early`는 「스톱」을 받는 순간 끊고, 이어지면 화면보다 먼저 그것을 `resuming`으로
   * 거절한다(기기가 「스톱」을 다시 보내기 전이다)
   */
  cut?: "first" | "stop" | "early",
) {
  const { net, host, guests, incidents, audits } = await setupHwatu({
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
  // 첫 「스톱」이 닿기 전에 방장이 연결을 끊는다. 다시 이어지면 참가자 기기가 한 번 더 보낸다
  let stop: Record<string, unknown> | null = null;
  const line = losesUntilBack(guest, (m) => {
    if (cut !== "stop" && cut !== "early") return false;
    if ((m.action as { type?: string })?.type !== "stop") return false;
    stop = m;
    return true;
  });
  let early = 0;
  if (cut === "early") {
    const { transport } = host as unknown as {
      transport: { send(message: unknown, to?: string): void };
    };
    const send = transport.send.bind(transport);
    transport.send = (message, to) => {
      send(message, to);
      if ((message as { t?: string }).t !== "welcome" || !stop || early > 0)
        return;
      early++;
      const { nth, id } = stop;
      send({ t: "rejected", error: "", nth, id, at: 0, why: "resuming" }, to);
    };
  }
  const refused = () => lies.count() + early;
  /** 방장이 참가자와의 연결을 끊었다 잇는다 */
  const cutAndBack = async () => {
    const states: string[] = [];
    const off = guest.on("connection", (s) => states.push(s));
    net.disconnect("g0");
    await until(() => states.includes("reconnecting"), "끊김");
    line.back();
    net.reconnect("g0");
    await until(() => states.includes("connected"), "다시 이어짐");
    off();
  };
  await host.start();
  const view = () => guest.match?.current() as GostopView | undefined;
  const play = (done: () => boolean) =>
    playHwatu({
      host,
      guests,
      bot: {
        name: "gostop-stops",
        decide: (v: GostopView, rng) =>
          v.decision?.kind === "goStop"
            ? { type: refused() > 0 ? "go" : "stop" }
            : gostopBeginnerBot.decide(v, rng),
      },
      incidents,
      done,
    });
  if (cut === "first") await until(() => guest.match !== null, "첫 화면");
  if (cut === "stop" || cut === "early") await play(() => line.count() > 0);
  if (cut) await cutAndBack();
  await play(() => view()?.phase === "roundEnd");
  expect(incidents).toEqual([]);
  expect(refused()).toBe(1);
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

  for (const why of ["busy", "resuming", "stopped"])
    it(`앞서 한 번 끊었다 이은 뒤 ${why}라고 하면 짚는다`, async () => {
      expect(await rejectedStop(() => ({ why }), "first")).toEqual([
        { ok: false, reason: FALSE_REJECTION },
      ]);
    });

  it("「스톱」을 받는 순간 끊고, 이어진 뒤 다시 온 것을 거절하면 짚는다", async () => {
    expect(await rejectedStop(undefined, "stop")).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });

  it("「스톱」을 받는 순간 끊고, 이어지자마자 이어 가는 중이라며 거절하면 짚는다", async () => {
    expect(await rejectedStop(undefined, "early")).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });
});
