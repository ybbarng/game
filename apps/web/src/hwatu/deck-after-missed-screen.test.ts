// @vitest-environment node
// 참가자가 화면을 놓친 사이 방장이 연 더미. 언제 연 것인지 옛 화면으로만 보면 정직한 방장이 짚인다
import type { HwatuGuestSeat } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { MATGO_RULES } from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { slowWelcome } from "@/net/slow-welcome-fixture";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

/** 참가자가 뒤집은 카드로 먹을 것을 고르는 차례가 여덟째 걸음에 나오는 판 */
const SEED = "p6";

type Seat = HwatuGuestSeat<never, never, never, never, never>;
interface Wire {
  action?: { type: string };
}

/**
 * 참가자가 먹을 것을 골라 보낸 바로 뒤에 끊겼다. 방장은 그 선택을 받아 제 차례가 됐고, 참가자는 다음 화면을 놓쳤다.
 * `noticed`는 끊긴 것을 누가 아는지다
 */
async function droppedAfterChoice(noticed: "both" | "none") {
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...MATGO_RULES, rounds: 1 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: SEED,
  });
  const { host, net } = room;
  const guest = room.guests[0] as AnyGuest;
  const { transport } = guest as unknown as {
    transport: { send(message: Wire, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let dropped = false;
  transport.send = (message, to) => {
    const view = guest.match?.current() as { stage?: string } | undefined;
    const choosing =
      message.action?.type === "choose" && view?.stage === "chooseFlip";
    send(message, to);
    if (dropped || !choosing) return;
    dropped = true;
    net.disconnect("g0", noticed);
  };
  const play = (done: () => boolean) =>
    playHwatu({ ...room, bot: gostopBeginnerBot, done });
  const turn = () =>
    (host.match?.current() as { turn: number } | undefined)?.turn;
  const opened = () =>
    (
      host.fair as unknown as {
        coordinator: { requestsOf(round: number): unknown[] };
      }
    ).coordinator.requestsOf(1).length;
  const heard = () =>
    (guest.fair as unknown as Seat).coordinator.ctxOf(1)?.requests.length ?? 0;
  /** 방장이 제 카드를 내고 더미를 연다 */
  const hostPlays = async () => {
    const before = opened();
    const card = gostopBeginnerBot.decide(host.match?.current(), { seed: 1 });
    expect(host.match?.submit(card)).toEqual({ ok: true });
    await until(() => opened() > before, "방장이 더미를 엶");
  };
  await host.start();
  const steps = () => host.match?.actionLog().length ?? 0;
  await play(() => (dropped ? turn() === 0 : steps() > 8));
  if (!dropped)
    throw new Error(
      `씨앗 ${SEED}에서는 참가자가 뒤집은 카드로 고르는 차례가 여덟째 걸음까지 나오지 않는다`,
    );
  return { ...room, guest, play, opened, heard, hostPlays };
}

describe("화면을 놓친 사이 방장이 제 카드를 내고 연 더미는 짚지 않고, 게임이 이어진다", () => {
  it("끊긴 동안 열었다", async () => {
    const room = await droppedAfterChoice("both");
    await room.hostPlays();
    room.net.reconnect("g0");
    const missed = room.opened();
    await room.play(
      () => room.heard() > missed && room.guest.match?.awaiting() === false,
    );
    expect(room.incidents).toEqual([]);
  });

  it("다시 이어졌지만 방장이 아직 다시 맞아 주기 전에 열었다", async () => {
    const room = await droppedAfterChoice("none");
    const welcome = slowWelcome(room.host);
    room.net.reconnect("g0");
    await until(welcome.asked, "참가자가 돌아옴");
    await room.hostPlays();
    welcome.sign();
    const missed = room.opened();
    await room.play(() => room.heard() > missed);
    expect(room.incidents).toEqual([]);
  });
});
