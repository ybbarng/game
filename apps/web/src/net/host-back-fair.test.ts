// @vitest-environment node
/** 암호화방: 방장의 브라우저가 꺼졌다 살아나 몇 행동 앞에서 이어 해도, 이어져 있던 참가자의 판과 확인이 이어진다 */
import { expect, it } from "vitest";

import { playUntil as playHearts } from "@/hearts/fair-room-fixture";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { playUntil as playMighty, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { openHearts, openMighty } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import type { HostStore } from "./host-store";
import { keepStore } from "./stale-store-fixture";
import { auditsOf, verdictIn } from "./trick-room-fixture";

interface Table {
  host: HostRoom;
  readonly guest: GuestRoom;
  readonly store: HostStore;
  reloadHost(): Promise<HostRoom>;
  /** 모두 컴퓨터처럼 둔다 */
  play(done: () => boolean): Promise<void>;
}

const moves = ({ host }: Table): number => host.match?.actionLog().length ?? 0;

async function mighty(): Promise<Table> {
  const table: Table = {
    ...(await openMighty()),
    play: (done) => playMighty(table.host, [table.guest], done),
  };
  return table;
}

async function hearts(): Promise<Table> {
  const table: Table = {
    ...(await openHearts()),
    play: (done) =>
      playHearts(table.host as never, [table.guest] as never, done, []),
  };
  return table;
}

/** `from`번째 행동까지만 남기고 `lost` 행동 뒤에 꺼졌다 돌아온다 */
async function comeBack(
  table: Table,
  from: number,
  lost: number,
): Promise<void> {
  await table.play(() => moves(table) >= from);
  const kept = keepStore(table.store);
  await table.play(() => moves(table) >= kept + lost);
  table.host = await table.reloadHost();
  expect(moves(table)).toBe(kept);
  await until(() => table.host.lobby().seats[1]?.connected === true);
}

it.each([
  { name: "마이티", open: mighty, from: 8, lost: 3 },
  { name: "하트", open: hearts, from: 8, lost: 3 },
  { name: "하트(카드를 넘기는 중)", open: hearts, from: 1, lost: 6 },
])(
  "$name: $lost 행동을 잃고 돌아와도 카드가 어긋나지 않고 이어 둔다",
  async ({ open, from, lost }) => {
    const table = await open();
    await table.host.start();
    await until(() => table.guest.match !== null);
    const incidents: unknown[] = [];
    table.guest.on("incident", (notice) => incidents.push(notice));
    await comeBack(table, from, lost);
    await table.play(() => moves(table) >= 14 || incidents.length > 0);
    expect(incidents).toEqual([]);
  },
);

it("민화투: 네 행동을 잃고 돌아와 끝까지 두면 문제가 없다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const table = Object.assign(room, { guest: room.guests[0] as GuestRoom });
  await room.host.start();
  await until(() => table.guest.match !== null);
  const audits = auditsOf(table.guest);
  await comeBack(table, 6, 4);
  await table.play(() => audits.length > 0);
  expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
});
