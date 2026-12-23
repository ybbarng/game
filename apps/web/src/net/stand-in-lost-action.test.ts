// @vitest-environment node
/**
 * 일반방: 끊긴 참가자의 행동이 방장에게 닿지 않은 사이 컴퓨터가 그 차례를 대신 뒀다. 다시 이어지면 그 행동은 버리고
 * 다음 차례를 둘 수 있으며, 게임 끝 검증은 정직한 방장을 짚지 않는다
 */
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { type OmokView, STANDARD_RULES } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";
import { losesUntilBack } from "./unopened-round-fixture";

const random = roomRandom("stand-in");
const bot = omokBotFor(0);

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** 참가자 차례까지 둔 오목 방 */
async function guestsTurn() {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const host = new HostRoom({
    kit: omokKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: STANDARD_RULES,
    revealTimeoutMs: 500,
    bot,
    botLevel: 0,
    testRandom: random.host,
  });
  const guest = new GuestRoom({
    kit: omokKit,
    transport: net.join("g"),
    clock,
    name: "손님",
    token: null,
    testRandom: random.guest(0),
  });
  closeWhenDone(host, [guest]);
  await until(() => guest.seat !== null, "자리");
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  const states: string[] = [];
  guest.on("connection", (s) => states.push(s));
  await host.start();
  await until(() => guest.match !== null, "대국");
  const log = () => host.match?.actionLog() ?? [];
  const hostMoves = () => {
    const view = host.match?.current() as OmokView;
    if (view.decision) host.match?.submit(bot.decide(view, { seed: 1 }));
  };
  const guestMoves = () => {
    const view = guest.match?.current() as OmokView;
    return guest.match?.submit(bot.decide(view, { seed: 2 }));
  };
  const myTurn = () =>
    (guest.match?.current() as OmokView | undefined)?.decision != null;
  hostMoves();
  await until(myTurn, "참가자 차례");
  /** 30초가 지나 컴퓨터가 대신 둔다. 참가자가 돌아오고 방장이 이어 둔다 */
  const standsInThenBack = async () => {
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    clock.advance(30_000);
    await until(() => log().some((e) => e.bot === true), "대신 두기");
    net.reconnect("g");
    await until(() => states.includes("connected"), "다시 이어짐");
    hostMoves();
    await until(myTurn, "다시 참가자 차례");
  };
  /** 참가자가 이어서 두고, 방장이 기권한 게임의 검증 결과 */
  const playOn = async () => {
    await until(() => guest.match?.awaiting() === false, "앞 행동의 결과");
    const before = log().length;
    expect(guestMoves()).toEqual({ ok: true });
    await until(() => log().length > before, "다음 수");
    host.match?.submit({ type: "resign" });
    await until(() => audits.length > 0, "게임 끝 검증");
    // 참가자 자리에 든 것은 컴퓨터가 대신 둔 수와 돌아와서 둔 수뿐이다
    expect(
      log()
        .filter((e) => e.seat === 1)
        .map((e) => e.bot === true),
    ).toEqual([true, false]);
    return audits;
  };
  return { net, guest, guestMoves, standsInThenBack, playOn };
}

describe("일반방: 끊긴 사이 컴퓨터가 대신 두기", () => {
  it("끊긴 동안 누른 행동은 버리고, 돌아와 다음 차례를 둔다", async () => {
    const { net, guestMoves, standsInThenBack, playOn } = await guestsTurn();
    net.disconnect("g");
    guestMoves();
    await standsInThenBack();
    expect(await playOn()).toEqual([{ ok: true }]);
  });

  it("보내는 순간 끊겨 사라진 행동도 똑같다", async () => {
    const { net, guest, guestMoves, standsInThenBack, playOn } =
      await guestsTurn();
    const line = losesUntilBack(guest, (m) => m.t === "action");
    guestMoves();
    expect(line.count()).toBe(1);
    net.disconnect("g");
    line.back();
    await standsInThenBack();
    expect(await playOn()).toEqual([{ ok: true }]);
  });
});
