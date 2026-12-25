// @vitest-environment jsdom
/** 참가자 자리 하나는 한 탭에서만 쓴다 */
import { ManualClock } from "@game/fair-play";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { memoryLocks } from "./room-hold-fixture";
import { holdSeat, type SeatHold } from "./seat-hold";
import { saveSeatToken } from "./session";
import { MemoryNetwork } from "./transport";

const ROOM = "seated0000000001";
const TOKEN = "3f9c1ab27d5e4c60";
const SECRET = "a81be0c4d2f73956";
let options: NonNullable<Parameters<typeof holdSeat>[2]>;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  options = { locks: memoryLocks(), clock: new ManualClock(), reload: vi.fn() };
});
afterEach(() => vi.restoreAllMocks());

const hold = () => holdSeat(ROOM, undefined, options);
const save = (seat: SeatHold, secret = SECRET) =>
  seat.save({ token: TOKEN, secret });
/** 탭이 닫혀 브라우저가 자리를 놓는다 */
const closeTab = (seat: SeatHold) => seat.hold.release();
/** 이 자리를 쓰는 모든 탭이 보는 번호 */
const shared = () => Object.values({ ...localStorage });

it("이름을 붙이기 전 화면이 남긴 자리를 이어 쓴다", async () => {
  saveSeatToken(ROOM, { token: TOKEN, secret: SECRET });
  expect((await hold()).saved).toMatchObject({ token: TOKEN });
});

it("이 탭의 번호를 남기지 못해도 새로고침하면 제 자리로 돌아온다", async () => {
  const seat = await hold();
  save(seat);
  const write = Storage.prototype.setItem;
  const full = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith("mighty-seat-no-"))
        throw new DOMException("가득 참", "QuotaExceededError");
      write.call(this, key, value);
    });
  save(seat, "5c02de9187ab4f36");
  full.mockRestore();
  closeTab(seat);
  expect((await hold()).saved).toMatchObject({ token: TOKEN });
});

it("방을 나가 자리를 놓은 뒤에는 번호를 올리지 않는다", async () => {
  const seat = await hold();
  save(seat);
  const transport = new MemoryNetwork().join("guest");
  seat.releaseWith(transport);
  transport.leave();
  const before = shared();
  save(seat);
  expect(shared()).toEqual(before);
});

it("뒤로 가기 저장소에 들어가 자리를 놓았으면 남긴 것을 고치지 않는다", async () => {
  const seat = await hold();
  save(seat);
  window.dispatchEvent(
    new PageTransitionEvent("pagehide", { persisted: true }),
  );
  const kept = { ...sessionStorage };
  save(seat, "5c02de9187ab4f36");
  expect({ ...sessionStorage }).toEqual(kept);
});
