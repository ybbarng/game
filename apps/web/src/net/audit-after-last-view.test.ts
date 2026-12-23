// @vitest-environment node
/**
 * 판 끝 기록은 모든 참가자가 마지막 화면을 받은 뒤에 닿는다. 먼저 닿으면 다시 계산한 결과가 제 화면과 달라 정직한 방장을
 * 의심한다. 참가자가 하나면 어떻게 보내도 차례가 맞으므로 둘 이상으로 본다
 */
import { ManualClock } from "@game/fair-play";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { setupHwatu, until as untilFair } from "@/hwatu/fair-room-fixture";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { onecardRoomKit } from "@/onecard/fair-table";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork, type Transport } from "./transport";

const random = roomRandom("audit-after-last-view");
const OK: AuditResult = { ok: true };

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** 이제부터 방장이 참가자마다 보내는 화면과 판 끝 기록의 차례 */
function watchSends(wire: Transport): Record<string, string[]> {
  const sent: Record<string, string[]> = {};
  const send = wire.send.bind(wire);
  wire.send = (message, to, onLost) => {
    const { t } = message as { t?: string };
    if (to !== undefined && (t === "snapshot" || t === "audit")) {
      sent[to] ??= [];
      sent[to].push(t);
    }
    send(message, to, onLost);
  };
  return sent;
}

/** 방장과 친구 `friends`명이 앉아 시작한 윷놀이 일반방. 남는 자리는 컴퓨터다 */
async function yutRoom(players: 3 | 4, friends: number) {
  const net = new MemoryNetwork();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const options = {
    kit: yutKit,
    clock: new ManualClock(),
    hostName: "방장",
    rules: { ...STANDARD_RULES, players },
    revealTimeoutMs: 500,
    bot: yutBotFor(0),
    botLevel: 0,
    testRandom: random.host,
  };
  let wire = net.join("host");
  let host = new HostRoom({ ...options, transport: wire, store: tab.store });
  const audits: Record<string, AuditResult> = {};
  const guests = Array.from({ length: friends }, (_, i) => {
    const guest = new GuestRoom({
      kit: yutKit,
      transport: net.join(`g${i}`),
      clock: options.clock,
      name: `손님 ${i}`,
      token: null,
      testRandom: random.guest(i),
    });
    guest.on("audit", (r) => {
      audits[`g${i}`] = r;
    });
    return guest;
  });
  closeWhenDone(host, guests);
  await until(() => guests.every((g) => g.seat !== null), "자리");
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "대국");
  const connected = (i: number) =>
    host.lobby().seats.find((s) => s.name === `손님 ${i}`)?.connected;
  return {
    audits,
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
      wire = net.join("host-2");
      host = new HostRoom({
        ...options,
        transport: wire,
        store: reloadTab(store).store,
        restore,
      });
      closeWhenDone(host);
      await until(() => guests.every((_, i) => connected(i) === true), "이음");
    },
    /** 게임을 끝내고, 이어진 참가자 `count`명이 검증을 마치면 그사이 보낸 차례를 돌려준다 */
    async end(how: "retire" | "abandon", count = friends) {
      const sent = watchSends(wire);
      if (how === "abandon") host.abandon();
      else
        expect(host.match?.submit(yutKit.retireAction)).toEqual({ ok: true });
      await until(() => Object.keys(audits).length === count, "검증");
      return sent;
    },
  };
}

const LAST = ["snapshot", "audit"];

describe("일반방에서 판이 끝나면 모두 마지막 화면 뒤에 판 끝 기록을 받는다", () => {
  it.each([
    ["방장이 기권", "retire"],
    ["방장이 중간에 끝내기", "abandon"],
  ] as const)("참가자 셋: %s", async (_, how) => {
    const r = await yutRoom(4, 3);
    expect(await r.end(how)).toEqual({ g0: LAST, g1: LAST, g2: LAST });
    expect(r.audits).toEqual({ g0: OK, g1: OK, g2: OK });
  });

  it("마지막 자리가 컴퓨터", async () => {
    const r = await yutRoom(4, 2);
    expect(await r.end("retire")).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: OK, g1: OK });
  });

  it("마지막 자리 참가자가 끊겨 있다가 판이 끝난 뒤 돌아옴", async () => {
    const r = await yutRoom(4, 3);
    await r.drop(2);
    const sent = await r.end("retire", 2);
    expect(sent).toEqual({ g0: LAST, g1: LAST });
    await r.back(2);
    await until(() => r.audits.g2 !== undefined, "돌아온 참가자의 검증");
    expect(sent.g2).toEqual(LAST);
    expect(r.audits).toEqual({ g0: OK, g1: OK, g2: OK });
  });

  it("방장이 새로고침한 뒤", async () => {
    const r = await yutRoom(3, 2);
    await r.reload();
    expect(await r.end("retire")).toEqual({ g0: LAST, g1: LAST });
    expect(r.audits).toEqual({ g0: OK, g1: OK });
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
  const sent = watchSends(
    (host as unknown as { transport: Transport }).transport,
  );
  host.abandon();
  await untilFair(() => {
    if (audits.length === 2) return true;
    clock.advance(500);
    return false;
  }, "게임 끝 검증");
  expect(sent).toEqual({ g0: LAST, g1: LAST });
  expect(audits).toEqual([OK, OK]);
});
