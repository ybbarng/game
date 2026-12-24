// @vitest-environment node
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import * as hearts from "@/hearts/fair-room-fixture";

import { closeWhenDone } from "./close-when-done";
import * as mighty from "./fair-room-fixture";
import { type ReloadRoom, verdictAfterReload } from "./host-reload-round-suite";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";

const RULES = presetRules("standard3");
/** 하트가 한 판에 끝나지 않는 끝 점수 */
const LONG = 100;

async function openMighty(): Promise<ReloadRoom> {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await mighty.setup(RULES, 1, tab.store);
  const { net, host, guests, incidents, clock, random } = room;
  return {
    ...room,
    guest: guests[0] as never,
    play: (current, done) =>
      mighty.playUntil(
        current,
        guests,
        () => done() || incidents.length > 0,
        true,
      ),
    reopen: () => {
      tab.reload(host);
      const again = new HostRoom({
        transport: net.join("host-again"),
        ...mighty.hostOptions(
          RULES,
          clock,
          reloadTab(store).store,
          random.child("again"),
        ),
        restore: store.load() as never,
      });
      again.onIncident((n) => incidents.push(n));
      closeWhenDone(again);
      return again;
    },
  };
}

async function openHearts(): Promise<ReloadRoom> {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await hearts.setup(1, tab.store, undefined, LONG);
  const { net, host, guests, incidents, clock, random } = room;
  return {
    ...room,
    guest: guests[0] as never,
    play: (current, done) =>
      hearts.playUntil(current as never, guests as never, done, incidents),
    reopen: () => {
      tab.reload(host);
      const again = new HostRoom({
        transport: net.join("host-again"),
        ...hearts.hostOptions(
          clock,
          reloadTab(store).store,
          LONG,
          random.child("again"),
        ),
        restore: store.load() as never,
      });
      again.onIncident((n) => incidents.push(n));
      closeWhenDone(again);
      return again;
    },
  };
}

it.each([
  ["마이티", openMighty],
  ["하트", openHearts],
])(
  "%s 암호화방: 방장이 둘째 판 첫 화면을 보내자마자 새로고침해도 참가자의 게임 끝 검증은 통과한다",
  async (_name, open) => {
    expect(await verdictAfterReload(await open())).toEqual([{ ok: true }]);
  },
);
