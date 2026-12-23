// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 참가자가 「뽕」과 판 끝 열쇠를 함께 잃고 끊긴 사이에 방장이 그만뒀다. 돌아오면 열쇠와 「뽕」을 다시
 * 보내고, 방장은 판 기록과 「뽕」의 거절을 보낸다. 어느 것이 먼저 닿아도 정직한 방장을 짚지 않는다(`GuestRoom.verdictOf`)
 */
import { describe, expect, it, vi } from "vitest";

import { holdsFromHost, losesUntilBack } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";

/** 참가자가 돌아와 방장에게 다시 보낸 데까지. 방장이 보내는 `late`는 붙잡아 둔다 */
async function backAfterQuit(late: "rejected" | "log") {
  let keys = 0;
  let line = { count: () => 0, back: () => {} };
  const room = await playLatePpong(
    (guest) => {
      let calls = 0;
      line = losesUntilBack(guest, (m) => {
        const action = m.action as { type?: unknown } | undefined;
        if (m.k === "keys" && m.reason === "audit") keys++;
        else if (m.t === "action" && action?.type === "call") calls++;
        else return false;
        return true;
      });
      return { count: () => calls };
    },
    // 나이롱뽕은 판의 카드를 다 연 뒤에 판을 끝낸다. 열쇠가 사라져 거기서 멈춘다
    () => keys > 0,
  );
  const { net, host, guest, incidents, lost } = room;
  expect(incidents).toEqual([]);
  expect(lost.count()).toBe(1);
  net.disconnect("g0");
  await until(() => host.lobby().seats[1]?.connected === false, "끊김");
  host.abandon();
  const held = holdsFromHost(host, (m) =>
    late === "log" ? m.k === "log" : m.t === "rejected",
  );
  const { match } = guest;
  if (!match) throw new Error("대국이 없다");
  const waits = vi.spyOn(match, "onceAnswered");
  line.back();
  net.reconnect("g0");
  await until(() => held.count() > 0, "늦게 닿을 것");
  return { ...room, held, match, waits };
}

describe("나이롱뽕 암호화방: 끊긴 사이 그만둔 게임에 돌아오기", () => {
  it("「뽕」의 거절이 판 기록보다 먼저 닿으면 정직한 방장을 짚지 않는다", async () => {
    const { incidents, verified, held, match } = await backAfterQuit("log");
    await until(() => !match.awaiting(), "거절");
    held.release();
    await until(() => verified.length + incidents.length > 0, "판 검증");
    expect(incidents).toEqual([]);
    expect(verified).toEqual([1]);
  });

  it("판 기록이 「뽕」의 거절보다 먼저 닿으면 거절을 기다렸다 보고, 정직한 방장을 짚지 않는다", async () => {
    const { incidents, verified, held, waits } =
      await backAfterQuit("rejected");
    await until(
      () => waits.mock.calls.length + incidents.length > 0,
      "거절을 기다리기",
    );
    held.release();
    await until(() => verified.length + incidents.length > 0, "판 검증");
    expect(incidents).toEqual([]);
    expect(verified).toEqual([1]);
  });

  it("방장이 「뽕」에 끝내 답하지 않으면 30초 뒤에 짚는다", async () => {
    const { incidents, verified, clock, waits } =
      await backAfterQuit("rejected");
    await until(() => waits.mock.calls.length > 0, "거절을 기다리기");
    clock.advance(29_999);
    expect(incidents).toEqual([]);
    clock.advance(1);
    await until(() => incidents.length > 0, "판 검증");
    expect(verified).toEqual([]);
    expect(incidents[0]).toMatchObject({
      seat: 0,
      reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
    });
  });
});
