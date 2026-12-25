// @vitest-environment node
/** 암호화방에서 참가자는 카드 이름으로 낸다. 방장이 모르는 카드에 붙인 자리 표를 내면 거절하고 게임은 이어진다 */

import { isToken } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { heartsIntermediateBot } from "@game/hearts-ai";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { heartsRoomKit } from "@/hearts/fair-table";
import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";

import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";

interface Table {
  turn?: number;
  hands?: string[][];
  round?: { turn: number | null; hands: string[][] };
}

it.each([
  ["민화투", minhwatuRoomKit, MINHWATU_RULES, minhwatuBeginnerBot, "play"],
  ["고스톱", gostopRoomKit, GOSTOP3_RULES, gostopBeginnerBot, "play"],
  [
    "나이롱뽕",
    nyrongppongRoomKit,
    NYRONGPPONG_RULES,
    nyrongppongBeginnerBot,
    "discard",
  ],
  ["하트", heartsRoomKit, WINDOWS_RULES, heartsIntermediateBot, "play"],
])(
  "%s: 자리 표를 내면 거절하고, 그 사람이 진짜 카드로 이어서 둔다",
  async (_name, kit, rules, bot, type) => {
    const options = { bot: bot as never, botLevel: 0 };
    const room = await setupHwatu({
      ...options,
      kit: kit as never,
      rules,
      guests: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    });
    const { host, clock, incidents } = room;
    const guest = room.guests[0] as AnyGuest;
    await host.start();
    const table = () => {
      const state = host.match?.rawState() as Table;
      return state.round ?? state;
    };
    const play = (done: () => boolean) =>
      playHwatu({ ...room, ...options, done, tick: () => clock.advance(200) });
    await play(
      () =>
        table().turn === guest.seat &&
        (guest.match?.current() as { decision?: unknown } | undefined)
          ?.decision != null,
    );
    const card = table().hands?.[guest.seat as number]?.[0] ?? "";
    expect(isToken(card)).toBe(true);
    const answers: string[] = [];
    guest.on("rejected", (e) => answers.push(String(e)));
    const log = () => host.match?.actionLog() ?? [];
    const before = log().length;
    guest.transport.send(
      {
        t: "action",
        action: { type, card },
      } as never,
      host.transport.selfId,
    );
    await until(() => answers.length > 0 || log().length > before, "답");
    expect(answers).toEqual(["손에 없는 카드예요."]);

    await play(() => log().length > before);
    expect(log()[before]).toMatchObject({ seat: guest.seat });
    expect(incidents).toEqual([]);
  },
);
