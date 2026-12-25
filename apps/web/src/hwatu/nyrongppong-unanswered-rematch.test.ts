// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 참가자가 삼킨 「뽕」의 답을 기다리는 중에 방장이 한 판 더를 누른다. 한 판 더는 앞 게임 검증을 기다리므로
 * 그 기다림이 끝나야 다음 게임으로 넘어간다(`GuestRoom.whenAnswered`)
 */
import { describe, expect, it, vi } from "vitest";

import { type AnyHost, until } from "./fair-room-fixture";
import { SWALLOWED, waitingForAnswer } from "./nyrongppong-unanswered-fixture";

/** 방장이 한 판 더를 누르고 그 알림을 보낸 데까지. `next`는 다음 게임이 시작하면 풀린다 */
async function pressRematch(host: AnyHost) {
  const send = vi.spyOn(host.transport, "send");
  const next = host.rematch();
  // 준비하는 중에 시험이 끝나 방을 닫으면 시작을 그만둔다
  next.catch(() => {});
  await until(
    () => send.mock.calls.some(([m]) => (m as { t?: string }).t === "rematch"),
    "한 판 더",
  );
  return { next };
}

describe("나이롱뽕 암호화방: 답을 기다리는 중에 한 판 더", () => {
  it("방장이 답하지 않으면 30초 뒤에 짚고 다음 게임을 시작한다", async () => {
    const { host, guest, match, clock, audits } = await waitingForAnswer();
    const { next } = await pressRematch(host);
    clock.advance(29_999);
    expect(audits).toEqual([]);
    clock.advance(1);
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([SWALLOWED]);
    await next;
    await until(() => guest.match !== null && guest.match !== match, "새 게임");
    expect(guest.gameNo).toBe(2);
    expect(host.lobby().seats[1]?.kind).toBe("guest");
  });

  it("행동이 한 판 더보다 늦게 닿아 거절돼도 바로 받아, 정직한 방장을 짚지 않는다", async () => {
    const { host, match, arrives, audits } = await waitingForAnswer();
    await pressRematch(host);
    arrives();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(match.rejections).toHaveLength(1);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("그사이 방장과 끊겨도 30초 뒤에는 결과를 낸다", async () => {
    const { net, host, guest, clock, audits } = await waitingForAnswer();
    await pressRematch(host);
    const states: string[] = [];
    guest.on("connection", (state) => states.push(state));
    net.disconnect("g0");
    await until(() => states.includes("reconnecting"), "끊김");
    clock.advance(30_000);
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([SWALLOWED]);
  });
});
