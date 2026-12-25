/** 시험 도우미: 첫 판을 섞고 나누는 동안을 보는 암호화방 */
import { type FairDevice, hwatuDealId, onecardDealId } from "@game/fair-play";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";

import { playHwatu, setupHwatu } from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { onecardRoomKit } from "@/onecard/fair-table";

import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import type { TrickRoom, TrickTable } from "./trick-room-fixture";

type Setup = Parameters<typeof setupHwatu>[0];

export interface DealingTable extends Pick<TrickTable, "name" | "kit"> {
  /** 첫 판의 섞기 번호 */
  deal: number;
  open(guests: number): Promise<TrickRoom>;
}

const seededTable = (
  name: string,
  deal: number,
  { kit, rules, bot }: Pick<Setup, "kit" | "rules" | "bot">,
): DealingTable => ({
  name,
  kit,
  deal,
  async open(guests) {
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

/** 시드를 먼저 공개하고 첫 판을 나눈 뒤에 대국을 만드는 게임(세 명) */
export const SEEDED_TABLES: DealingTable[] = [
  seededTable("민화투", hwatuDealId(1, 0), {
    kit: minhwatuRoomKit as never,
    rules: { ...STANDARD_RULES, players: 3 },
    bot: minhwatuBeginnerBot,
  }),
  seededTable("원카드", onecardDealId(1, 0), {
    kit: onecardRoomKit as never,
    rules: { ...STANDARD_ONECARD_RULES, players: 3 },
    bot: toKitBot(onecardBotFor(1)),
  }),
];

/** 방장이 다음 섞은 덱을 기다리는 기기 */
export const shufflingAt = ({ host }: TrickRoom, deal: number) =>
  (host.fair as { device: FairDevice } | null)?.device.shufflingAt(deal);

/** 둘째 참가자가 처음 섞은 덱이 첫째 참가자에게만 닿지 않는다. 아무도 연결이 끊긴 줄 모른다 */
export function losesFirstDeck({ guests }: TrickRoom): () => boolean {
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
