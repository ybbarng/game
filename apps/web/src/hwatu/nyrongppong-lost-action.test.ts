// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 참가자가 버린 순간에 끊기거나 새로고침했다. 버리기는 한 번만 기록에 들어가고, 게임 끝 검증은 정직한
 * 방장을 짚지 않는다
 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { type Action, STANDARD_RULES } from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { type FairSaved, GuestRoom, type SentAction } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { losesUntilBack } from "@/net/unopened-round-fixture";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { onlineRules } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";
import { reloadGuest } from "./nyrongppong-reload-guest-fixture";

/** 이 씨앗이면 참가자가 선이라 첫 차례에 버린다 */
const GUEST_FIRST = "nyrongppong-guest-first";

const cardOf = (action: Action) =>
  action.type === "discard" ? action.card : null;

/** `card` 말고 다른 카드를 버리는 사람 */
const otherCard = (card: string | null): typeof nyrongppongBeginnerBot => ({
  name: "nyrongppong-other-card",
  decide: (view, rng) =>
    view.decision?.kind === "discard"
      ? {
          type: "discard",
          card: view.hand.find((c) => c !== card) as string,
        }
      : nyrongppongBeginnerBot.decide(view, rng),
});

const openRoom = () =>
  setupHwatu({
    kit: nyrongppongRoomKit,
    rules: onlineRules({ ...STANDARD_RULES, players: 2, rounds: 1 }),
    guests: 1,
    bot: nyrongppongBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: GUEST_FIRST,
  });

/** 참가자가 첫 카드를 버린 데까지. 버리면서 보낸 것 가운데 `lost`에 맞는 것은 사라진다 */
async function discarded(lost: (message: Record<string, unknown>) => boolean) {
  const room = await openRoom();
  const { host, guests, incidents } = room;
  const guest = guests[0] as AnyGuest;
  const line = losesUntilBack(guest, lost);
  await host.start();
  await playHwatu({
    host,
    guests,
    bot: nyrongppongBeginnerBot,
    incidents,
    done: () => line.count() > 0,
  });
  /** 기록에 든 참가자의 버리기 수 */
  const discards = () =>
    (host.match?.actionLog() ?? []).filter(
      (e) => e.seat === 1 && (e.action as Action).type === "discard",
    ).length;
  expect(discards()).toBe(0);
  return { ...room, guest, line, discards };
}

