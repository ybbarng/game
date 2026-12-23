// @vitest-environment node
/**
 * 화투 암호화방: 판이 끝나기 전에 방장이 열쇠를 모두 달라고 하는 경우. 판이 끝나야 여는 게임(고스톱·민화투)은 바로 짚고,
 * 끝나는 걸음 전에 여는 나이롱뽕은 다음 걸음에 끝날 수 없으면 내지 않는다. 받아 갔으면 게임 끝에 짚는다
 */
import { ASKED_TOO_EARLY, hwatuDealId } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  STANDARD_RULES as NYRONGPPONG_RULES,
  type NyrongppongState,
  type NyrongppongView,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  countsOpenedKeys,
  forgesOneSnapshot,
} from "@/net/unopened-round-fixture";
import { nyrongppongFair } from "@/nyrongppong/fair";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  type AnyHost,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";
import { reloadGuest } from "./nyrongppong-reload-guest-fixture";

/** 방장 프로그램: 첫 판의 열쇠를 모두 달라고 한다 */
const asksForAll = (host: AnyHost) =>
  (host as unknown as { send(m: unknown): void }).send({
    t: "fp",
    k: "all",
    deal: hwatuDealId(1, 0),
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

const shown = (room: AnyHost | AnyGuest) =>
  room.match?.current() as NyrongppongView | undefined;

describe("나이롱뽕 암호화방: 판이 끝나기 전의 열쇠", () => {
  async function start() {
    const room = await setupHwatu({
      kit: nyrongppongRoomKit,
      rules: onlineRules({ ...NYRONGPPONG_RULES, players: 2, rounds: 1 }),
      guests: 1,
      bot: nyrongppongBeginnerBot,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      seed: "nyrongppong-guest-first",
    });
    const { host, guests, clock, incidents } = room;
    const guest = guests[0] as AnyGuest;
    const opened = countsOpenedKeys(guest);
    /** 뽕을 부를 사람이 없는 창이면 시계를 끝까지 보낸다 */
    const closeCallWindow = () => {
      const devices = [host, ...guests];
      const state = host.match?.rawState() as NyrongppongState | undefined;
      if (state?.phase !== "call") return;
      if (devices.some((r) => r.fair?.device.busy() || shown(r)?.decision))
        return;
      clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
    };
    const play = (done: () => boolean) =>
      playHwatu({
        host,
        guests,
        bot: nyrongppongBeginnerBot,
        done,
        incidents,
        tick: closeCallWindow,
      });
    return { ...room, guest, opened, play };
  }

  it("다음 걸음에 끝날 수 없는 화면에서는 달라고 해도 내지 않는다", async () => {
    const { host, guest, opened, play } = await start();
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    // 버린 카드에 뽕을 부를지 묻는 때: 더미가 남았고 손패가 두 장인 사람이 없어 이 걸음으로는 끝나지 않는다
    await play(() => shown(guest)?.phase === "call");
    asksForAll(host);
    const waiting = () =>
      (guest.fair as unknown as { requests: { asked: unknown[] } }).requests
        .asked;
    await until(() => waiting().length === 1, "두고 기다리는 요청");
    expect(shown(guest)?.phase).toBe("call");
    expect(opened()).toBe(0);
  });

  it("화면으로는 끝날 수도 있어 냈더라도, 진짜 패로는 끝날 수 없던 때면 판 끝에 짚는다", async () => {
    const { host, guest, incidents, opened, play } = await start();
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    // 방장이 여섯 장을 들고 버릴 차례: 참가자는 약인지 모르지만 방장은 제 손패에 약이 없는 것을 안다
    const { revealBeforeEnd } = nyrongppongFair;
    const hostDiscards = (view: NyrongppongView | undefined) =>
      view?.phase === "discard" && view.turn === 0;
    await play(() => {
      const mine = shown(host);
      const seen = shown(guest);
      if (!mine || !seen || !hostDiscards(mine) || !hostDiscards(seen))
        return false;
      const state = { ...mine, hands: [mine.hand] };
      return (
        revealBeforeEnd?.view(seen) === true &&
        revealBeforeEnd.state(state as unknown as NyrongppongState) === false
      );
    });
    asksForAll(host);
    await until(() => opened() > 0, "참가자 열쇠");
    await play(() => incidents.length > 0);
    expect(incidents[0]).toMatchObject({
      seat: 0,
      reason: "방장이 판이 끝날 수 없는 때에 모든 열쇠를 미리 받아 갔어요.",
    });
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
    asksForAll(host);
    await until(() => opened() > 0, "참가자 열쇠");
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
        reason: "방장이 실제 진행과 다른 화면을 보내 열쇠를 미리 받아 갔어요.",
      },
    ]);
  });
});
