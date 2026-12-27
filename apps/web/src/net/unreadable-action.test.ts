/** 참가자 기기가 보낸 행동을 읽을 수 없으면 거절하고, 게임은 그대로 이어진다 */

import { describe, expect, it } from "vitest";

import type { GuestMessage, HostMessage } from "./protocol";
import { openRoom, until } from "./start-room-fixture";

/** 철수가 공약을 말할 차례인 마이티 방. `sent`는 방장이 보낸 말 */
async function atElection(fair: boolean) {
  const sent: HostMessage[] = [];
  const { host, a, clock, start } = await openRoom({
    fair,
    say: (m) => {
      sent.push(m);
      return m;
    },
  });
  await start();
  await until(() => {
    clock.advance(1_000);
    if (host.match?.current().decision?.kind === "election")
      host.match.submit({ type: "pass" });
    return a.match?.current().decision?.kind === "election";
  });
  sent.length = 0;
  const send = (action: unknown) =>
    a.transport.send(
      { t: "action", action } as GuestMessage,
      host.transport.selfId,
    );
  /** 방장이 거절한 글 */
  const rejected = async () => {
    await until(() => sent.some((m) => m.t === "rejected"));
    return sent.flatMap((m) => (m.t === "rejected" ? [m.error] : []));
  };
  /** 철수가 패스하고, 방장이 그것을 기록에 넣을 때까지 */
  const passes = async () => {
    send({ type: "pass" });
    await until(passed);
  };
  const passed = () =>
    (host.match?.actionLog() ?? []).some(
      (e) => e.seat === a.seat && !e.bot && e.action.type === "pass",
    );
  return { host, send, rejected, passes, passed };
}

describe.each([
  ["암호화방", true],
  ["일반방", false],
])("%s", (_, fair) => {
  it.each<[string, unknown]>([
    ["없는 행동", null],
    ["글자", "pass"],
    ["종류가 없는 행동", {}],
    ["칸이 빠진 입찰", { type: "bid" }],
  ])("%s: 거절하고 이어서 둔다", async (_name, action) => {
    const { send, rejected, passes } = await atElection(fair);
    send(action);
    expect(await rejected()).toEqual(["할 수 없는 행동이에요."]);
    await passes();
  });
});

it("암호화방: 공약 중에 보낸 「죽이기」에 든 카드는 열지 않는다", async () => {
  const { host, send, rejected, passes, passed } = await atElection(true);
  // 앞에서 카드를 열기로 했다면 패스를 기록하기 전에 여는 값이 나간다
  const beforePass: unknown[] = [];
  const { transport } = host;
  const pass = transport.send.bind(transport);
  transport.send = (message, to) => {
    const { t, k } = message as { t: string; k?: string };
    if (!passed()) beforePass.push(k ?? t);
    pass(message, to);
  };
  send({ type: "kill", card: host.match?.current().hand[0] });
  expect(await rejected()).toEqual(["죽일 차례가 아니에요."]);
  await passes();
  // 거절이 잡혔으면 그사이 방장이 보낸 것을 빠짐없이 본 것이다
  expect(beforePass).toContain("rejected");
  expect(beforePass).not.toContain("keys");
});