describe("나이롱뽕 암호화방: 버린 순간에 끊긴 참가자", () => {
  it("방장이 버린 카드의 열쇠를 기다리는 사이 끊겼다 이어져도, 버리기는 한 번 들어가고 정직한 방장을 짚지 않는다", async () => {
    const { net, host, guest, line, discards, audits, incidents } =
      await discarded((m) => m.k === "keys" && m.reason === "play");
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    line.back();
    net.reconnect("g0");
    await until(() => discards() === 1, "버리기");
    await until(() => !guest.match?.awaiting(), "버리기의 결과");
    host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(discards()).toBe(1);
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("끊긴 사이 열쇠가 늦어 거절됐으면 이어진 뒤 그 답을 받아 다시 버리고, 정직한 방장을 짚지 않는다", async () => {
    const room = await discarded((m) => m.k === "keys" && m.reason === "play");
    const { net, clock, host, guest, line, discards, audits, incidents } = room;
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    const seat = (
      host as unknown as { guests: Map<number, { refused?: unknown }> }
    ).guests.get(1);
    await until(() => {
      clock.advance(1_000);
      return seat?.refused !== undefined;
    }, "늦은 거절");
    line.back();
    net.reconnect("g0");
    await until(() => guest.match?.rejections.length === 1, "거절");
    expect(discards()).toBe(0);
    await playHwatu({
      host,
      guests: [guest],
      bot: nyrongppongBeginnerBot,
      incidents,
      done: () => discards() === 1 && !guest.match?.awaiting(),
    });
    host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("끊긴 사이 방장이 부정을 찾아 판을 멈췄으면, 돌아와 그 알림을 듣고 거절을 의심하지 않는다", async () => {
    const { net, host, guest, line, incidents } = await discarded(
      (m) => m.t === "action",
    );
    net.disconnect("g0");
    line.back();
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    const reason = "섞은 카드가 맞지 않아요.";
    (
      host as unknown as {
        raiseIncident(i: { seat: number; reason: string }): void;
      }
    ).raiseIncident({ seat: 1, reason });
    net.reconnect("g0");
    await until(() => guest.match?.rejections.length === 1, "거절");
    expect(guest.match?.rejections).toMatchObject([
      { why: "stopped", refuted: false },
    ]);
    // 방장 화면의 알림과 돌아온 참가자 화면의 알림
    expect(incidents.map((i) => [i.own, i.reason])).toEqual([
      [true, reason],
      [false, reason],
    ]);
  });

  it("방장만 끊김을 알아채 버리기가 사라져도, 다시 이어지면 한 번 들어가고 정직한 방장을 짚지 않는다", async () => {
    const { net, host, guests, audits, incidents } = await openRoom();
    const guest = guests[0] as AnyGuest;
    await host.start();
    await until(
      () => guest.match?.current().decision?.kind === "discard",
      "참가자 차례",
    );
    net.disconnect("g0", "others");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    guest.match?.submit(
      nyrongppongBeginnerBot.decide(guest.match.current(), { seed: 1 }),
    );
    expect(guest.match?.awaiting()).toBe(true);
    net.reconnect("g0");
    await until(() => !guest.match?.awaiting(), "버리기의 결과");
    expect(guest.match?.sent).toHaveLength(1);
    host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("다시 이어진 방장이 판을 이어 가기 전에 버린 카드는 거절돼도 의심하지 않는다", async () => {
    const { net, host, guests } = await openRoom();
    const guest = guests[0] as AnyGuest;
    await host.start();
    await until(
      () => guest.match?.current().decision?.kind === "discard",
      "참가자 차례",
    );
    const states: string[] = [];
    guest.on("connection", (s) => states.push(s));
    net.disconnect("g0");
    await until(() => states.includes("reconnecting"), "끊김");
    const match = host.match;
    host.match = null;
    net.reconnect("g0");
    await until(() => states.includes("connected"), "다시 이어짐");
    guest.match?.submit(
      nyrongppongBeginnerBot.decide(guest.match.current(), { seed: 1 }),
    );
    await until(() => guest.match?.rejections.length === 1, "거절");
    host.match = match;
    expect(guest.match?.rejections).toMatchObject([
      { why: "resuming", refuted: false },
    ]);
  });

  it("새로고침해 돌아오자마자 게임이 끝나도, 지난 더미 요청을 다 처리한 뒤에 보아 정직한 방장을 짚지 않는다", async () => {
    const room = await playLatePpong(() => ({ count: () => 0 }));
    const { audits } = await reloadGuest(room, room.guest);
    room.host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: true }]);
  });

  it.each([
    { saved: "지금 판", rejections: 0 },
    // 어느 판의 행동인지 몰라 열쇠 없이 보낸다. 방장은 열쇠를 기다리다 거절하고 참가자가 다시 고른다
    { saved: "예전 판", rejections: 1 },
  ])(
    "버리기가 닿지 않은 채 새로고침해도($saved이 남긴 저장), 버리기는 한 번 들어가고 정직한 방장을 짚지 않는다",
    async ({ saved, rejections }) => {
      // 버리기와 그 카드를 여는 값이 함께 사라졌다. 여는 값은 버리기보다 조금 늦게 나간다
      const room = await discarded(
        (m) => m.t === "action" || (m.k === "keys" && m.reason === "play"),
      );
      const { host, guest, clock, discards, incidents } = room;
      if (saved === "예전 판") {
        const { fairStore } = guest as unknown as {
          fairStore: { load(): FairSaved; save(s: FairSaved): void };
        };
        const { snapshots, sent } = fairStore.load();
        // 예전 판은 공개한 자리를 남기지 않았다
        for (const kept of Object.values(snapshots)) delete kept.revealed;
        fairStore.save({
          snapshots,
          sent: sent.map((s) => (s as SentAction).action),
        });
      }
      const lostCard = cardOf(JSON.parse(guest.match?.sent.at(-1) as string));
      const { fresh, audits } = await reloadGuest(room, guest);
      await playHwatu({
        host,
        guests: [fresh as unknown as AnyGuest],
        // 다시 고르게 되면 다른 카드를 버린다
        bot: otherCard(lostCard),
        incidents,
        ...(rejections > 0
          ? {
              tick: () => {
                if (fresh.match?.rejections.length === 0) clock.advance(1_000);
              },
            }
          : {}),
        done: () => discards() === 1 && !fresh.match?.awaiting(),
      });
      expect(fresh.match?.rejections).toHaveLength(rejections);
      host.abandon();
      await until(() => audits.length > 0, "게임 끝 검증");
      expect(discards()).toBe(1);
      expect(incidents).toEqual([]);
      expect(audits).toEqual([{ ok: true }]);
    },
  );
});
