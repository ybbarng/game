import {
  HOST_CHANGED_STEPS,
  type ManualClock,
  UNDONE_DIFFERS,
} from "@game/fair-play";
import { expect, it } from "vitest";

import {
  MORE_SEEDED_TABLES,
  SEEDED_TABLES,
  type SeededRoom,
  type SeededTable,
} from "./dealing-room-fixture";
import { playUntil, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import {
  openHearts,
  openMighty,
  type PlayableRoom,
} from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import { foundBy } from "./kill-again-fixture";
import { keepStore } from "./stale-store-fixture";
import { slipsInSnapshot } from "./unopened-round-fixture";

type Room = Pick<SeededRoom, "host" | "guests" | "store" | "reloadHost"> & {
  play(done: () => boolean): Promise<void>;
};

const oneGuest = (room: PlayableRoom): Room =>
  Object.assign(room, { guests: [room.guest] });

async function mighty(): Promise<Room> {
  const room = await openMighty();
  const play = (done: () => boolean) =>
    playUntil(room.host, [room.guest], done, true);
  return oneGuest(Object.assign(room, { play }));
}

const [MINHWATU, ONECARD, GOSTOP, NYRONGPPONG] = [
  ...SEEDED_TABLES,
  ...MORE_SEEDED_TABLES,
] as [SeededTable, SeededTable, SeededTable, SeededTable];

/** 응답 창은 시간이 다 되어야 닫힌다 */
async function nyrongppong(): Promise<Room> {
  const room = (await NYRONGPPONG.open(1)) as SeededRoom & {
    clock: ManualClock;
  };
  const { play } = room;
  room.play = (done) =>
    play(() => {
      if (done()) return true;
      const view = room.host.match?.current() as { phase?: string } | undefined;
      const busy = [room.host, ...room.guests].some((r) =>
        r.fair?.device.busy(),
      );
      if (view?.phase === "call" && !busy) room.clock.advance(1_000);
      return false;
    });
  return room;
}

const moves = (host: HostRoom) => host.match?.actionLog().length ?? 0;

/** 방장이 손에 든 카드로 할 수 있는 `types` 행동을 차례대로 해 보고, 받아들여진 것 가운데 `except`가 아닌 첫 행동을 둔다 */
function hostPlays(host: HostRoom, types: readonly string[], except = "") {
  const view = host.match?.current() as { hand?: string[] } | undefined;
  for (const type of types)
    for (const card of type === "draw" ? [undefined] : (view?.hand ?? [])) {
      const action = card === undefined ? { type } : { type, card };
      const text = JSON.stringify(action);
      if (text !== except && host.match?.submit(action as never).ok)
        return text;
    }
  throw new Error("방장이 둘 수 있는 것이 없다");
}

/** `from` 행동 뒤 방장 차례에서 한 번 두고, 그 앞만 남긴 채 돌아와 다른 것을 둔다 */
async function goesBack(
  room: Room,
  { from, types }: { from: number; types: string[] },
): Promise<void> {
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  const hostTurn = () => {
    const decision = room.host.match?.current().decision as
      | { kind?: string }
      | string
      | null
      | undefined;
    // 나이롱뽕은 먹는 차례 말고 버리는 차례
    return decision != null && (decision as { kind?: string }).kind !== "draw";
  };
  await room.play(() => moves(room.host) >= from && hostTurn());
  await until(() => {
    const saved = room.store.load()?.saved.match as
      | { resume?: { log: unknown[] } }
      | null
      | undefined;
    return saved?.resume?.log.length === moves(room.host);
  });
  const kept = keepStore(room.store);
  const first = hostPlays(room.host, types);
  await until(() =>
    room.guests.every((g) => (g.fair?.hostSteps.at ?? 0) > kept),
  );
  room.host = await room.reloadHost();
  await until(() => room.guests.every((g) => g.fair?.hostSteps.at === kept));
  await until(hostTurn);
  hostPlays(room.host, types, first);
}

const STOPPED = [{ seat: null, reason: UNDONE_DIFFERS }];

const TABLES = {
  마이티: { open: mighty, from: 6, types: ["play"] },
  하트: {
    open: async () => oneGuest(await openHearts()),
    from: 6,
    types: ["play"],
  },
  민화투: { open: () => MINHWATU.open(1), from: 0, types: ["play"] },
  고스톱: { open: () => GOSTOP.open(1), from: 0, types: ["play"] },
  나이롱뽕: { open: nyrongppong, from: 0, types: ["discard"] },
  원카드: { open: () => ONECARD.open(1), from: 2, types: ["draw", "play"] },
};

/** 돌아온 방장이 전과 다르게 두면 참가자 기기가 이름 없이 멈춘다. 게임이 많아 시험 파일 둘이 나눠 돌린다 */
export function stopsWhenHostDiffers(names: (keyof typeof TABLES)[]): void {
  it.each(names)(
    "%s: 돌아온 방장이 다르게 두면 이름 없이 멈춘다",
    async (name) => {
      const { open, ...at } = TABLES[name];
      const room = await open();
      const [guest] = room.guests as [GuestRoom];
      const found = foundBy(guest);
      await goesBack(room, at);
      await until(() => found.length > 0);
      expect(found).toEqual(STOPPED);
      expect(guest.fair?.device.sealed).toBe(true);
    },
  );
}

/** 방장이 참가자에게 걸음 하나를 더 알렸다. 방장이 다시 보내는 지난 걸음에는 그것이 없다 */
async function toldExtraStep(room: Room) {
  const [guest] = room.guests as [GuestRoom];
  const found = foundBy(guest);
  await room.host.start();
  await until(() => guest.match !== null);
  const extra = slipsInSnapshot(room.host as never, (view) => view);
  await room.play(extra.done);
  return { guest, found };
}

/** 끊긴 적 없는 방장이 앞서 알린 걸음을 빼고 지난 걸음을 다시 보내면 참가자 기기가 방장을 짚으며 멈춘다 */
export function namesHostThatRewrites(names: (keyof typeof TABLES)[]): void {
  it.each(names)(
    "%s: 끊긴 적 없는 방장이 알린 걸음을 바꾸면 방장을 짚는다",
    async (name) => {
      const { guest, found } = await toldExtraStep(await TABLES[name].open());
      const { hostId, sendJoin } = guest as unknown as {
        hostId: string;
        sendJoin(hostId: string): Promise<void>;
      };
      await sendJoin.call(guest, hostId);
      await until(() => found.length > 0);
      expect(found).toEqual([{ seat: 0, reason: HOST_CHANGED_STEPS }]);
      expect(guest.fair?.device.sealed).toBe(true);
    },
  );
}

/** 끊겼다 다시 이어졌으면 그 앞에서 들은 것으로는 방장을 짚지 않는다 */
export function stopsUnnamedAfterRelink(): void {
  it.each(["both", "none"] as const)(
    "다시 이어진 뒤에 걸음이 달라졌으면 이름 없이 멈춘다(끊김을 안 쪽: %s)",
    async (noticed) => {
      const room = await MINHWATU.open(1);
      const { found } = await toldExtraStep(room as never);
      room.net.disconnect("g0", noticed);
      room.net.reconnect("g0");
      await until(() => found.length > 0);
      expect(found).toEqual(STOPPED);
    },
  );
}
