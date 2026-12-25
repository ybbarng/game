// @vitest-environment jsdom
/** 방 하나는 한 탭에서만 연다 */
import { ManualClock } from "@game/fair-play";
import { describe, expect, it, vi } from "vitest";

import { HOLD_WAIT_MS, holdRoom, type RoomHold } from "./room-hold";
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
  it("다른 탭이 잡은 방은 정한 시간을 기다려도 놓지 않으면 잡지 못한다", async () => {
    const { clock, hold, must } = setup();
    await must();
    const second = hold();
    clock.advance(HOLD_WAIT_MS);
    expect(await second).toBeNull();
  });

  it("기다리지 않겠다고 하면 다른 탭이 잡은 방은 바로 못 잡고, 비었으면 잡는다", async () => {
    const options = { locks: memoryLocks(), clock: new ManualClock() };
    const first = (await holdRoom("ABCD", options)) as RoomHold;
    const now = () => holdRoom("ABCD", { ...options, now: true });
    expect(await now()).toBeNull();
    first.release();
    await Promise.resolve();
    expect(await now()).toMatchObject({ lost: false });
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

  it("기다리다 페이지를 떠나면 그만두고, 돌아오면 새로고침한다", async () => {
    const { clock, hold, must, reload } = setup();
    const first = await must();
    const answered = vi.fn();
    void hold().then(answered);
    page("pagehide", true);
    first.release();
    // 떠난 페이지가 줄에서 빠져, 다음 페이지가 바로 잡는다
    expect((await must()).lost).toBe(false);
    clock.advance(HOLD_WAIT_MS);
    page("pageshow", true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(answered).not.toHaveBeenCalled();
  });
});

describe("방을 놓친 페이지의 연결", () => {
  /** 방장과 이어진 참가자가 듣는 것 */
  async function connected() {
    const net = new MemoryNetwork();
    const host = net.join("host");
    const guest = net.join("guest");
    const heard: unknown[] = [];
    guest.onMessage((message) => heard.push(message));
    const left = new Promise<string>((resolve) => guest.onPeerLeave(resolve));
    return { hold: await setup().must(), host, heard, left };
  }

  it("그 자리에서 끊고, 그 뒤에 보낸 것은 참가자에게 가지 않는다", async () => {
    const { hold, host, heard, left } = await connected();
    hold.leaveWhenLost(host);
    host.send("먼저 둔 수");
    page("pagehide", true);
    host.send("되살아나 둔 수");
    expect(await left).toBe("host");
    expect(heard).toEqual(["먼저 둔 수"]);
  });

  it("놓친 뒤에 열린 연결도 바로 끊는다", async () => {
    const { hold, host, left } = await connected();
    page("pagehide", true);
    hold.leaveWhenLost(host);
    expect(await left).toBe("host");
  });
});
