// @vitest-environment node
// 민화투 암호화방: 참가자가 낸 카드의 거절. 거짓이면 게임 끝 검증이 짚고(net/rejection.ts), 열쇠가 늦어 거절한 정직한
// 방장은 짚지 않는다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { type MinhwatuView, STANDARD_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  playHwatu,
  setupHwatu,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { FALSE_REJECTION } from "@/net/rejection";
import { holdsFromHost, hostRejects } from "@/net/unopened-round-fixture";

import { minhwatuRoomKit } from "./fair-table";

/** 한 판짜리 게임을 끝까지 둔 검증 결과. 참가자는 거절된 카드를 손에 남겨 두었다가 맨 마지막에 낸다 */
async function playGame(
  prepare: (
    host: AnyHost,
    guest: AnyGuest,
    clock: { advance(ms: number): void },
  ) => (() => void) | undefined,
) {
  const { host, guests, incidents, audits, clock } = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const tick = prepare(host, guest, clock);
  let last: string | null = null;
  let refused: string | null = null;
  guest.on("rejected", () => {
    refused = last;
  });
  await host.start();
  await playHwatu({
    host,
    guests,
    bot: {
      name: "minhwatu-keeps-refused",
      decide: (view: MinhwatuView, rng) => {
        const rest = view.hand.filter((c) => c !== refused);
        const action = minhwatuBeginnerBot.decide(
          rest.length > 0 ? { ...view, hand: rest } : view,
          rng,
        );
        if (view.seat === 1 && action.type === "play") last = action.card;
        return action;
      },
    },
    incidents,
    ...(tick ? { tick } : {}),
    done: () => audits.length > 0,
  });
  return { incidents, audits };
}

describe("민화투 암호화방: 낸 카드의 거절", () => {
  it("받아들여야 할 카드를 거절하면 짚는다", async () => {
    let lies = { count: () => 0 };
    const { incidents, audits } = await playGame((host, guest) => {
      lies = hostRejects(host, guest, "play");
      return undefined;
    });
    expect(lies.count()).toBe(1);
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
  });

  it("열쇠가 늦어 거절된 카드를 다시 내도 정직한 방장을 짚지 않는다", async () => {
    const errors: string[] = [];
    const { incidents, audits } = await playGame((_host, guest, clock) => {
      const line = holdsFromHost(
        guest,
        (m) => m.k === "keys" && m.reason === "play",
      );
      guest.on("rejected", (error) => {
        errors.push(error);
        line.release();
      });
      return () => {
        if (line.count() > 0 && errors.length === 0) clock.advance(15_000);
      };
    });
    expect(errors).toHaveLength(1);
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });
});
