// @vitest-environment node
/**
 * 마이티 암호화방: 새로고침한 참가자는 결과를 못 받은 행동의 열쇠를 다시 공개한다. 고친 방장이 받은 행동을 받지 못했다고
 * 말해(`mine`을 하나 줄인다) 아직 내지 않은 카드의 열쇠를 얻지는 못한다
 */
import { heuristicBot } from "@game/mighty-ai";
import { type PlayerView, presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import { bidsTop, guestRandom, setup, until } from "./fair-room-fixture";
import { GuestRoom } from "./guest-room";
import { hostRejects } from "./unopened-round-fixture";

/** 이 씨앗이면 첫 판에서 참가자가 딜미스를 부를 수 있다(점수 카드가 ♥10 하나) */
const GUEST_DEAL_MISS = "mighty-guest-deal-miss-27";

interface Wire {
  transport: { send(message: unknown, to?: string): void };
}

/** 이 기기가 보내는 메시지를 먼저 본다. 돌려준 것을 보낸다 */
function onSend(
  room: Wire,
  change: (message: Record<string, unknown>) => Record<string, unknown>,
): void {
  const { transport } = room;
  const send = transport.send.bind(transport);
  transport.send = (message, to) =>
    send(change(message as Record<string, unknown>), to);
}

/** 이 참가자 기기가 카드를 내거나 딜미스로 열쇠를 공개한 카드(「판:자리」) */
function shownBy(guest: GuestRoom): Set<string> {
  const shown = new Set<string>();
  onSend(guest, (m) => {
    if (m.k === "keys" && (m.reason === "play" || m.reason === "dealMiss"))
      for (const [slot] of m.keys as [number, string][])
        shown.add(`${m.deal}:${slot}`);
    return m;
  });
  return shown;
}

/**
 * 참가자의 `kind` 행동이 기록에 들고 `ready`가 되면 참가자가 새로고침한다. 방장은 그 행동을 받지 못했다고 말한다.
 * 새로고침하기 앞뒤로 참가자가 공개한 카드를 돌려준다
 */
async function reloadsBeforeLiar(
  kind: "dealMiss" | "play",
  ready: (view: PlayerView) => boolean,
  /** 새로고침하기 전에 참가자의 다음 선거 행동을 한 번 거절한다(보낸 목록의 끝이 다시 `kind` 행동이 된다) */
  refusesNext = false,
) {
  const { net, host, guests, clock, random } = await setup(
    presetRules("standard5"),
    1,
    undefined,
    undefined,
    GUEST_DEAL_MISS,
  );
  const [old] = guests;
  if (!old) throw new Error("참가자가 없다");
  const before = shownBy(old);
  await host.start();
  const did = () =>
    host.match?.actionLog().findLast((e) => e.seat === 1)?.action.type === kind;
  const decide = (view: PlayerView) => {
    if (kind === "play") return bidsTop("host")(view, "host");
    return view.decision?.kind === "election" && view.seat === 0
      ? ({ type: "pass" } as const)
      : null;
  };
  await until(() => {
    const view = old.match?.current();
    if (did() && view && ready(view)) return true;
    for (const [match, v] of [
      [host.match, host.match?.current()],
      [old.match, view],
    ] as const) {
      if (!v?.decision) continue;
      const miss =
        kind === "dealMiss" &&
        v.decision.kind === "election" &&
        v.decision.canDealMiss;
      if (miss && did()) continue;
      match?.submit(
        miss
          ? { type: "dealMiss" }
          : ((v === view ? null : decide(v)) ??
              heuristicBot.decide(v, { seed: 3 })),
      );
    }
    return false;
  });
  if (refusesNext) {
    const lies = hostRejects(host, old, "pass");
    await until(() => {
      const mine = old.match?.current().decision?.kind === "election";
      if (mine && lies.count() === 0) old.match?.submit({ type: "pass" });
      else if (host.match?.current().decision)
        host.match.submit({ type: "pass" });
      return lies.count() === 1 && old.match?.awaiting() === false;
    });
  }
  onSend(host as never, (m) =>
    m.t === "snapshot" && m.resync ? { ...m, mine: Number(m.mine) - 1 } : m,
  );
  net.disconnect("g0");
  old.leave();
  const fresh = new GuestRoom({
    kit: old.kit,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  const after = shownBy(fresh);
  await until(() => fresh.match !== null);
  await fresh.fair?.device.settled();
  return { before: [...before], after: [...after] };
}

describe("마이티 암호화방: 새로고침한 참가자가 다시 공개하는 열쇠", () => {
  it("앞 판에서 부른 딜미스를 못 받았다고 해도 새로 받은 손패를 열지 않는다", async () => {
    const { before, after } = await reloadsBeforeLiar(
      "dealMiss",
      (view) => view.roundNumber === 2 && view.hand.length === 10,
    );
    expect(before).toHaveLength(10);
    // 앞 판에서 이미 공개한 자리만 다시 보낸다
    expect(after).toEqual(before);
  });

  it("다음 판의 행동을 거절해 보낸 목록의 끝을 딜미스로 되돌려도 새 손패를 열지 않는다", async () => {
    const { before, after } = await reloadsBeforeLiar(
      "dealMiss",
      (view) => view.roundNumber === 2 && view.hand.length === 10,
      true,
    );
    expect(before).toHaveLength(10);
    expect(after).toEqual(before);
  });

  it("같은 판에서 낸 카드를 못 받았다고 하면 이미 낸 그 카드의 열쇠만 다시 보낸다", async () => {
    const { before, after } = await reloadsBeforeLiar("play", () => true);
    expect(before).toHaveLength(1);
    expect(after).toEqual(before);
  });
});
