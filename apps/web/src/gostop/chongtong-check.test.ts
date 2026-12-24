// @vitest-environment node
/** 고스톱 암호화방: 총통이 나온 판은 바로 끝나야 하고, 이어졌으면 누구 탓인지 기기마다 아는 만큼만 말한다 */
import {
  CHONGTONG_PLAYED_ON,
  CHONGTONG_UNCLEAR,
  CHONGTONG_UNTOLD,
  checkHwatuReplay,
  realHwatuAction,
} from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import {
  type Action,
  GOSTOP3_RULES,
  type GostopView,
  MATGO_RULES,
} from "@game/gostop-engine";
import { HWATU_DECK, monthOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import { gostopFair } from "./fair";
import { gostopRoomKit } from "./fair-table";

const RULES = { ...GOSTOP3_RULES, rounds: 2 };

/** 셋이 치는 판의 패. `holders`만 저마다 한 달(1월, 2월…) 넉 장을 받는다 */
function dealTo(...holders: number[]) {
  const ids = HWATU_DECK.map((card) => card.id);
  // 달이 고르게 섞이도록 달마다 한 장씩 돌아가며 놓는다
  const rest = [0, 1, 2, 3].flatMap((nth) =>
    ids
      .filter((id) => monthOf(id) > holders.length)
      .filter((_, i) => i % 4 === nth),
  );
  const { hands: sizes, floor } = gostopFair.layout(RULES, 1, 1);
  const hands = sizes.map((size, seat) => {
    const month = holders.indexOf(seat) + 1;
    const own = ids.filter((id) => monthOf(id) === month);
    return [...own, ...rest.splice(0, size - own.length)];
  });
  return {
    preset: { hands, floor: rest.splice(0, floor), deck: rest },
  };
}

const play = (hands: string[][], seat: number) => ({
  seat,
  action: { type: "play", card: hands[seat]?.[0] } as Action,
});

describe("총통이 나온 판이 이어진 기록", () => {
  /** 방장(0)과 참가자 둘(1, 2). `self`가 확인한다 */
  const check = (holders: number[], self: number, computers: number[] = []) => {
    const deal = dealTo(...holders);
    return checkHwatuReplay(
      gostopFair,
      RULES,
      1,
      [play(deal.preset.hands, 0)],
      new Map([[1, deal]]),
      {
        of: () => [],
        deviceOf: (seat) => (computers.includes(seat) ? 0 : seat),
        self,
        bare: realHwatuAction,
      },
    );
  };

  it.each([
    ["방장은 알리지 않은 참가자를 짚는다", [1], 0, 1, CHONGTONG_UNTOLD],
    ["받은 참가자는 방장을 짚는다", [1], 1, 0, CHONGTONG_PLAYED_ON],
    ["다른 참가자는 누구인지 모른다", [1], 2, null, CHONGTONG_UNCLEAR],
    ["방장이 받았으면 방장을 짚는다", [0], 2, 0, CHONGTONG_PLAYED_ON],
    ["방장도 함께 받았으면 방장을 짚는다", [0, 1], 2, 0, CHONGTONG_PLAYED_ON],
  ])("%s", (_name, holders, self, seat, reason) => {
    expect(check(holders, self)).toEqual({ ok: false, index: 0, seat, reason });
  });

  it("방장 기기의 컴퓨터가 받았으면 방장을 짚는다", () => {
    expect(check([1], 2, [1])).toEqual({
      ok: false,
      index: 0,
      seat: 0,
      reason: CHONGTONG_PLAYED_ON,
    });
  });

  it("둘째 판에서도 본다", () => {
    const deals = new Map([
      [1, dealTo(0)],
      [2, dealTo(1)],
    ]);
    const log = [
      ...[0, 1, 2].map((seat) => ({
        seat,
        action: { type: "continue" } as Action,
      })),
      play(deals.get(2)?.preset.hands ?? [], 0),
    ];
    const requests = {
      of: () => [],
      deviceOf: (seat: number) => seat,
      self: 0,
      bare: realHwatuAction,
    };
    expect(
      checkHwatuReplay(gostopFair, RULES, 1, log, deals, requests),
    ).toEqual({ ok: false, index: 3, seat: 1, reason: CHONGTONG_UNTOLD });
  });
});

describe("참가자가 총통을 받은 방", () => {
  /** 이 씨앗이면 맞고 첫 판에서 참가자가 총통을 받는다 */
  const setup = () =>
    setupHwatu({
      kit: gostopRoomKit,
      rules: { ...MATGO_RULES, rounds: 1 },
      guests: 1,
      bot: gostopBeginnerBot,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      seed: "refused-115",
    });

  it("보인 넉 장이 늦게 닿고 그사이 끊겼다 돌아와도 총통으로 끝나고 아무도 짚이지 않는다", async () => {
    const room = await setup();
    const guest = room.guests[0] as AnyGuest;
    const late = holdsFromHost(
      guest as never,
      (m) => m.k === "keys" && m.reason === "proof",
    );
    const started = room.host.start();
    await until(() => late.count() > 0, "보인 넉 장");
    room.net.disconnect("g0");
    room.net.reconnect("g0");
    late.release();
    await started;
    await until(() => room.audits.length > 0, "검증 결과");
    expect(room.host.match?.current()).toMatchObject({
      result: { kind: "chongtong", winner: 1 },
    });
    expect(room.incidents).toEqual([]);
    expect(room.audits).toEqual([{ ok: true }]);
  });

  it("총통을 알린 참가자는 판이 이어지는 화면을 받자마자 방장을 짚고, 게임 끝 결과도 같은 까닭이다", async () => {
    const room = await setup();
    const { transport } = room.host as unknown as {
      transport: { send(message: { view?: GostopView }, to?: string): void };
    };
    const send = transport.send.bind(transport);
    transport.send = (message, to) =>
      send(
        message.view
          ? { ...message, view: { ...message.view, phase: "play" } }
          : message,
        to,
      );
    await room.host.start();
    await playHwatu({ ...room, bot: gostopBeginnerBot, done: () => false });
    expect(room.incidents[0]).toMatchObject({
      reporter: 1,
      seat: 0,
      reason: CHONGTONG_PLAYED_ON,
    });
    // 참가자에게는 끝나지 않은 판이라, 방장이 마지막 카드를 기다리는 시간이 지나야 끝 기록이 온다.
    await until(() => {
      room.clock.advance(1000);
      return room.audits.length > 0;
    }, "검증 결과");
    expect(room.audits).toEqual([{ ok: false, reason: CHONGTONG_PLAYED_ON }]);
  });
});
