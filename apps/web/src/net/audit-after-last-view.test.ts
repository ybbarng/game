// @vitest-environment node
/**
 * 판 끝 기록은 모든 참가자가 마지막 화면을 받은 뒤에 닿는다. 먼저 닿으면 다시 계산한 결과가 제 화면과 달라 정직한 방장을
 * 의심한다. 참가자가 하나면 어떻게 보내도 차례가 맞으므로 둘 이상으로 본다
 */
import { ManualClock } from "@game/fair-play";
import { gostopIntermediateBot } from "@game/gostop-ai";
import { GOSTOP3_RULES, type GostopState } from "@game/gostop-engine";
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import type { KitBot } from "@/game/kit";
import { gostopKit } from "@/gostop/kit";
import {
  type AnyGuest,
  type AnyHost,
  setupHwatu,
  until as untilFair,
} from "@/hwatu/fair-room-fixture";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { onecardRoomKit } from "@/onecard/fair-table";
import { onecardKit } from "@/onecard/kit";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { cryptoIdle } from "./crypto-idle-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork, type Transport } from "./transport";

const OK: AuditResult = { ok: true };
const LAST = ["snapshot", "audit"];

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await cryptoIdle();
  }
}

/** 방장이 참가자마다 보내는 화면과 판 끝 기록의 차례를 `sent`에 모은다 */
function watchSends(wire: Transport, sent: Record<string, string[]>): void {
  const send = wire.send.bind(wire);
  wire.send = (message, to, onLost) => {
    const { t } = message as { t?: string };
    if (to !== undefined && (t === "snapshot" || t === "audit")) {
      sent[to] ??= [];
      sent[to].push(t);
    }
    send(message, to, onLost);
  };
}

/** 방장과 친구 `friends`명이 앉아 시작한 일반방. 남는 자리는 컴퓨터다 */
async function openRoom(game: {
  kit: unknown;
  rules: unknown;
  bot: unknown;
  friends: number;
  seed?: string;
}) {
  const random = roomRandom(game.seed ?? "audit-after-last-view");
  const net = new MemoryNetwork();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const options = {
    kit: game.kit,
    clock: new ManualClock(),
    hostName: "방장",
    rules: game.rules,
    revealTimeoutMs: 500,
    bot: game.bot as KitBot<unknown, unknown>,
    botLevel: 0,
    testRandom: random.host,
  };
  const sent: Record<string, string[]> = {};
  const open = (id: string, more: object): AnyHost => {
    const transport = net.join(id);
    watchSends(transport, sent);
    return new HostRoom({ ...options, transport, ...more } as never);
  };
  let host = open("host", { store: tab.store });
  const audits: Record<string, AuditResult[]> = {};
  const guests: AnyGuest[] = [];
  for (let i = 0; i < game.friends; i++) {
    const guest: AnyGuest = new GuestRoom({
      kit: game.kit,
      transport: net.join(`g${i}`),
      clock: options.clock,
      name: `손님 ${i}`,
      token: null,
      testRandom: random.guest(i),
    } as never);
    const heard: AuditResult[] = [];
    audits[`g${i}`] = heard;
    guest.on("audit", (r) => heard.push(r));
    guests.push(guest);
    // 한 명씩 앉힌다. 함께 들어오면 약속을 먼저 계산한 사람이 앞자리에 앉아, 씨앗이 같아도 판이 달라진다
    await until(() => guest.seat !== null, "자리");
  }
  closeWhenDone(host, guests);
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "대국");
  const connected = (i: number) =>
    host.lobby().seats.find((s) => s.name === `손님 ${i}`)?.connected;
  return {
    sent,
    audits,
    guests,
    host: () => host,
    async drop(i: number) {
      net.disconnect(`g${i}`);
      await until(() => connected(i) === false, "끊김");
    },
    async back(i: number) {
      net.reconnect(`g${i}`);
      await until(() => connected(i) === true, "돌아옴");
    },
    async reload() {
      net.disconnect("host");
      tab.reload(host);
      const restore = store.load();
      if (!restore) throw new Error("남긴 방이 없다");
      host = open("host-2", { store: reloadTab(store).store, restore });
      closeWhenDone(host);
      await until(() => guests.every((_, i) => connected(i) === true), "이음");
    },
    /** 여기부터 보낸 것만 `sent`에 모은다 */
    mark() {
      for (const id of Object.keys(sent)) delete sent[id];
    },
    /** 참가자 `count`명이 검증을 마칠 때까지 */
    verified: (count = game.friends) =>
      until(
        () =>
          Object.values(audits).filter((heard) => heard.length > 0).length ===
          count,
        "검증",
      ),
  };
}

