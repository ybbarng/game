// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 보낸 행동이 기록에 없는 채 그만둔 게임. 방장이 「뽕」을 삼키고 판을 끝까지 이어 갔으면 짚고,
 * 판이 끝난 뒤 누른 「다음 판」이 그만두기에 밀린 것이면 짚지 않는다(fair-verify.ts `cutOffByRetire`)
 */
import { describe, expect, it } from "vitest";

import { hostSwallows } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";

/** 첫 판이 끝날 때까지 두고 방장이 그만둔다. 방장은 `kind` 행동을 기록에 넣지도 거절하지도 않는다 */
async function playFirstRound(kind: "call" | "continue") {
  let swallowed = { count: () => 0 };
  const { host, incidents, audits, clock } = await playLatePpong(
    (guest) => {
      swallowed = hostSwallows(guest, kind);
      return swallowed;
    },
    (roundOver) => roundOver && (kind === "call" || swallowed.count() > 0),
  );
  expect(incidents).toEqual([]);
  expect(swallowed.count()).toBe(1);
  host.abandon();
  // 삼킨 행동의 답은 끝내 오지 않는다. 답을 기다리는 시간(30초)을 지나게 한다
  await until(() => {
    clock.advance(1_000);
    return audits.length === 1;
  }, "게임 끝 검증");
  return { audits, incidents };
}

describe("나이롱뽕 암호화방: 보낸 행동이 기록에 없는 채 그만두기", () => {
  it("고친 방장이 「뽕」을 삼키고 시간이 다 된 것으로 이어 가 판을 끝낸 뒤 그만두면 방장을 짚는다", async () => {
    const { audits } = await playFirstRound("call");
    expect(audits).toEqual([
      { ok: false, reason: "기록 속 내 행동이 내가 보낸 것과 달라요." },
    ]);
  });

  it("판이 끝난 뒤 누른 「다음 판」이 그만두기에 밀렸으면 정직한 방장을 짚지 않는다", async () => {
    const { audits, incidents } = await playFirstRound("continue");
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
