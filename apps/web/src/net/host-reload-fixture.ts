/** 시험 도우미: 방장이 새로고침할 수 있는 마이티·하트 방. 참가자는 따로 정하지 않으면 하나다 */
import { presetRules } from "@game/mighty-engine";

import * as hearts from "@/hearts/fair-room-fixture";

import * as mighty from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { hostReloader } from "./host-reloader-fixture";
import type { HostRoom } from "./host-room";
import { type HostStore, memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import type { MemoryNetwork } from "./transport";

export interface ReloadRoom {
  net: MemoryNetwork;
  host: HostRoom;
  guest: GuestRoom;
  incidents: unknown[];
  /** 방장 탭의 저장소 */
  store: HostStore;
  /** 방장이 탭을 새로고침해 남긴 방으로 다시 연다 */
  reloadHost(): Promise<HostRoom>;
}

/** `fair`가 거짓이면 일반방. `guest`는 첫 참가자다 */
export async function openMighty(
  fair = true,
  players = 1,
): Promise<ReloadRoom & { guests: GuestRoom[] }> {
  const rules = presetRules("standard3");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await mighty.setup(rules, players, tab.store);
  if (!fair) room.host.setFair(null);
  return {
    ...room,
    guest: room.guests[0] as GuestRoom,
    store,
    reloadHost: hostReloader({
      ...room,
      store,
      tab,
      options: (kept, random) =>
        mighty.hostOptions(rules, room.clock, kept, random),
    }),
  };
}

export interface PlayableRoom extends ReloadRoom {
  /** 모두 컴퓨터처럼 둔다 */
  play(done: () => boolean): Promise<void>;
}

export async function openHearts(): Promise<PlayableRoom> {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await hearts.setup(1, tab.store);
  const { host, guests, incidents, clock } = room;
  return {
    net: room.net,
    host: host as never,
    guest: guests[0] as never,
    incidents,
    store,
    play: (done) =>
      hearts.playUntil(host as never, guests as never, done, incidents),
    reloadHost: hostReloader({
      ...room,
      store,
      tab,
      options: (kept, random) =>
        hearts.hostOptions(clock, kept, undefined, random),
    }),
  };
}
