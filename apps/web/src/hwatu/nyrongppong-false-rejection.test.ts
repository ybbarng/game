// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 고친 방장이 받아들여야 할 「뽕」을 거절하고 판을 끝낸 뒤 그만뒀다. 게임 끝 검증이 짚는다(net/rejection.ts).
 * 정직한 거절은 nyrongppong-late-rejection.test.ts
 */
import { describe, expect, it } from "vitest";

import { FALSE_REJECTION } from "@/net/rejection";
import { hostRejects } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";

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

  it("기다리지 않고 카드 열쇠가 오지 않았다고 하면 짚는다", async () => {
    expect(await rejectedPpong(() => ({ why: "keys" }))).toEqual([
      { ok: false, reason: FALSE_REJECTION },
    ]);
  });
});
