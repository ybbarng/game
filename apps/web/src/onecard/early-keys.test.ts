// @vitest-environment node
/**
 * 원카드 암호화방: 게임이 끝나기 전에 방장이 열쇠를 모두 달라고 하는 경우. 참가자는 다음 한 걸음으로 끝날 수 있는 화면이
 * 아니면 내지 않고, 화면으로는 알 수 없어 냈더라도 게임 끝에 진짜 카드로 짚는다. 파산으로 끝나는 정직한 게임은 짚지 않는다
 */
import { ASKED_TOO_EARLY, KEY_WAIT_MS } from "@game/fair-play";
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
import { onecardFair } from "./fair";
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

  it("화면으로는 끝날 수도 있어 냈더라도, 진짜 카드로는 끝날 수 없던 때면 게임 끝에 짚는다", async () => {
    // 15장 파산이면 헛외침 벌칙이 몰려 끝날 수도 있는 화면이 자주 나온다
    const { host, guest, incidents, audits, opened } = await start({
      ...SHORT_RULES,
      bankruptAt: 15,
    });
    const { endsNext } = onecardFair;
    let asked = false;
    await playToEnd(host, guest, incidents, async (state) => {
      const seen = guest.match?.current() as OnecardView;
      if (asked || seen.version !== state.version) return;
      // 참가자가 한 장 남은 방장 차례: 끝나려면 한 걸음이 더 있어야 한다
      if (state.turn !== 0 || seen.hand.length !== 1) return;
      if (!endsNext.view(seen) || endsNext.state(state)) return;
      asked = true;
      asksForAll(host);
      await until(() => opened() > 0, "참가자 열쇠");
    });
    expect(asked).toBe(true);
    void host.finish();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([
      {
        ok: false,
        reason: "방장이 판이 끝날 수 없는 때에 모든 열쇠를 미리 받아 갔어요.",
      },
    ]);
  });

  it("열쇠가 늦어 끝내는 걸음을 물리고 다른 수로 이어 간 정직한 게임은 짚지 않는다", async () => {
    const { host, guest, clock, incidents, audits } = await start();
    const raw = () => host.match?.rawState() as OnecardState;
    const { transport } = guest;
    const send = transport.send.bind(transport);
    const held: (() => void)[] = [];
    let late = true;
    transport.send = (m, to) => {
      const { reason } = m as { reason?: unknown };
      if (late && reason === "audit") held.push(() => send(m, to));
      else send(m, to);
    };
    let refused = false;
    host.onOwnError(() => {
      refused = true;
    });
    guest.on("rejected", () => {
      refused = true;
    });
    const first = playToEnd(host, guest, incidents, undefined, () => refused);
    await until(() => held.length > 0, "늦는 참가자 열쇠");
    clock.advance(KEY_WAIT_MS);
    await first;
    expect(raw().phase).toBe("play");
    late = false;
    for (const deliver of held) deliver();
    // 끝내려던 사람이 이번에는 카드를 먹는다
    const { version, turn, reshuffles } = raw();
    (turn === 0 ? host : guest).match?.submit({ type: "draw" });
    await until(() => raw().version !== version, "이어 간 걸음");
    await playToEnd(host, guest, incidents);
    // 모두 연 뒤에 다시 섞은 더미도 열쇠를 다시 받아 확인한다
    expect(raw().reshuffles).toBe((reshuffles ?? 0) + 1);
    void host.finish();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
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
