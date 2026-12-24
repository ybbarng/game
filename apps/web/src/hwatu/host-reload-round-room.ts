/** 시험 틀: 두 판짜리 화투 암호화방에서 둘째 판 첫 화면을 보내자마자 새로고침하는 방장(`net/host-reload-round-suite.ts`) */
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import {
  type ReloadRoom,
  verdictAfterReload,
} from "@/net/host-reload-round-suite";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";
import { ONLINE_CALL_SECONDS } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  type AnyHost,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
} from "./fair-room-fixture";

type Table = { name: string } & Pick<
  Parameters<typeof setupHwatu>[0],
  "kit" | "rules" | "bot"
>;

async function openRoom(table: Table): Promise<ReloadRoom> {
  const options = { ...table, botLevel: 0 };
  const room = await setupHwatu({
    ...options,
    guests: 1,
    hostStore: true,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { net, host, guests, incidents, clock, random, store, tab } = room;
  if (!store || !tab) throw new Error("저장소가 없다");
  const guest = guests[0] as AnyGuest;
  /** 나이롱뽕: 뽕을 부를 사람이 없는 창이면 시계를 끝까지 보낸다 */
  const passCall = (current: AnyHost) => {
    const { phase } = (current.match?.rawState() ?? {}) as { phase?: string };
    const busy = [current, guest].some(
      (r) =>
        r.fair?.device.busy() ||
        (r.match?.current() as { decision?: unknown } | undefined)?.decision,
    );
    if (phase === "call" && !busy)
      clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
  };
  return {
    ...room,
    guest,
    play: (current, done) =>
      playHwatu({
        host: current,
        guests,
        bot: table.bot,
        incidents,
        done,
        tick: () => passCall(current),
      }),
    reopen: () => {
      tab.reload(host);
      const again: AnyHost = new HostRoom({
        transport: net.join("host-again"),
        ...hwatuHostOptions({
          ...options,
          clock,
          store: reloadTab(store).store,
          random: random.child("again"),
        }),
        restore: store.load(),
      } as never);
      again.onIncident((n) => incidents.push(n));
      closeWhenDone(again);
      return again;
    },
  };
}

export function hostReloadPasses(tables: readonly Table[]): void {
  it.each(tables)(
    "$name 암호화방: 방장이 둘째 판 첫 화면을 보내자마자 새로고침해도 참가자의 게임 끝 검증은 통과한다",
    async (table) => {
      expect(await verdictAfterReload(await openRoom(table))).toEqual([
        { ok: true },
      ]);
    },
  );
}
