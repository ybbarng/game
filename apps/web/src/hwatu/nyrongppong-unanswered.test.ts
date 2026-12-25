// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 방장이 「뽕」을 삼킨 채 판을 끝내고 그만뒀다. 참가자는 그 「뽕」의 답을 기다렸다가 판정한다
 * (`GuestRoom.verdictOf`). 방장이나 내가 나가면 그 기다림이 끝난다
 */
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import {
  firstRoundOver,
  SWALLOWED,
  waitingForAnswer,
} from "./nyrongppong-unanswered-fixture";

describe("나이롱뽕 암호화방: 게임 끝 기록을 보내고 바로 나간 방장", () => {
  it("「뽕」을 삼킨 방장이 검증이 끝나기 전에 나가도 짚는다", async () => {
    const { host, audits, order } = await firstRoundOver();
    host.abandon();
    await host.finish();
    host.close();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(order).toEqual(["방장 나감", "검증 결과"]);
    expect(audits).toEqual([SWALLOWED]);
  });

  it("「다음 판」이 그만두기에 밀린 채 정직한 방장이 바로 나갔으면 짚지 않는다", async () => {
    const { host, audits, incidents, order } = await firstRoundOver("continue");
    host.abandon();
    await host.finish();
    host.close();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(order).toEqual(["방장 나감", "검증 결과"]);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });

  it("답을 기다리는 중에 방장이 나가면 바로 짚는다", async () => {
    const { host, audits } = await waitingForAnswer();
    host.close();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([SWALLOWED]);
  });
});

describe("나이롱뽕 암호화방: 답을 기다리는 중에 내가 나가기", () => {
  it("기다리던 시계를 걷고, 늦게 온 답이나 지난 시간으로 결과를 내지 않는다", async () => {
    const { guest, match, clock, audits } = await waitingForAnswer();
    const timers = clock.pending();
    guest.leave();
    expect(clock.pending()).toBe(timers - 1);
    match.rejected({ at: 0, refuted: false });
    clock.advance(60_000);
    // 결과를 낸다면 다시 계산이 끝난 뒤다. 그만큼 이벤트 루프를 돌린다
    for (let i = 0; i < 50; i++)
      await new Promise((resolve) => setTimeout(resolve, 0));
    expect(audits).toEqual([]);
  });
});
