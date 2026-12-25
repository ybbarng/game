// @vitest-environment node
// 다른 참가자가 섞은 덱이 나에게만 닿지 않아도, 방장에게 다시 받아 판이 이어진다
import {
  type FairDevice,
  hwatuDealId,
  KEY_ASK_MS,
  onecardDealId,
} from "@game/fair-play";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { playHwatu, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { onecardRoomKit } from "@/onecard/fair-table";

import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { TRICK_TABLES, type TrickRoom } from "./trick-room-fixture";

type Setup = Parameters<typeof setupHwatu>[0];

/** 화투와 원카드 방 */
const hwatuTable = (
  name: string,
  deal: number,
  { kit, rules, bot }: Pick<Setup, "kit" | "rules" | "bot">,
) => ({
  name,
  deal,
  async open(guests: number): Promise<TrickRoom> {
    const room = await setupHwatu({
      kit,
      rules,
      bot,
      guests,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    return {
      ...room,
      play: (done: () => boolean) => playHwatu({ ...room, bot, done }),
    } as never;
  },
});

const TABLES = [
  ...TRICK_TABLES.map((table) => ({ ...table, deal: 1 })),
  hwatuTable("민화투", hwatuDealId(1, 0), {
    kit: minhwatuRoomKit as never,
    rules: { ...STANDARD_RULES, players: 3 },
    bot: minhwatuBeginnerBot,
  }),
  hwatuTable("원카드", onecardDealId(1, 0), {
    kit: onecardRoomKit as never,
    rules: { ...STANDARD_ONECARD_RULES, players: 3 },
    bot: toKitBot(onecardBotFor(1)),
  }),
];

/** 둘째 참가자가 처음 섞은 덱이 첫째 참가자에게만 닿지 않는다. 아무도 연결이 끊긴 줄 모른다 */
function losesFirstDeck({ guests }: TrickRoom): () => boolean {
  const { transport } = guests[1] as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let lost = false;
  transport.send = (message, to) => {
    if (lost || message.k !== "chain") return send(message, to);
    lost = true;
    send(message, "host");
  };
  return () => lost;
}

it.each(TABLES)(
  "$name: 섞은 덱 하나가 닿지 않아도 방장에게 다시 받아 이어진다",
  async ({ open, deal }) => {
    const room = await open(2);
    const { host, clock, incidents } = room;
    const lost = losesFirstDeck(room);
    const started = host.start();
    const waitsFor = () =>
      (host.fair as { device: FairDevice } | null)?.device.shufflingAt(deal);
    // 방장은 그 덱을 받아 제 몫을 이어 하고, 이제 첫째 참가자를 기다린다
    await until(() => lost() && waitsFor() === 1, "첫째 참가자를 기다림");
    clock.advance(KEY_ASK_MS);
    await started;
    await room.play(() => (host.match?.actionLog().length ?? 0) >= 3);
    expect(incidents).toEqual([]);
  },
);
