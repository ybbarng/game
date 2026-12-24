// @vitest-environment node
/**
 * 고스톱 암호화방: 끝난 판의 열쇠를 모두에게 받은 방장이 제 열쇠는 내지 않고 게임을 끝낸다. 참가자가 새로고침해 그 판을
 * 처음부터 지켜보지 않았어도 짚는다. 민화투는 판이 끝나면 모든 카드가 이미 열려 있어 숨길 열쇠가 없다
 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { countsOpenedKeys, hidesHostKeys } from "@/net/unopened-round-fixture";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

/** 첫 판이 끝나 참가자가 열쇠를 모두 낸 뒤, 참가자가 새로고침하는 사이 방장이 그만둔다.참가자의 게임 끝 검증을 돌려준다 */
async function quitAfterReload(hides: boolean): Promise<AuditResult[]> {
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: GOSTOP3_RULES,
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { net, clock, random, host, guests, incidents } = room;
  const old = guests[0] as AnyGuest;
  const opened = countsOpenedKeys(old as never);
  if (hides) hidesHostKeys(host as never);
  await host.start();
  await until(() => old.match !== null, "첫 화면");
  await playHwatu({
    host,
    guests,
    bot: gostopBeginnerBot,
    incidents,
    done: () => opened() > 0,
  });
  net.disconnect("g0");
  old.leave();
  // 끊긴 사이 끝나, 돌아온 참가자가 시드를 확인하기도 전에 판 끝 기록이 닿는다.
  host.abandon();
  await host.finish();
  const fresh = new GuestRoom({
    kit: gostopRoomKit,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  const audits: AuditResult[] = [];
  fresh.on("audit", (r) => audits.push(r));
  await until(() => {
    if (audits.length > 0) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  return audits;
}

it("방장이 제 열쇠를 숨기면 짚는다", async () => {
  expect(await quitAfterReload(true)).toEqual([
    { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
  ]);
});

it("방장이 제 열쇠를 냈으면 통과한다", async () => {
  expect(await quitAfterReload(false)).toEqual([{ ok: true }]);
});
