// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 보낸 행동이 기록에 없는 채 그만둔 게임. 방장이 「뽕」을 삼키고 판을 끝까지 이어 갔으면 짚고,
 * 판이 끝난 뒤 누른 「다음 판」이 그만두기에 밀린 것이면 짚지 않는다(fair-verify.ts `cutOffByRetire`)
 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  type NyrongppongState,
  type NyrongppongView,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { hostSwallows } from "@/net/unopened-round-fixture";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import { playHwatu, setupHwatu, until } from "./fair-room-fixture";

/**
 * 이 씨앗이면 판 끝 무렵, 참가자 차례가 다시 오지 않는 버린 패에 참가자가 뽕할 수 있다. 그때 부른 「뽕」을 삼키면
 * 참가자가 더 둘 일이 없어 판이 그대로 끝난다
 */
const LATE_PPONG = "nyrongppong-late-ppong-1";
const PLAYERS = 5;
const GUEST = 1;

/** 이 버린 패 뒤로 참가자 차례가 오기 전에 더미가 떨어지나 */
function lastCall(view: NyrongppongView): boolean {
  const from = view.call?.from ?? GUEST;
  return view.deckCount < (GUEST - from + PLAYERS) % PLAYERS;
}

/** 방장과 참가자: 짝을 쥐고 있다가 참가자만 마지막에 뽕을 부른다. 약은 내지 않는다 */
const hoarder: typeof nyrongppongBeginnerBot = {
  name: "nyrongppong-hoarder",
  decide(view, rng) {
    switch (view.decision?.kind) {
      case "call":
        return view.mySeat === GUEST && lastCall(view)
          ? { type: "call" }
          : { type: "pass" };
      case "draw":
        return { type: "draw" };
      case "discard": {
        const month = (id: string) => id.slice(0, 2);
        const single = view.hand.find(
          (c) => view.hand.filter((o) => month(o) === month(c)).length === 1,
        );
        return { type: "discard", card: single ?? (view.hand[0] as string) };
      }
      default:
        return nyrongppongBeginnerBot.decide(view, rng);
    }
  },
};

/** 첫 판이 끝날 때까지 두고 방장이 그만둔다. 방장은 `kind` 행동을 기록에 넣지도 거절하지도 않는다 */
async function playFirstRound(kind: "call" | "continue") {
  const { host, guests, incidents, audits, clock } = await setupHwatu({
    kit: nyrongppongRoomKit,
    rules: onlineRules({
      ...STANDARD_RULES,
      players: PLAYERS,
      rounds: 3,
      stopLimit: 0,
    }),
    guests: 1,
    bot: nyrongppongBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: LATE_PPONG,
  });
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const swallowed = hostSwallows(guest, kind);
  await host.start();
  const state = () => host.match?.rawState() as NyrongppongState | undefined;
  // 삼킨 「뽕」 말고는 모두 답한 창이면 시계를 끝까지 보낸다
  const tick = () => {
    if (state()?.phase !== "call") return;
    if ([host, guest].some((r) => r.fair?.device.busy())) return;
    const waiting = [host.match?.current(), guest.match?.current()].some(
      (v) => (v as NyrongppongView | undefined)?.decision,
    );
    if (waiting && swallowed.count() === 0) return;
    clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
  };
  await playHwatu({
    host,
    guests,
    bot: hoarder,
    incidents,
    tick,
    done: () =>
      state()?.phase === "roundEnd" &&
      (kind === "call" || swallowed.count() > 0),
  });
  expect(incidents).toEqual([]);
  expect(swallowed.count()).toBe(1);
  host.abandon();
  await until(() => audits.length === 1, "게임 끝 검증");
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
