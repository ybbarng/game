/** 화투 암호화방에서 카드를 낸 뒤 뒤집을 카드의 열쇠만 늦게 닿는 방 */
import { KEY_WAIT_MS } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { MATGO_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";

import { gostopRoomKit } from "@/gostop/fair-table";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { HostRestore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import {
  type AnyGuest,
  type AnyHost,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
} from "./fair-room-fixture";

export const MINHWATU = {
  game: "민화투",
  kit: minhwatuRoomKit,
  rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
  bot: minhwatuBeginnerBot,
};
export const GOSTOP = {
  game: "고스톱",
  kit: gostopRoomKit,
  rules: { ...MATGO_RULES, rounds: 1 },
  bot: gostopBeginnerBot,
};
export type Wire = { t?: string; k?: string; reason?: string; by?: unknown };

/** 이 자리가 낸 카드. 기록 차례대로 */
export const cardsOf = (host: AnyHost, seat: number) =>
  (host.match?.actionLog() ?? [])
    .filter((e) => (e as { seat: number }).seat === seat)
    .map((e) => (e.action as { card?: string }).card)
    .filter((card) => card !== undefined);

/** `seat`가 카드를 내 방장이 뒤집을 카드를 열라고 했고, 참가자의 그 열쇠만 아직 닿지 않았다 */
export async function untilFlip(
  { kit, rules, bot }: typeof MINHWATU | typeof GOSTOP,
  seat: number,
  /** `oldScreen`: 방장이 더미를 어떤 행동에 쓰는지 싣지 않는다 */
  { oldScreen = false } = {},
) {
  const room = await setupHwatu({
    kit,
    rules,
    guests: 1,
    bot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    hostStore: true,
  });
  const { host, guests } = room;
  const guest = guests[0] as AnyGuest;
  let flipping = false;
  const { transport } = host as unknown as {
    transport: { send(message: Wire, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const view = host.match?.current() as { turn?: number } | undefined;
    if (message.k === "deck" && view?.turn === seat) flipping = true;
    const { by: _, ...old } = message;
    send(oldScreen ? old : message, to);
  };
  const late = holdsFromHost(
    guest as never,
    (m) => flipping && m.k === "keys" && m.reason === "deal",
  );
  const errors: string[] = [];
  host.onOwnError((e) => errors.push(e));
  guest.on("rejected", (r) => errors.push(JSON.stringify(r)));
  await host.start();
  const play = (on: AnyHost, done: () => boolean) =>
    playHwatu({ ...room, host: on, bot, done });
  await play(host, () => late.count() > 0);
  const before = cardsOf(host, seat);
  return { ...room, guest, late, errors, play, before };
}

export type LateFlipRoom = Awaited<ReturnType<typeof untilFlip>>;

/** 새로고침한 방장. `asSaved`는 이어받을 저장본을 바꾼다 */
export function reloaded(
  room: LateFlipRoom,
  { kit, rules, bot }: typeof MINHWATU,
  asSaved = (restore: HostRestore | null) => restore,
): AnyHost {
  const { net, store, tab, host, clock, random, incidents } = room;
  if (!store || !tab) throw new Error("방장 저장소가 없다");
  net.disconnect("host");
  tab.reload(host);
  const restore = asSaved(store.load());
  const again = new HostRoom({
    transport: net.join("host1"),
    ...hwatuHostOptions({
      kit,
      rules,
      bot,
      botLevel: 0,
      clock,
      store: reloadTab(store).store,
      random: random.child("reloaded"),
    }),
    ...(restore ? { restore } : {}),
  } as never) as AnyHost;
  again.onIncident((n) => incidents.push(n));
  closeWhenDone(again);
  return again;
}

/** 열쇠를 기다리는 시간이 지났다 */
export async function waitTooLong({ host, clock }: LateFlipRoom) {
  const { device } = host.fair as unknown as {
    device: { idle(): Promise<void> };
  };
  await device.idle();
  clock.advance(KEY_WAIT_MS + 1_000);
  await device.idle();
}
