/** 시험 도우미: 나이롱뽕 응답 창이 닫힌 뒤 방장이 창 앞으로 돌아와, 모두 전과 같이 두고 게임을 끝낸다 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import type { Action, NyrongppongView } from "@game/nyrongppong-engine";
import { expect } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { keepStore } from "@/net/stale-store-fixture";
import { ONLINE_CALL_SECONDS } from "@/nyrongppong/settings";

import { type AnyHost, playHwatu } from "./fair-room-fixture";
import {
  openNyrongppong,
  reloadHost,
  shown,
} from "./nyrongppong-reload-guest-fixture";

/** 씨앗 `v2`에서 방장이 넘길 수 있는 첫 창은 기록 17개 뒤에 열린다 */
const WINDOW = 17;

/** 방장이 창에서 넘기기까지 돌아오기 전에는 1초, 뒤에는 `thinks`ms가 걸린다. `returned`는 돌아온 방장에게 할 일 */
export async function closedThenBack(
  thinks: number,
  returned: (host: AnyHost) => void = () => {},
) {
  const room = await openNyrongppong("v2", 3);
  const audits: AuditResult[] = [];
  room.guest.on("audit", (result) => audits.push(result));
  const log = () => room.now.host.match?.actionLog() ?? [];
  /** 창에서 방장이 넘긴 걸음과 창이 닫힌 걸음의 쓴 시간 */
  const spent = () =>
    log()
      .slice(WINDOW, WINDOW + 2)
      .map((entry) => (entry.action as { spent?: number }).spent);
  let wait = 1000;
  const bot = {
    ...nyrongppongBeginnerBot,
    decide: (view: NyrongppongView): Action => {
      if (view.phase !== "call")
        return nyrongppongBeginnerBot.decide(view, { seed: 1 } as never);
      if (view.mySeat === 0) room.clock.advance(wait);
      return { type: "pass" };
    },
  };
  const play = (done: () => boolean) =>
    playHwatu({
      host: room.now.host,
      guests: room.guests,
      bot,
      done,
      incidents: room.incidents,
      tick: () => {
        const devices = [room.now.host, ...room.guests];
        if (done() || room.now.host.match?.rawState().phase !== "call") return;
        if (devices.some((d) => d.fair?.device.busy() || shown(d)?.decision))
          return;
        room.clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
      },
    });
  await room.now.host.start();
  const kept = WINDOW - 2;
  await play(() => log().length === kept);
  if (!room.store) throw new Error("방장 저장소가 없다");
  expect(keepStore(room.store)).toBe(kept);
  await play(() => log().length > WINDOW + 2);
  expect(spent()).toEqual([1000, 2001]);
  returned(await reloadHost(room));
  wait = thinks;
  await play(() => audits.length > 0);
  return { spent: spent(), incidents: room.incidents, audits };
}
