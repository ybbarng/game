// @vitest-environment node
/**
 * 원카드 암호화방: 판 끝 검증은 발표의 판 번호가 게임의 마지막 판보다 크면 방장을 짚는다. 방장이 새로고침해 이어 두거나
 * 한 판 더를 해도 정직한 방장은 짚이지 않는다(일반방은 room-last-board.test.ts)
 */
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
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
import { onecardRoomKit } from "./fair-table";

const options = {
  kit: onecardRoomKit,
  rules: { ...STANDARD_ONECARD_RULES, players: 2, handSize: 5 as const },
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
  const { clock, audits } = room;
  const guest = room.guests[0] as AnyGuest;
  const boards: number[] = [];
  const viewOf = (r: AnyHost | AnyGuest) =>
    r.match?.current() as OnecardView | undefined;

  /** 차례인 사람이 카드를 하나 먹어 판이 하나 넘어간다 */
  const move = async (host: AnyHost) => {
    await until(
      () => [host, guest].some((r) => viewOf(r)?.decision === "turn"),
      "차례",
    );
    const before = viewOf(host)?.turnNo ?? 0;
    const mover = viewOf(host)?.decision === "turn" ? host : guest;
    expect(mover.match?.submit({ type: "draw" }).ok).toBe(true);
    await until(
      () =>
        (viewOf(host)?.turnNo ?? 0) > before &&
        viewOf(guest)?.turnNo === viewOf(host)?.turnNo,
      "다음 판",
    );
  };
  /** 참가자가 외치고 발표를 받은 바로 그 판에서 방장이 게임을 끝낸다 */
  const shoutAndEnd = async (host: AnyHost) => {
    const last = viewOf(host)?.turnNo;
    const off = guest.claims?.onResolved((r) => boards.push(r.at));
    const heard = boards.length;
    expect(guest.claims?.claim({})).not.toBeNull();
    await until(() => {
      if (boards.length > heard) return true;
      clock.advance(RACE_GATHER.maxMs);
      return false;
    }, "발표");
    off?.();
    expect(boards.at(-1)).toBe(last);
    const done = audits.length;
    host.abandon();
    await until(() => {
      if (audits.length > done) return true;
      clock.advance(500);
      return false;
    }, "판 끝 검증");
  };
  await room.host.start();
  await until(() => guest.match !== null && guest.claims !== null, "첫 화면");
  return { ...room, guest, move, shoutAndEnd };
}

describe("원카드 암호화방: 마지막 판에 발표한 외침", () => {
  it("방장이 새로고침해 이어 둔 게임도 판 끝 검증을 통과한다", async () => {
    const t = await setup();
    await t.move(t.host);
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
    await t.move(second);
    await t.shoutAndEnd(second);
    expect(t.audits).toEqual([{ ok: true }]);
    expect(t.incidents).toEqual([]);
  });

  it("앞 게임보다 짧게 끝난 한 판 더도 판 끝 검증을 통과한다", async () => {
    const t = await setup();
    await t.move(t.host);
    await t.move(t.host);
    await t.shoutAndEnd(t.host);
    await settleDevices(t.host, [t.guest]);
    await t.host.rematch();
    await until(
      () => t.guest.match !== null && t.guest.gameNo === 2,
      "한 판 더",
    );
    await t.shoutAndEnd(t.host);
    expect(t.audits).toEqual([{ ok: true }, { ok: true }]);
    expect(t.incidents).toEqual([]);
  });
});