/** 윷놀이 방에서 방장이 게임을 끝낸다 */
const yutRoom = (players: 3 | 4, friends: number) =>
  openRoom({
    kit: yutKit,
    rules: { ...STANDARD_RULES, players },
    bot: yutBotFor(0),
    friends,
  });
type Room = Awaited<ReturnType<typeof openRoom>>;
function endByHost(r: Room, how: "retire" | "abandon"): void {
  r.mark();
  if (how === "abandon") r.host().abandon();
  else
    expect(r.host().match?.submit(yutKit.retireAction)).toEqual({ ok: true });
}

describe("일반방에서 게임이 끝나면 모두 마지막 화면 뒤에 판 끝 기록을 받는다", () => {
  it.each([
    ["방장이 게임 전체를 끝내는 행동을 둠", "retire"],
    ["방장이 중간에 그만둠", "abandon"],
  ] as const)("참가자 셋: %s", async (_, how) => {
    const r = await yutRoom(4, 3);
    endByHost(r, how);
    await r.verified();
    expect(r.sent).toEqual({ g0: LAST, g1: LAST, g2: LAST });
    expect(r.audits).toEqual({ g0: [OK], g1: [OK], g2: [OK] });
  });

  it("마지막 자리가 컴퓨터", async () => {
    const r = await yutRoom(4, 2);
    endByHost(r, "retire");
    await r.verified();
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: [OK], g1: [OK] });
  });

  it("마지막 자리 참가자가 끊겨 있다가 게임이 끝난 뒤 돌아옴", async () => {
    const r = await yutRoom(4, 3);
    await r.drop(2);
    endByHost(r, "retire");
    await r.verified(2);
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    await r.back(2);
    await r.verified();
    expect(r.sent.g2).toEqual(LAST);
    expect(r.audits).toEqual({ g0: [OK], g1: [OK], g2: [OK] });
  });

  it("방장이 새로고침한 뒤", async () => {
    const r = await yutRoom(3, 2);
    await r.reload();
    endByHost(r, "retire");
    await r.verified();
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: [OK], g1: [OK] });
  });

  it("참가자가 마지막 카드를 내어 이김", async () => {
    // 이 씨앗이면 참가자가 먼저 다 낸다
    const r = await openRoom({
      kit: onecardKit,
      rules: {
        ...STANDARD_ONECARD_RULES,
        players: 3,
        handSize: 5,
        endOnFirst: true,
      },
      bot: toKitBot(onecardBotFor(1)),
      friends: 2,
      seed: "onecard-guest-0",
    });
    const host = r.host();
    const seats = [host, ...r.guests].flatMap((room) => room.match ?? []);
    await until(() => {
      if (r.guests.every((g) => g.match?.current().phase === "over"))
        return true;
      const turn = seats.find(
        (m) => (m.current() as OnecardView).decision === "turn",
      );
      if (turn) {
        const { moves } = turn.current() as OnecardView;
        r.mark();
        turn.submit(moves.find((a) => a.type === "play") ?? { type: "draw" });
      }
      return false;
    }, "누군가 카드를 다 냄");
    await r.verified();
    expect(host.match?.actionLog().at(-1)).toMatchObject({
      seat: 1,
      action: { type: "play" },
    });
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: [OK], g1: [OK] });
  });

  it("첫 판이 총통으로 시작하자마자 끝남", async () => {
    const r = await openRoom({
      kit: gostopKit,
      rules: { ...GOSTOP3_RULES, rounds: 1 },
      bot: gostopIntermediateBot,
      friends: 2,
      // 이 씨앗이면 첫 판에서 누군가 총통을 받는다
      seed: "gostop-chongtong-321",
    });
    const state = r.host().match?.rawState() as GostopState;
    expect([state.phase, state.result?.kind]).toEqual([
      "gameOver",
      "chongtong",
    ]);
    await r.verified();
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    // 방장이 나갈 때 기록을 또 보내지 않는다
    await r.host().finish();
    expect(r.sent).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: [OK], g1: [OK] });
  });
});

it("암호화방에서도 중간에 끝내면 두 참가자 모두 마지막 화면 뒤에 판 끝 기록을 받는다", async () => {
  const { host, guests, audits, clock } = await setupHwatu({
    kit: onecardRoomKit,
    rules: { ...STANDARD_ONECARD_RULES, players: 3 },
    guests: 2,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  await host.start();
  await untilFair(() => guests.every((g) => g.match !== null), "첫 화면");
  const sent: Record<string, string[]> = {};
  watchSends((host as unknown as { transport: Transport }).transport, sent);
  host.abandon();
  await untilFair(() => {
    if (audits.length === 2) return true;
    clock.advance(500);
    return false;
  }, "게임 끝 검증");
  expect(sent).toEqual({ g0: LAST, g1: LAST });
  expect(audits).toEqual([OK, OK]);
});
