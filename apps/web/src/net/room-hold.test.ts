// @vitest-environment jsdom
/** 방 하나는 한 탭에서만 연다 */
import { ManualClock } from "@game/fair-play";
import { describe, expect, it, vi } from "vitest";

import {
  HOLD_WAIT_MS,
  holdRoom,
  type RoomHold,
  releaseOnLeave,
} from "./room-hold";
import { memoryLocks } from "./room-hold-fixture";
import { MemoryNetwork } from "./transport";

function setup() {
  const clock = new ManualClock();
  const locks = memoryLocks();
  const reload = vi.fn();
  const hold = (room = "ABCD") => holdRoom(room, { locks, clock, reload });
  const must = async () => (await hold()) as RoomHold;
  return { clock, hold, must, reload };
}

const page = (type: "pagehide" | "pageshow", persisted: boolean) =>
  window.dispatchEvent(new PageTransitionEvent(type, { persisted }));

describe("holdRoom", () => {
  it("다른 탭이 잡은 방은 2초를 기다려도 놓지 않으면 잡지 못한다", async () => {
    const { clock, hold, must } = setup();
    await must();
    const second = hold();
    clock.advance(HOLD_WAIT_MS);
    expect(await second).toBeNull();
  });

  it("기다리는 사이 앞 페이지가 놓으면 잡는다", async () => {
    const { hold, must } = setup();
    const first = await must();
    const second = hold();
    first.release();
    expect(await second).toMatchObject({ lost: false });
  });

  it("다른 방은 함께 잡는다", async () => {
    const { hold, must } = setup();
    await must();
    expect(await hold("EFGH")).toMatchObject({ lost: false });
  });

  it("브라우저가 잡아 주지 못하면 잡지 않고 연다", async () => {
    const request = () => Promise.reject(new DOMException("", "SecurityError"));
    const hold = await holdRoom("ABCD", {
      locks: { request },
      clock: new ManualClock(),
    });
    expect(hold).toMatchObject({ lost: false });
  });

  it("뒤로 가기로 돌아올 수 있는 페이지는 떠날 때 놓고, 돌아오면 새로고침한다", async () => {
    const { must, reload } = setup();
    const first = await must();
    page("pagehide", true);
    expect(first.lost).toBe(true);
    expect((await must()).lost).toBe(false);
    page("pageshow", true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("방을 나간 뒤에는 뒤로 가기로 돌아와도 새로고침하지 않는다", async () => {
    const { must, reload } = setup();
    (await must()).release();
    page("pagehide", true);
    page("pageshow", true);
    expect(reload).not.toHaveBeenCalled();
  });

  it("방 연결을 닫으면 방도 놓는다", async () => {
    const { must } = setup();
    const transport = new MemoryNetwork().join("host");
    releaseOnLeave(transport, await must());
    transport.leave();
    expect((await must()).lost).toBe(false);
  });
});
