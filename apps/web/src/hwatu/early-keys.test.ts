// @vitest-environment node
/**
 * 화투 암호화방: 판이 끝나기 전에 방장이 열쇠를 모두 달라고 하는 경우. 판이 끝나야 여는 게임(고스톱·민화투)은 바로 짚고,
 * 끝나는 걸음 전에 여는 나이롱뽕은 다음 걸음에 끝날 수 없으면 내지 않는다. 받아 갔으면 게임 끝에 짚는다
 */
import {
  ASKED_TOO_EARLY,
  type EndPromise,
  hwatuDealId,
  PROMISE_NOT_MINE,
} from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  actsAsOldHost,
  countsOpenedKeys,
  forgesOneSnapshot,
  holdsFromHost,
} from "@/net/unopened-round-fixture";
import { nyrongppongFair } from "@/nyrongppong/fair";

import {
  type AnyGuest,
  type AnyHost,
  setupHwatu,
  until,
} from "./fair-room-fixture";
import {
  openNyrongppong,
  reloadGuest,
  shown,
} from "./nyrongppong-reload-guest-fixture";

/** 방장 프로그램: 첫 판의 열쇠를 모두 달라고 한다 */
const asksForAll = (host: AnyHost, end?: EndPromise) =>
  (host as unknown as { send(m: unknown): void }).send({
    t: "fp",
    k: "all",
    deal: hwatuDealId(1, 0),
    ...(end ? { end } : {}),
  });

describe("화투 암호화방: 판이 끝나기 전의 열쇠", () => {
  it.each([
    ["고스톱", gostopRoomKit, GOSTOP3_RULES, gostopBeginnerBot],
    ["민화투", minhwatuRoomKit, MINHWATU_RULES, minhwatuBeginnerBot],
  ])(
    "%s: 방장이 열쇠를 모두 달라고 하면 내지 않고 바로 알린다",
    async (_name, kit, rules, bot) => {
      const { host, guests, incidents } = await setupHwatu({
        kit,
        rules,
        guests: 1,
        bot,
        botLevel: 0,
        HostRoom: HostRoom as never,
        GuestRoom: GuestRoom as never,
      });
      const guest = guests[0] as AnyGuest;
      const opened = countsOpenedKeys(guest);
      await host.start();
      await until(() => guest.match !== null, "첫 화면");
      asksForAll(host);
      await until(() => incidents.length > 0, "참가자 알림");
      expect(incidents[0]).toMatchObject({ seat: 0, reason: ASKED_TOO_EARLY });
      expect(opened()).toBe(0);
    },
  );
});

describe("나이롱뽕 암호화방: 판이 끝나기 전의 열쇠", () => {
  async function start() {
    const room = await openNyrongppong("nyrongppong-guest-first");
    const opened = countsOpenedKeys(room.guest);
    return { ...room, opened };
  }

  it("다음 걸음에 끝날 수 없는 화면에서는 달라고 해도 내지 않는다", async () => {
    const { host, guest, incidents, opened, play } = await start();
    const heard: string[] = [];
    guest.on("chat", (m) => heard.push(m.text));
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    // 버린 카드에 뽕을 부를지 묻는 때: 더미가 남았고 손패가 두 장인 사람이 없어 이 걸음으로는 끝나지 않는다
    await play(() => shown(guest)?.phase === "call");
    const at = host.match?.actionLog().length ?? 0;
    asksForAll(host, { at, seat: 0, action: { type: "stop" } });
    // 뒤에 보낸 말이 닿았으면 앞선 요청도 처리했다
    host.chat("안녕하세요");
    await until(() => heard.length > 0, "방장의 말");
    await guest.fair?.device.settled();
    expect(shown(guest)?.phase).toBe("call");
    expect(incidents).toEqual([]);
    expect(opened()).toBe(0);
  });

  it("끝날 수 있는 화면이어도, 약속 없이 달라고 하면 내지 않고 방장이 새로고침해야 한다고 보인다", async () => {
    const { host, guest, store, incidents, opened, play } = await start();
    actsAsOldHost(host as never, store as never);
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    // 방장이 여섯 장을 들고 버릴 차례: 참가자는 약인지 모른다
    await play(() => {
      const seen = shown(guest);
      return (
        shown(host)?.phase === "discard" &&
        seen?.phase === "discard" &&
        seen.turn === 0 &&
        nyrongppongFair.revealBeforeEnd?.(seen) === true
      );
    });
    const stuck: boolean[] = [];
    guest.fair?.coordinator.keyWait?.onChange((_, oldHost) =>
      stuck.push(oldHost),
    );
    asksForAll(host);
    await until(() => stuck.length > 0, "예전 화면 안내");
    await guest.fair?.device.settled();
    expect(stuck).toEqual([true]);
    expect(incidents).toEqual([]);
    expect(opened()).toBe(0);
  });

  it("참가자가 새로고침한 뒤에도, 하지 않은 행동을 약속하면 열쇠를 내지 않고 알린다", async () => {
    const room = await start();
    const { host, guest, incidents, play } = room;
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    await play(() => shown(guest)?.phase === "call");
    const { fresh } = await reloadGuest(room, guest);
    const opened = countsOpenedKeys(fresh as never);
    const at = host.match?.actionLog().length ?? 0;
    asksForAll(host, { at, seat: 1, action: { type: "stop" } });
    await until(() => incidents.length > 0, "참가자 알림");
    expect(incidents[0]).toMatchObject({ seat: 0, reason: PROMISE_NOT_MINE });
    expect(opened()).toBe(0);
  });

  it("끝날 수 있는 화면을 지어내 받아 가면, 참가자가 새로고침했어도 게임 끝에 짚는다", async () => {
    const room = await start();
    const { host, guest, guests, incidents, opened, play } = room;
    const forged = forgesOneSnapshot(host as never, (view, events) => {
      // 참가자 차례의 화면을 바꾸면 참가자가 두지 못해 판이 멈춘다
      if (view.decision) return null;
      return { view: { ...view, phase: "call", deckCount: 0 }, events };
    });
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    await play(() => forged.done());
    const at = host.match?.actionLog().length ?? 0;
    asksForAll(host, { at, seat: 0, action: { type: "stop" } });
    await until(() => opened() > 0, "참가자 열쇠");
    // 판이 정말 끝날 때 다시 달라고 하면 약속을 바꾼 것이 드러나니 보내지 않는다
    holdsFromHost(host as never, (m) => m.k === "all");
    // 새로고침하면 받은 화면 목록은 사라지고, 열쇠를 내게 한 화면만 남는다
    const { fresh, audits } = await reloadGuest(room, guest);
    guests[0] = fresh as never;
    await play(() => shown(host)?.phase === "gameOver");
    expect(incidents).toEqual([]);
    host.finish();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([
      {
        ok: false,
        reason: "방장이 실제 진행과 다른 화면을 보내 카드를 미리 열게 했어요.",
      },
    ]);
  });
});
