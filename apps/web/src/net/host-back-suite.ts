import { type ManualClock, UNDONE_DIFFERS } from "@game/fair-play";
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
import { keepStore } from "./stale-store-fixture";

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

/** 참가자 기기가 스스로 찾아 알린 것 */
function foundBy(guest: GuestRoom) {
  const found: { seat: number | null; reason: string }[] = [];
  guest.on("incident", ({ seat, reason, own }) => {
    if (own) found.push({ seat, reason });
  });
  return found;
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
