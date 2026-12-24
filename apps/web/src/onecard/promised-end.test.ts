// @vitest-environment node
/**
 * 원카드 암호화방: 게임이 끝나는 걸음 전에 방장은 그 걸음을 약속하고 모두의 열쇠를 받는다. 받은 뒤 다른 수를 두거나 하지
 * 않은 행동을 지어내면 참가자가 알아챈다. 정직한 방장은 열쇠가 늦어도 기다렸다 약속한 걸음을 두고, 짚이지 않는다
 */
import {
  ASKED_TOO_EARLY,
  KEY_ASK_MS,
  KEY_WAIT_MS,
  NOT_ENDED,
  PROMISE_NOT_MINE,
} from "@game/fair-play";
import type { Action } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { type AnyHost, until } from "@/hwatu/fair-room-fixture";
import {
  countsOpenedKeys,
  delaysOpeningKeys,
  holdsFromHost,
} from "@/net/unopened-round-fixture";

import {
  drawsLast,
  type OnecardRoom,
  startOnecard,
  stateOf,
  toBrink,
  viewOf,
} from "./brink-fixture";
import { playToEnd } from "./short-game-fixture";

/** 고친 방장: 약속(`end`)을 실어 모두의 열쇠를 달라고 하고, `own`이면 제 열쇠도 낸다 */
function takesKeys(
  host: AnyHost,
  end?: { seat: number; action: Action },
  own = true,
) {
  const at = host.match?.actionLog().length ?? 0;
  (host as unknown as { send(m: unknown): void }).send({
    t: "fp",
    k: "all",
    deal: 1,
    ...(end ? { end: { at, ...end } } : {}),
  });
  if (own)
    (
      host.fair as unknown as { deck: { revealAll(round: number): void } }
    ).deck.revealAll(1);
}

/** 방장이 남의 패를 본 뒤 파산하지 않고 카드를 낸다 */
async function playsOnInstead({ host }: OnecardRoom) {
  const { version } = stateOf(host);
  const play = viewOf(host).moves.find((m) => m.type === "play") as Action;
  host.match?.submit(play);
  await until(() => stateOf(host).version !== version, "이어 간 걸음");
}

const DRAW = drawsLast(0);
const BROKEN = { ok: false, reason: NOT_ENDED };

describe("열쇠를 받고 약속과 다르게 둔 방장", () => {
  it("약속하고 열쇠를 받은 뒤 다른 수를 두면 게임 끝에 짚는다", async () => {
    const room = await startOnecard({ bankrupt: true });
    const opened = countsOpenedKeys(room.guest as never);
    await toBrink(room, { canPlay: true });
    takesKeys(room.host, DRAW);
    await until(() => opened() > 0, "참가자 열쇠");
    await playsOnInstead(room);
    room.host.abandon();
    await until(() => room.audits.length > 0, "게임 끝 검증");
    expect(room.audits).toEqual([BROKEN]);
  });

  it("약속을 싣는다던 방장이 약속 없이 달라고 하면 열쇠를 내지 않고 알린다", async () => {
    const room = await startOnecard({ bankrupt: true });
    const opened = countsOpenedKeys(room.guest as never);
    await toBrink(room);
    takesKeys(room.host);
    await until(() => room.incidents.length > 0, "참가자 알림");
    expect(room.incidents[0]).toMatchObject({
      seat: 0,
      reason: ASKED_TOO_EARLY,
    });
    expect(opened()).toBe(0);
  });

  it("셋이 하다 둘이 남았을 때도 남은 사람과 빠진 사람이 모두 짚는다", async () => {
    const room = await startOnecard({ bankrupt: true, players: 3 });
    const opened = countsOpenedKeys(room.guest as never);
    await toBrink(room, { drawers: [1], canPlay: true });
    takesKeys(room.host, DRAW);
    await until(() => opened() > 0, "참가자 열쇠");
    await playsOnInstead(room);
    room.host.abandon();
    await until(() => room.audits.length === 2, "게임 끝 검증");
    expect(room.audits).toEqual([
      { ok: false, reason: NOT_ENDED },
      { ok: false, reason: NOT_ENDED },
    ]);
  });

  it("참가자가 하지 않은 행동을 약속하면 열쇠를 내지 않고 알린다", async () => {
    const room = await startOnecard({ bankrupt: true });
    const opened = countsOpenedKeys(room.guest as never);
    await toBrink(room);
    takesKeys(room.host, { ...DRAW, seat: 1 });
    await until(() => room.incidents.length > 0, "참가자 알림");
    expect(room.incidents[0]).toMatchObject({
      seat: 0,
      reason: PROMISE_NOT_MINE,
    });
    expect(opened()).toBe(0);
  });
});

