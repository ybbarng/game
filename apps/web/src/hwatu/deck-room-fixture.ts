/** 시험 도우미: 방장이 더미를 연 때를 참가자가 적는지 보는 민화투 방. 방장과 참가자 하나, 셋이면 나머지는 컴퓨터 */
import type { KeyReleases } from "@game/fair-play";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

export interface DeckMessage {
  k?: string;
  t?: string;
  by?: { at: number };
}

export async function deckRoom(players: 2 | 3 = 2) {
  const room = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players, rounds: 1 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host } = room;
  const guest = room.guests[0] as AnyGuest;
  const { transport } = host as unknown as {
    transport: { send(message: DeckMessage, to?: string): void };
  };
  /** 방장이 지금까지 더미를 열라고 한 메시지 */
  const asked: DeckMessage[] = [];
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if (message.k === "deck") asked.push(message);
    send(message, to);
  };
  /** 참가자가 받을 때의 화면을 적은 요청의 기록 자리 */
  const noted = () =>
    (
      guest.fair as { releases: Pick<KeyReleases, "deckOpenings"> } | null
    )?.releases.deckOpenings
      .filter((d) => d.view !== undefined)
      .map((d) => d.by.at) ?? [];
  const played = () => host.match?.actionLog().length ?? 0;
  return {
    ...room,
    guest,
    transport,
    asked,
    noted,
    heard: () => heard(guest),
    /** 기록이 이만큼 될 때까지 두고, 방장이 연 더미를 참가자가 모두 들을 때까지 기다린다 */
    async playTo(moves: number) {
      await playHwatu({
        ...room,
        bot: minhwatuBeginnerBot,
        done: () => played() >= moves,
      });
      await until(() => heard(guest) === asked.at(-1)?.by?.at, "요청을 들음");
    },
    /** 이어진 채 놓친 것을 청한다. 카드 값이 늦을 때 참가자 기기가 하는 일이다 */
    ask: () =>
      (guest as unknown as { sendJoin(to: string): Promise<void> }).sendJoin(
        "host",
      ),
  };
}

/** 이 연결로 보내는 것 가운데 `late`인 것이 늦는다. `arrive`를 부르면 보낸 차례대로 닿고, 그 뒤로는 늦지 않는다 */
export function lateMessages(
  line: { send(message: DeckMessage, to?: string): void },
  late: (message: DeckMessage) => boolean,
) {
  const send = line.send.bind(line);
  const waiting: Parameters<typeof send>[] = [];
  line.send = (...sent) => {
    if (late(sent[0])) waiting.push(sent);
    else send(...sent);
  };
  return {
    waiting,
    arrive() {
      line.send = send;
      for (const sent of waiting) send(...sent);
    },
  };
}

/** 참가자 기기가 마지막으로 받은 더미 요청의 기록 자리 */
function heard(guest: AnyGuest): number | undefined {
  const { coordinator } = guest.fair as unknown as {
    coordinator: {
      ctxOf(round: number): { requests: { by?: { at: number } }[] };
    };
  };
  return coordinator.ctxOf(1).requests.at(-1)?.by?.at;
}
