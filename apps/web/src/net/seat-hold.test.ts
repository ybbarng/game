// @vitest-environment jsdom
/** 참가자 자리 하나는 한 탭에서만 쓴다 */
import { ManualClock } from "@game/fair-play";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { FairSaved } from "./guest-room";
import { HOLD_WAIT_MS } from "./room-hold";
import { memoryLocks } from "./room-hold-fixture";
import { holdSeat, type SeatHold } from "./seat-hold";
import { loadSeatToken, saveSeatToken } from "./session";
import { MemoryNetwork } from "./transport";

const ROOM = "seated0000000001";
const SEAT = { token: "test-seat-token", secret: "test-seat-secret" };
const NEXT = { token: "test-next-token", secret: "test-next-secret" };
const MOVES: FairSaved = { gameNo: 1, snapshots: {}, sent: ["test-move"] };
let clock: ManualClock;
let options: NonNullable<Parameters<typeof holdSeat>[2]>;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  clock = new ManualClock();
  options = { locks: memoryLocks(), clock, reload: vi.fn() };
});
afterEach(() => vi.restoreAllMocks());

const hold = () => holdSeat(ROOM, undefined, options);
/** 잡지 못한 채 기다리는 시간이 다 지난다 */
async function holdLate() {
  const waiting = hold();
  clock.advance(HOLD_WAIT_MS);
  return waiting;
}
/** 탭이 닫혀 브라우저가 자리를 놓는다 */
const closeTab = (seat: SeatHold) => seat.hold.release();
/** 이 자리를 쓰는 모든 탭이 보는 번호 */
const shared = () => Object.values({ ...localStorage });

it("이름을 붙이기 전 화면이 남긴 자리를 이어 쓴다", async () => {
  saveSeatToken(ROOM, SEAT);
  expect((await hold()).saved).toMatchObject(SEAT);
});

it("번호가 남아 있어도 이름을 붙이기 전 화면이 남긴 자리를 이어 쓴다", async () => {
  const seat = await hold();
  seat.save(NEXT);
  closeTab(seat);
  saveSeatToken(ROOM, SEAT);
  expect((await hold()).saved).toMatchObject(SEAT);
});

it("이 탭의 번호를 남기지 못해도 새로고침하면 제 자리로 돌아온다", async () => {
  const seat = await hold();
  seat.save(SEAT);
  const write = Storage.prototype.setItem;
  const full = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith("mighty-seat-no-"))
        throw new DOMException("가득 참", "QuotaExceededError");
      write.call(this, key, value);
    });
  seat.fairStore.save(MOVES);
  full.mockRestore();
  closeTab(seat);
  expect((await hold()).saved).toMatchObject(SEAT);
});

it("방을 나가 자리를 놓은 뒤에는 번호를 올리지 않는다", async () => {
  const seat = await hold();
  seat.save(SEAT);
  const transport = new MemoryNetwork().join("guest");
  seat.releaseWith(transport);
  transport.leave();
  const before = shared();
  seat.save(SEAT);
  expect(shared()).toEqual(before);
});

it("뒤로 가기 저장소에 들어가 자리를 놓았으면 남긴 것을 고치지 않는다", async () => {
  const seat = await hold();
  seat.save(SEAT);
  window.dispatchEvent(
    new PageTransitionEvent("pagehide", { persisted: true }),
  );
  const kept = { ...sessionStorage };
  seat.save(NEXT);
  expect({ ...sessionStorage }).toEqual(kept);
});

it("브라우저가 늦게 답해도 새 손님으로 들어가 자리를 남긴다", async () => {
  options.locks = { request: () => new Promise(() => {}) };
  (await holdLate()).save(NEXT);
  expect(loadSeatToken(ROOM)).toMatchObject(NEXT);
});

/** 다른 탭이 쓰는 자리가 이 탭에도 남아 있다. 이 탭은 새 손님이다 */
async function newcomerBesideOther() {
  const other = await hold();
  other.save(SEAT);
  other.fairStore.save(MOVES);
  const kept = { ...sessionStorage };
  return { other, kept, seat: await holdLate() };
}

it("다른 탭이 쓰는 자리는 새 자리를 받을 때까지 읽지도 고치지도 않는다", async () => {
  const { seat, kept } = await newcomerBesideOther();
  expect(seat.fairStore.load()).toBeNull();
  seat.fairStore.save({ ...MOVES, sent: [] });
  seat.fairStore.clear();
  expect({ ...sessionStorage }).toEqual(kept);
});

it("새 자리는 작은 칸을 만들고, 칸이 없던 예전 화면이 남긴 자리는 다시 남겨도 전과 같이 읽는다", async () => {
  const first = await hold();
  first.save(SEAT);
  expect(loadSeatToken(ROOM)).toMatchObject({ noted: true, passNoted: true });
  closeTab(first);

  sessionStorage.clear();
  saveSeatToken(ROOM, { ...SEAT, noted: true });
  const earlier = await hold();
  earlier.save(SEAT);
  expect(loadSeatToken(ROOM)?.noted).toBe(true);
  expect(loadSeatToken(ROOM)).not.toHaveProperty("passNoted");
  closeTab(earlier);

  sessionStorage.clear();
  saveSeatToken(ROOM, SEAT);
  const old = await hold();
  old.save(SEAT);
  old.fairStore.save(MOVES);
  expect(loadSeatToken(ROOM)?.noted).toBeUndefined();
  expect(old.fairStore.load()).toEqual(MOVES);
});

it("넘긴 카드를 적지 않던 자리도 게임이 바뀌며 작은 칸을 비우면 그때부터 적는다", async () => {
  saveSeatToken(ROOM, { ...SEAT, noted: true });
  const earlier = await hold();
  earlier.fairStore.clear();
  earlier.save(SEAT);
  expect(loadSeatToken(ROOM)).toMatchObject({ noted: true, passNoted: true });
});

it("새 자리를 받지 못했으면 다른 탭이 닫힌 뒤 새로고침해 제 자리로 돌아온다", async () => {
  const { other, seat } = await newcomerBesideOther();
  closeTab(other);
  closeTab(seat);
  const back = await hold();
  expect(back.saved).toMatchObject(SEAT);
  expect(back.fairStore.load()).toEqual(MOVES);
});

it("새 자리를 받으면 앞 자리의 것을 비우고, 새로고침하면 새 자리로 돌아온다", async () => {
  const { seat } = await newcomerBesideOther();
  seat.save(NEXT);
  expect(seat.fairStore.load()).toBeNull();
  closeTab(seat);
  expect((await hold()).saved).toMatchObject(NEXT);
});
