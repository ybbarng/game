// @vitest-environment jsdom
// 카드 게임 참가자가 탭을 복제했을 때, 자리와 카드를 여는 값은 쓰던 탭에만 있다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { beforeEach, expect, it, vi } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { HOLD_WAIT_MS } from "@/net/room-hold";
import { memoryLocks } from "@/net/room-hold-fixture";
import { holdSeat } from "@/net/seat-hold";
import { loadSeatToken } from "@/net/session";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

const ROOM = "seated0000000001";
const bot = minhwatuBeginnerBot;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

type Table = Awaited<ReturnType<typeof setupHwatu>>;

/** 이 탭에서 방에 들어간다. `id`는 새 페이지마다 다르다 */
async function enter(
  { net, clock, random, host, incidents }: Table,
  locks: ReturnType<typeof memoryLocks>,
  id: string,
) {
  const waiting = holdSeat(ROOM, undefined, { locks, clock, reload: vi.fn() });
  await new Promise((resolve) => setTimeout(resolve, 0));
  clock.advance(HOLD_WAIT_MS);
  const { hold, saved, save, fairStore } = await waiting;
  const guest: AnyGuest = new GuestRoom({
    kit: minhwatuRoomKit as never,
    transport: net.join(id),
    name: "철수",
    token: saved?.token ?? null,
    ...(saved
      ? { secret: saved.secret, startFacts: saved.startFacts ?? null }
      : {}),
    fairStore,
    clock,
    testRandom: guestRandom(random.child(id), 0),
  });
  closeWhenDone(host, [guest]);
  guest.on("seat", (_seat, token) =>
    save({ token, secret: guest.secret, startFacts: guest.keptStart }),
  );
  guest.on("incident", (n) => incidents.push(n as never));
  /** 새로고침하거나 닫는다. 자리는 브라우저가 놓는다 */
  const closeTab = () => {
    net.disconnect(id);
    guest.leave();
    hold.release();
  };
  return { guest, closeTab };
}

it("쓰던 탭은 새로고침해도 카드를 이어서 열고, 복제한 탭은 새 손님이 된다", async () => {
  const locks = memoryLocks();
  const table = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
    guests: 0,
    bot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, incidents } = table;
  const first = await enter(table, locks, "original");
  await until(() => first.guest.seat !== null, "자리");
  await host.start();
  const cards = () => host.match?.actionLog().length ?? 0;
  const play = (guest: AnyGuest, done: () => boolean) =>
    playHwatu({ host, guests: [guest], bot, incidents, done });
  await play(first.guest, () => cards() >= 2);
  const seat = loadSeatToken(ROOM);

  // 복제한 탭에는 쓰던 탭과 같은 것이 남아 있다
  const copy = await enter(table, locks, "copy");
  let full = false;
  copy.guest.on("full", () => {
    full = true;
  });
  await until(() => full, "꽉 찬 방");
  expect(copy.guest.seat).toBeNull();
  // 두 탭이 저장소 하나를 함께 쓴다. 카드를 여는 값은 쓰던 탭이 계속 남기므로 자리만 견준다
  expect(seat).not.toBeNull();
  expect(loadSeatToken(ROOM)).toEqual(seat);
  copy.closeTab();

  first.closeTab();
  const back = await enter(table, locks, "original-reloaded");
  const audits: AuditResult[] = [];
  back.guest.on("audit", (result) => audits.push(result));
  await until(() => back.guest.match !== null, "이어진 화면");
  await play(back.guest, () => audits.length > 0);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
