// @vitest-environment node
/**
 * 원카드 암호화방: 판 끝 검증은 발표의 판 번호가 게임의 마지막 판보다 크면 방장을 짚는다. 방장이 새로고침해 이어 두거나
 * 한 판 더를 해도 정직한 방장은 짚이지 않는다(일반방은 room-last-board.test.ts). 도중에 그만둔 암호화방 게임은 판 번호를
 * 견주지 않으므로 끝까지 둔다
 */
import type { OnecardState } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  hwatuHostOptions,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { RACE_GATHER } from "@/net/claim-race";
import { closeWhenDone } from "@/net/close-when-done";
import { settleDevices } from "@/net/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";

import { onecardBotFor, toKitBot } from "./bots";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

const options = {
  kit: shortKit,
  rules: SHORT_RULES,
  bot: toKitBot(onecardBotFor(1)),
  botLevel: 1,
};

async function setup() {
  const room = await setupHwatu({
    ...options,
    guests: 1,
    hostStore: true,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { clock, audits, incidents } = room;
  const guest = room.guests[0] as AnyGuest;

  /** 참가자가 외치고 발표를 받는다. 발표의 판 번호를 돌려준다 */
  const shout = async () => {
    const heard: number[] = [];
    const off = guest.claims?.onResolved((r) => heard.push(r.at));
    expect(guest.claims?.claim({})).not.toBeNull();
    await until(() => {
      if (heard.length > 0) return true;
      clock.advance(RACE_GATHER.maxMs);
      return false;
    }, "발표");
    off?.();
    return heard[0] as number;
  };
  const audited = async (count: number) => {
    await until(() => {
      if (audits.length === count) return true;
      clock.advance(500);
      return false;
    }, "판 끝 검증");
  };
  /** 누군가 한 장이 되면 외치고 끝까지 둔다. 발표의 판 번호와 게임의 마지막 판을 돌려준다 */
  const playOut = async (host: AnyHost) => {
    const count = audits.length + 1;
    let at: number | null = null;
    await playToEnd(host, guest, incidents, async (state) => {
      if (at === null && state.hands.some((h) => h.length === 1))
        at = await shout();
    });
    const end = host.match?.rawState() as OnecardState;
    void host.finish();
    await audited(count);
    return { at, last: end.turnNo };
  };
  await room.host.start();
  await until(() => guest.match !== null && guest.claims !== null, "첫 화면");
  return { ...room, guest, shout, audited, playOut };
}

describe("원카드 암호화방: 마지막 카드 직전에 발표한 외침", () => {
  it("방장이 새로고침해 이어 둔 게임도 판 끝 검증을 통과한다", async () => {
    const t = await setup();
    await settleDevices(t.host, [t.guest]);
    t.net.disconnect("host");
    if (!t.store || !t.tab) throw new Error("방장 저장소가 없다");
    t.tab.reload(t.host);
    const restore = t.store.load();
    if (!restore) throw new Error("남긴 방이 없다");
    const second = new HostRoom({
      transport: t.net.join("host-2"),
      ...hwatuHostOptions({
        ...options,
        clock: t.clock,
        store: reloadTab(t.store).store,
        random: t.random.child("reloaded"),
      }),
      restore,
    } as never) as AnyHost;
    closeWhenDone(second);
    second.onIncident((n) => t.incidents.push(n));
    await until(
      () => second.lobby().seats[1]?.connected === true,
      "다시 이어짐",
    );
    const { at, last } = await t.playOut(second);
    expect(at).toBe(last - 2);
    expect(t.audits).toEqual([{ ok: true }]);
    expect(t.incidents).toEqual([]);
  });

  it("앞 게임에서 외친 뒤 한 판 더를 끝까지 둬도 판 끝 검증을 통과한다", async () => {
    const t = await setup();
    await t.shout();
    t.host.abandon();
    await t.audited(1);
    await settleDevices(t.host, [t.guest]);
    await t.host.rematch();
    await until(
      () => t.guest.match !== null && t.guest.gameNo === 2,
      "한 판 더",
    );
    const { at, last } = await t.playOut(t.host);
    expect(at).toBe(last - 2);
    expect(t.audits).toEqual([{ ok: true }, { ok: true }]);
    expect(t.incidents).toEqual([]);
  });
});
