// @vitest-environment node
/**
 * 원카드 암호화방: 게임이 끝나기 전에 방장이 열쇠를 모두 달라고 하는 경우. 참가자는 다음 한 걸음으로 끝날 수 있는 화면이
 * 아니면 내지 않는다. 파산으로 끝나는 정직한 게임은 짚지 않는다. 냈으면 약속대로 끝냈는지는 `promised-end.test.ts`가 본다
 */
import { ASKED_TOO_EARLY } from "@game/fair-play";
import type { OnecardState, OnecardView } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { countsOpenedKeys } from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardRoomKit } from "./fair-table";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

/** 방장 프로그램: 열쇠를 모두 달라고 한다 */
const asksForAll = (host: AnyHost) =>
  (host as unknown as { send(m: unknown): void }).send({
    t: "fp",
    k: "all",
    deal: 1,
  });

async function start(rules: object = SHORT_RULES, kit = shortKit) {
  const room = await setupHwatu({
    kit,
    rules,
    guests: 1,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = room.guests[0] as AnyGuest;
  const opened = countsOpenedKeys(guest);
  await room.host.start();
  await until(() => guest.match !== null, "첫 화면");
  return { ...room, guest, opened };
}

describe("원카드 암호화방: 게임이 끝나기 전의 열쇠", () => {
  it("다음 걸음에 끝날 수 없을 때 달라고 하면 내지 않고, 다음 화면을 보고 알린다", async () => {
    const { host, guest, incidents, opened } = await start();
    asksForAll(host);
    await playToEnd(host, guest, incidents);
    expect(incidents[0]).toMatchObject({ seat: 0, reason: ASKED_TOO_EARLY });
    expect(opened()).toBe(0);
  });

  it("파산으로 끝난 정직한 게임은 짚지 않는다", async () => {
    const { host, guest, incidents, audits } = await start(
      { ...SHORT_RULES, bankruptAt: 15 },
      onecardRoomKit,
    );
    const raw = () => host.match?.rawState() as OnecardState;
    // 둘 다 먹기만 해 먼저 열다섯 장이 된 사람이 파산한다
    while (raw().phase !== "over" && incidents.length === 0) {
      const { version } = raw();
      await until(() => {
        if (raw().version !== version || incidents.length > 0) return true;
        for (const { match } of [host, guest]) {
          const view = match?.current() as OnecardView | undefined;
          if (view?.decision === "turn") match?.submit({ type: "draw" });
        }
        return false;
      }, "다음 걸음");
    }
    void host.finish();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(raw().bankrupt).toHaveLength(1);
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });
});
