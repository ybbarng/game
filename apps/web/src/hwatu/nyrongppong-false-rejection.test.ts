// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 고친 방장이 받아들여야 할 「뽕」을 거절하고 판을 끝낸 뒤 그만뒀다. 게임 끝 검증이 짚는다(net/rejection.ts).
 * 정직한 거절은 nyrongppong-late-rejection.test.ts
 */
import { describe, expect, it, vi } from "vitest";

import { FALSE_REJECTION } from "@/net/rejection";
import { hostRejects } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";
import { reloadGuest } from "./nyrongppong-reload-guest-fixture";

/** 방장이 `claim`이라며 「뽕」을 거절한 게임의 검증 결과 */
async function rejectedPpong(claim?: (at: number) => Record<string, unknown>) {
  const { host, audits, incidents } = await playLatePpong((guest, h) =>
    hostRejects(h, guest, "call", claim),
  );
  host.abandon();
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(incidents).toEqual([]);
  return audits;
}

describe("나이롱뽕 암호화방: 고친 방장이 「뽕」을 거짓으로 거절하기", () => {
  it("엔진이 거절했다고 하면 짚는다", async () => {
    expect(await rejectedPpong()).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });

  it("창이 열리기 전 상태에서 거절했다고 하면 짚는다", async () => {
    expect(await rejectedPpong((at) => ({ at: at - 1 }))).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });

  it("거절된 뒤 새로고침해도, 창이 열리기 전 상태에서 거절했다는 말을 짚는다", async () => {
    const room = await playLatePpong((guest, h) =>
      hostRejects(h, guest, "call", (at) => ({ at: at - 1 })),
    );
    const { fresh, audits } = await reloadGuest(room, room.guest);
    expect(fresh.match?.rejections).toMatchObject([{ saw: null }]);
    room.host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
  });

  it("기록 길이를 말하지 않고 거절해도 짚는다", async () => {
    expect(await rejectedPpong(() => ({ at: undefined }))).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });

  it("기록 길이 없이 거절된 뒤 새로고침해도 짚는다", async () => {
    const room = await playLatePpong((guest, h) =>
      hostRejects(h, guest, "call", () => ({ at: undefined })),
    );
    const { audits } = await reloadGuest(room, room.guest);
    room.host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
  });

  it("다른 사람이 먼저 넘겨 아직 보내지 못한 화면이 있다고 하면 짚는다", async () => {
    const { host, guest, audits } = await playLatePpong((g, h) =>
      hostRejects(h, g, "call", (at) => {
        // 거절을 보낸 바로 뒤에 방장이 넘기고, 참가자는 다시 부르지 않는다
        queueMicrotask(() => h.match?.submit({ type: "pass" }));
        if (g.match)
          vi.spyOn(g.match, "submit").mockReturnValue({
            ok: false,
            error: "다시 부르지 않는다",
          });
        return { at: at + 1, why: "held" };
      }),
    );
    expect(guest.match?.rejections).toHaveLength(1);
    host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
  });

  it("기다리지 않고 카드 열쇠가 오지 않았다고 하면 짚는다", async () => {
    expect(await rejectedPpong(() => ({ why: "keys" }))).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });
});
