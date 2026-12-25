/** 시험 도우미: 첫 판을 섞고 나누는 동안을 보는 암호화방 */
import { type FairDevice, hwatuDealId, onecardDealId } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";

import { gostopRoomKit } from "@/gostop/fair-table";
import {
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
} from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { onecardRoomKit } from "@/onecard/fair-table";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import type { HostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import type { TrickRoom, TrickTable } from "./trick-room-fixture";

type Setup = Parameters<typeof setupHwatu>[0];

export interface DealingTable extends Pick<TrickTable, "name" | "kit"> {
  /** 첫 판의 섞기 번호 */
  deal: number;
  open(guests: number): Promise<TrickRoom>;
}

export interface SeededRoom extends TrickRoom {
  audits: AuditResult[];
  /** 방장 탭의 저장소 */
  store: HostStore;
  /** 방장이 탭을 새로고침해 남긴 방으로 다시 연다 */
  reloadHost(): Promise<HostRoom>;
}

export interface SeededTable extends DealingTable {
  /** `seed`를 주면 그 씨앗으로 섞는다 */
  open(guests: number, seed?: string): Promise<SeededRoom>;
}

const seededTable = (
  name: string,
  deal: number,
  { kit, rules, bot }: Pick<Setup, "kit" | "rules" | "bot">,
): SeededTable => ({
  name,
  kit,
  deal,
  async open(guests, seed) {
    const options = {
      kit,
      rules,
      bot,
      guests,
      botLevel: 0,
      ...(seed ? { seed } : {}),
    };
    const room = await setupHwatu({
      ...options,
      hostStore: true,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const store = room.store as NonNullable<typeof room.store>;
    const opened = {
      ...room,
      play: (done: () => boolean) =>
        playHwatu({ ...room, host: opened.host, bot, done }),
      async reloadHost() {
        // 진행은 한 차례 뒤에 남는다
        await new Promise((resolve) => setTimeout(resolve, 0));
        // 새로고침한 탭은 방을 닫는다고 말하지 못하고 끊긴다
        room.net.disconnect(opened.host.transport.selfId);
        room.tab?.reload(opened.host);
        const tab = reloadTab(store);
        const host = new HostRoom({
          transport: room.net.join("host-2"),
          ...hwatuHostOptions({
            ...options,
            clock: room.clock,
            random: room.random.child("reloaded"),
            store: tab.store,
          }),
          restore: store.load(),
        } as never);
        host.onIncident((notice) => room.incidents.push(notice));
        closeWhenDone(host);
        opened.host = host as never;
        return host as never;
      },
    };
    return opened as never;
  },
});

/** 시드를 먼저 공개하고 첫 판을 나눈 뒤에 대국을 만드는 게임(세 명) */
export const SEEDED_TABLES: SeededTable[] = [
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

/** 같은 화투 판을 쓰는 나머지 둘. 진행은 민화투가 보고, 여기서는 같은 길에 드는지만 본다 */
export const MORE_SEEDED_TABLES: SeededTable[] = [
  seededTable("고스톱", hwatuDealId(1, 0), {
    kit: gostopRoomKit as never,
    rules: GOSTOP3_RULES,
    bot: gostopBeginnerBot,
  }),
  seededTable("나이롱뽕", hwatuDealId(1, 0), {
    kit: nyrongppongRoomKit as never,
    rules: { ...NYRONGPPONG_RULES, players: 3 },
    bot: nyrongppongBeginnerBot,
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
