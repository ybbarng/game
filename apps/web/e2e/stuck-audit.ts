import { expect, fastForwardUntil, type Page } from "./test";

type Wire = {
  kind: string;
  from: string;
  to?: string;
  message?: { t?: string };
};

/**
 * 방장이 먼저 앉은 친구(`guest`)에게 보내는 판 끝 기록과 그 뒤의 것이 막힌 방(탭끼리 잇는 `?net=local`). 페이지를 열기
 * 전에 부른다. 막힌 것은 `release`로 늦게 닿게 하거나, `cut`으로 연결을 닫아 사라지게 하고 `rejoin`으로 다시 잇는다
 */
export async function stickAudit(host: Page, guest: Page) {
  await host.clock.install();
  await guest.clock.install();
  await host.addInitScript(() => {
    const post = BroadcastChannel.prototype.postMessage;
    const held: (() => void)[] = [];
    let stuck = true;
    let guestId: string | undefined;
    let hello = () => {};
    BroadcastChannel.prototype.postMessage = function (wire: Wire) {
      if (wire.kind === "hello")
        hello = () => post.call(this, { ...wire, reply: false });
      // 판 끝 기록은 먼저 앉은 사람에게 먼저 간다
      if (wire.message?.t === "audit") guestId ??= wire.to;
      const holds = stuck && guestId !== undefined && wire.to === guestId;
      if (holds) held.push(() => post.call(this, wire));
      else post.call(this, wire);
    };
    Object.assign(window, {
      __stuck: {
        count: () => held.length,
        release: () => {
          stuck = false;
          for (const send of held) send();
        },
        rejoin: () => {
          stuck = false;
          hello();
        },
      },
    });
  });
  await guest.addInitScript(() => {
    const post = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function (wire: Wire) {
      // 참가자가 말을 거는 상대는 방장이다
      if (wire.kind === "msg" && wire.to)
        Object.assign(window, {
          // 방장이 떠났다는 말을 이 탭만 듣는다
          __hostLeaves: () =>
            this.onmessage?.(
              new MessageEvent("message", {
                data: { kind: "bye", from: wire.to },
              }),
            ),
        });
      post.call(this, wire);
    };
  });
  const call = (name: "count" | "release" | "rejoin") =>
    host.evaluate(
      (n) =>
        (
          window as unknown as { __stuck: Record<string, () => unknown> }
        ).__stuck[n]?.(),
      name,
    );
  const again = host.locator("[data-rematch]");
  return {
    /** 판 끝 기록이 막힐 때까지 기다린다 */
    stuck: () => expect.poll(() => call("count")).toBeGreaterThan(0),
    release: () => call("release"),
    /** 방장과 이 사람의 연결이 닫혔다. 두 탭 모두 상대가 떠난 것으로 안다 */
    async cut() {
      await guest.evaluate(() => {
        window.dispatchEvent(new Event("pagehide"));
        (window as unknown as { __hostLeaves(): void }).__hostLeaves();
      });
      await expect(guest.getByText("다시 연결하는 중")).toBeVisible();
    },
    rejoin: () => call("rejoin"),
    /** 방장이 한 판 더를 누른다 */
    async rematch() {
      await again.click();
      await expect(again).toHaveText("시작하는 중…");
    },
    /** 방장이 30초 기다린 뒤 이 사람을 두고 다른 친구와 새 게임을 시작한다 */
    startWithout: () =>
      fastForwardUntil(host, async () => (await again.count()) === 0, {
        step: 5_000,
      }),
  };
}
