/** 시험 도우미: 나이롱뽕 첫 판에서 방장이 참가자의 행동 하나를 기록에 넣지도 거절하지도 않은 채 판이 끝난다 */
import { expect, vi } from "vitest";

import { hostSwallows } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";

/** 방장이 「뽕」을 삼켰을 때의 검증 결과 */
export const SWALLOWED = {
  ok: false,
  reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
};

/** 첫 판이 끝날 때까지 둔다. 삼킨 것은 `kind` 행동이다. `order`는 일어난 차례 */
export async function firstRoundOver(kind: "call" | "continue" = "call") {
  let swallowed = { count: () => 0, release: () => {} };
  const room = await playLatePpong(
    (guest) => {
      swallowed = hostSwallows(guest, kind);
      return swallowed;
    },
    (roundOver) => roundOver && (kind === "call" || swallowed.count() > 0),
  );
  const { guest, incidents } = room;
  expect(incidents).toEqual([]);
  expect(swallowed.count()).toBe(1);
  const { match } = guest;
  if (!match) throw new Error("대국이 없다");
  const order: string[] = [];
  guest.on("hostLeft", () => order.push("방장 나감"));
  guest.on("audit", () => order.push("검증 결과"));
  return {
    ...room,
    match,
    order,
    /** 삼킨 행동이 이제 방장에게 닿는다 */
    arrives: () => swallowed.release(),
    waits: vi.spyOn(match, "onceAnswered"),
  };
}

/** 방장이 그만두고, 참가자가 삼킨 「뽕」의 답을 기다리기 시작한 데까지 */
export async function waitingForAnswer() {
  const room = await firstRoundOver();
  room.host.abandon();
  await until(() => room.waits.mock.calls.length > 0, "답을 기다리기");
  expect(room.audits).toEqual([]);
  return room;
}
