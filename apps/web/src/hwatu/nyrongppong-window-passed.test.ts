// @vitest-environment node
/** 마지막 응답 창에서 뽕을 부르고 기다리는데 방장이 한 걸음 앞에서 돌아왔다. 다시 열린 창은 누르지 않고 지나간다 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { expect, it } from "vitest";

import { CHOSE_AGAIN } from "@/net/fair-verify";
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
/** 참가자가 뽕을 부를 수 있는 마지막 창까지의 기록 수(씨앗 `w15`) */
const LAST_WINDOW = 66;

it.each([
  { who: "방장만", together: false },
  { who: "참가자도 함께", together: true },
])(
  "$who 새로고침했고 창이 지나간 뒤 게임이 끝나면, 아무도 짚지 않고 확인하지 못했다고 맺는다",
  async ({ together }) => {
    const room = await openNyrongppong("w15", 3);
    let guest: AnyGuest = room.guest;
    let audits: AuditResult[] = [];
    guest.on("audit", (result) => audits.push(result));
    const log = () => room.now.host.match?.actionLog().length ?? 0;
    /** 참가자는 자기 차례에만 두고, 응답 창은 아무도 누르지 않으면 지나간다 */
    const play = (done: () => boolean) => {
      let acted: unknown = null;
      const tick = () => {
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
    await room.now.host.start();
    await play(() => log() === LAST_WINDOW - 1);
    if (!room.store) throw new Error("방장 저장소가 없다");
    expect(keepStore(room.store)).toBe(LAST_WINDOW - 1);
    await play(() => log() === LAST_WINDOW && shown(guest)?.decision != null);
    room.net.disconnect(room.now.host.transport.selfId);
    expect(guest.match?.submit({ type: "call" } as never)).toEqual({
      ok: true,
    });

    if (together) room.net.disconnect("g0");
    const back = reloadHost(room);
    if (together) {
      const { fresh, audits: told } = await reloadGuest(
        { ...room, host: room.now.host },
        guest,
      );
      guest = fresh;
      audits = told;
    }
    await back;
    expect(guest.match?.awaiting()).toBe(false);
    await play(() => audits.length > 0);
    expect(room.incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true, unchecked: CHOSE_AGAIN }]);
  },
);
