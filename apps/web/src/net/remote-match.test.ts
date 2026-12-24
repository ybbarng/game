// @vitest-environment node
// 참가자가 보낸 행동: 결과가 오기 전에는 하나만 나가 있다. 그만둔 게임에서 기록에 빠질 수 있는 내 행동이 하나뿐인
// 까닭이다(fair-verify.ts `cutOffByRetire`)
import { describe, expect, it } from "vitest";

import { RemoteMatch } from "./guest-room";

interface View {
  decision: string | null;
}

/** 방장 기록에 내 행동이 `mine`개 있을 때 만든 참가자 대국 */
function remote(mine?: number) {
  const sent: string[] = [];
  const match = new RemoteMatch<View, string, never>(
    1,
    { view: { decision: "call" }, events: [] },
    (action) => {
      sent.push(action);
      return true;
    },
    undefined,
    undefined,
    mine,
  );
  const screen = (count?: number) =>
    match.receive({ view: { decision: "call" }, events: [] }, count);
  return { match, sent, screen };
}

describe("RemoteMatch: 결과를 기다리는 행동", () => {
  it("기록에 들어가지 않은 채 다른 사람 차례의 화면이 와도 다음 행동을 보내지 않는다", () => {
    const { match, sent, screen } = remote(3);
    expect(match.submit("call").ok).toBe(true);
    screen(3);
    expect(match.submit("discard")).toEqual({
      ok: false,
      error: "앞 행동을 처리하는 중이에요.",
    });
    expect(sent).toEqual(["call"]);
    expect(match.sent).toEqual(['"call"']);
  });

  it("기록에 들어간 화면이 오면 다음 행동을 보낸다", () => {
    const { match, sent, screen } = remote(3);
    match.submit("call");
    screen(4);
    expect(match.submit("discard").ok).toBe(true);
    expect(sent).toEqual(["call", "discard"]);
  });

  it("거절되면 보낸 목록에서 빠지고 다시 보낼 수 있다", () => {
    const { match, sent } = remote(3);
    match.submit("call");
    expect(match.rejected(4)).toBe(true);
    expect(match.sent).toEqual([]);
    expect(match.submit("discard").ok).toBe(true);
    expect(sent).toEqual(["call", "discard"]);
  });

  it("이미 기록에 들어간 행동을 거절해도 보낸 목록에 남는다", () => {
    const { match, screen } = remote(3);
    match.submit("call");
    screen(4);
    expect(match.rejected(4)).toBe(false);
    expect(match.rejected()).toBe(false);
    expect(match.sent).toEqual(['"call"']);
  });

  it("앞 행동의 거절이 한 번 더 와도 지금 기다리는 행동은 보낸 목록에 남는다", () => {
    const { match, screen } = remote(3);
    match.submit("call");
    screen(4);
    match.submit("discard");
    expect(match.rejected(4)).toBe(false);
    expect(match.sent).toEqual(['"call"', '"discard"']);
    expect(match.awaiting()).toBe(true);
  });

  it("행동 수를 알려 주지 않는 예전 방장이면, 다른 사람 차례의 화면 뒤에 온 거절도 한 번 받는다", () => {
    const { match, screen } = remote();
    match.submit("call");
    screen();
    expect(match.rejected()).toBe(true);
    expect(match.sent).toEqual([]);
    expect(match.rejected()).toBe(false);
  });
});

describe("RemoteMatch: 게임 끝에 따져 볼 거절", () => {
  const claim = { at: 7, refuted: false };

  it("거절된 행동을 방장이 말한 기록 길이와 함께 남긴다", () => {
    const { match } = remote(0);
    match.submit("call");
    match.rejected(1, claim);
    expect(match.rejections).toEqual([
      {
        action: '"call"',
        before: 0,
        at: 7,
        saw: 1,
        screen: '{"decision":"call"}',
        refuted: false,
      },
    ]);
  });

  it("다시 보낸 행동의 거절은 처음 보낼 때 본 화면으로 남긴다", () => {
    const { match, screen } = remote(0);
    match.submit("call");
    match.resendLost(0);
    screen(0);
    match.rejected(1, claim);
    expect(match.rejections).toMatchObject([{ action: '"call"', saw: 1 }]);
  });

  it("다른 이름의 거절은 지금 기다리는 행동의 것이 아니다", () => {
    const { match } = remote(0);
    match.submit("call");
    expect(match.rejected(1, claim, "다른 행동")).toBe(false);
    expect(match.awaiting()).toBe(true);
  });

  it("기록 길이를 싣지 않는 예전 판 방장의 거절은 남기지 않는다", () => {
    const { match } = remote(0);
    match.submit("call");
    match.rejected(1);
    expect(match.rejections).toEqual([]);
  });
});