describe("열쇠를 받고 제 열쇠는 내지 않은 방장", () => {
  /** 방장이 열쇠를 받아 놓고 제 것은 내지 않은 채 그만둔다 */
  async function withheld() {
    const room = await startOnecard({ bankrupt: true });
    const opened = countsOpenedKeys(room.guest as never);
    await toBrink(room);
    takesKeys(room.host, DRAW, false);
    await until(() => opened() > 0, "참가자 열쇠");
    return room;
  }

  it("그만두면 기다렸다가 짚는다", async () => {
    const { host, clock, audits } = await withheld();
    host.abandon();
    await until(() => {
      if (audits.length > 0) return true;
      clock.advance(500);
      return false;
    }, "게임 끝 검증");
    expect(audits).toEqual([
      { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
    ]);
  });

  it("판 끝 기록 없이 사라지면 방장을 짚지 않고, 통과로도 보지 않는다", async () => {
    const { host, audits } = await withheld();
    host.close();
    await until(() => audits.length > 0, "게임 끝 알림");
    expect(audits).toEqual([
      {
        ok: false,
        reason: "방장이 판 끝 기록을 공개하지 않고 나가 검증하지 못했어요.",
      },
    ]);
  });
});

describe("정직한 방장", () => {
  it("판 끝 기록이 방장의 열쇠보다 먼저 닿아도, 열쇠가 오면 통과한다", async () => {
    const { host, guest, incidents, audits, clock } = await startOnecard();
    const hostKeys = holdsFromHost(
      host as never,
      (m) => m.k === "keys" && m.reason === "audit",
    );
    const playing = playToEnd(host, guest, incidents);
    await until(() => hostKeys.count() > 0, "늦는 방장 열쇠");
    host.abandon();
    await playing;
    clock.advance(KEY_WAIT_MS - 1);
    expect(audits).toEqual([]);
    hostKeys.release();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });

  /** 게임이 끝나는 걸음에서 참가자의 열쇠를 기다리는 방 */
  async function waitingForKeys() {
    const room = await startOnecard();
    const { host, guest, incidents } = room;
    const keys = delaysOpeningKeys(guest as never);
    const playing = playToEnd(host, guest, incidents);
    await until(() => keys.count() > 0, "늦는 참가자 열쇠");
    return { ...room, keys, playing };
  }

  it("열쇠가 늦어도 물리지 않고 누구를 기다리는지 보이며, 오면 약속한 걸음으로 끝난다", async () => {
    const room = await waitingForKeys();
    const { host, guest, clock, incidents, audits, keys, playing } = room;
    const shown: number[][] = [];
    host.fair?.coordinator.keyWait?.onChange((devices) => shown.push(devices));
    const before = host.match?.actionLog().length ?? 0;
    await host.fair?.device.settled();
    clock.advance(KEY_WAIT_MS + KEY_ASK_MS);
    expect(shown).toEqual([[1]]);
    // 기다리는 동안 끝내려던 사람이 다시 눌러도 행동은 하나만 들어간다
    const mover = stateOf(host).turn === 0 ? host : guest;
    mover.match?.submit({ type: "draw" });
    keys.release();
    await playing;
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(host.match?.actionLog().length).toBe(before + 1);
    expect(stateOf(host).phase).toBe("over");
    expect(shown.at(-1)).toEqual([]);
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });

  it("열쇠를 기다리다 그만둬도 짚이지 않는다", async () => {
    const { host, audits, incidents, playing } = await waitingForKeys();
    host.abandon();
    await playing;
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  });
});
