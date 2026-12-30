/** 시험 도우미: 나이롱뽕 응답 창에서 뽕을 부르고 기다리는데 방장이 앞 화면으로 돌아왔다. 다시 열린 창은 누르지 않고 지나간다 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { expect } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { keepStore } from "@/net/stale-store-fixture";
import { ONLINE_CALL_SECONDS } from "@/nyrongppong/settings";

import { type AnyGuest, type AnyHost, playHwatu } from "./fair-room-fixture";
import {
  openNyrongppong,
  reloadGuest,
  reloadHost,
  shown,
} from "./nyrongppong-reload-guest-fixture";

const beginner = {
  ...nyrongppongBeginnerBot,
  decide: (view: never) => nyrongppongBeginnerBot.decide(view, { seed: 1 }),
};

/**
 * 참가자가 뽕을 부를 수 있는 창까지 두고, 부른 결과를 기다리는 동안 방장이 새로고침한다. `window`는 그 창까지의 기록 수,
 * `kept`는 돌아온 방장에게 남은 기록 수
 */
export async function calledThenBack(
  seed: string,
  players: 2 | 3,
  window: number,
  { kept = window - 1, together = false } = {},
) {
  const room = await openNyrongppong(seed, players);
  const now = { guest: room.guest as AnyGuest, audits: [] as AuditResult[] };
  now.guest.on("audit", (result) => now.audits.push(result));
  const log = () => room.now.host.match?.actionLog().length ?? 0;
  /** 참가자는 자기 차례에만 두고, 응답 창은 아무도 누르지 않으면 지나간다 */
  const play = (done: () => boolean) => {
    let acted: unknown = null;
    const tick = () => {
      const { guest } = now;
      const view = shown(guest);
      if (view?.decision && view.phase !== "call" && view !== acted) {
        acted = view;
        guest.match?.submit(beginner.decide(view as never) as never);
      }
      const devices: (AnyHost | AnyGuest)[] = [room.now.host, guest];
      const { host } = room.now;
      if (done() || host.match?.rawState().phase !== "call") return;
      if (shown(host)?.decision || devices.some((d) => d.fair?.device.busy()))
        return;
      room.clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
    };
    const { incidents } = room;
    const { host } = room.now;
    return playHwatu({
      host,
      guests: [],
      bot: beginner,
      done,
      incidents,
      tick,
    });
  };
  const reload = async () => {
    const { host } = room.now;
    const { fresh, audits } = await reloadGuest({ ...room, host }, now.guest);
    Object.assign(now, { guest: fresh, audits });
  };
  await room.now.host.start();
  await play(() => log() === kept);
  if (!room.store) throw new Error("방장 저장소가 없다");
  expect(keepStore(room.store)).toBe(kept);
  await play(() => log() === window && shown(now.guest)?.decision != null);
  room.net.disconnect(room.now.host.transport.selfId);
  expect(now.guest.match?.submit({ type: "call" } as never)).toEqual({
    ok: true,
  });
  if (together) room.net.disconnect("g0");
  const back = reloadHost(room);
  if (together) await reload();
  await back;
  expect(now.guest.match?.awaiting()).toBe(false);
  return { room, now, log, play, reload };
}
