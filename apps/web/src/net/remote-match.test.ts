// @vitest-environment node
// 참가자가 보낸 행동: 결과가 오기 전에는 하나만 나가 있다. 그만둔 게임에서 기록에 빠질 수 있는 내 행동이 하나뿐인
// 까닭이다(fair-verify.ts `cutOffByRetire`)
import { describe, expect, it } from "vitest";

import { RemoteMatch } from "./guest-room";

interface View {
  decision: string | null;
}

/** 방장 기록에 내 행동이 `mine`개 있을 때 만든 참가자 대국 */
function remote(mine: number) {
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
  const screen = (count: number) =>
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
});
