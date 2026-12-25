// @vitest-environment node
/** 멘탈 포커 방장은 차례가 아닌 사람이 카드를 내면 바로 거절한다 */

import { slotOfToken } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { setup as setupHearts } from "@/hearts/fair-room-fixture";
import {
  type AnyGuest,
  type AnyHost,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { SHORT_RULES, shortKit } from "@/onecard/short-game-fixture";

import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";

interface Room {
  host: AnyHost;
  guests: AnyGuest[];
  incidents: unknown[];
}

/** `seed`: 방장이 먼저 두는 판 */
const cardTable =
  (kit: unknown, rules: unknown, bot: unknown, seed: string) =>
  async (): Promise<Room> =>
    setupHwatu({
      kit: kit as never,
      rules,
      guests: 1,
      bot: bot as never,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      seed,
    });

const nyrongppong = cardTable(
  nyrongppongRoomKit,
  NYRONGPPONG_RULES,
  nyrongppongBeginnerBot,
  "q",
);

/** 이름, 방, 행동, 엔진의 거절 글 */
const GAMES: [string, () => Promise<Room>, object, string][] = [
  [
    "민화투",
    cardTable(minhwatuRoomKit, MINHWATU_RULES, minhwatuBeginnerBot, "c"),
    { type: "play", card: "01a" },
    "내 차례가 아니에요.",
  ],
  [
    "고스톱",
    cardTable(gostopRoomKit, GOSTOP3_RULES, gostopBeginnerBot, "b"),
    { type: "play", card: "01a" },
    "내 차례가 아니에요.",
  ],
  [
    "나이롱뽕",
    nyrongppong,
    { type: "discard", card: "01a" },
    "차례가 아니에요.",
  ],
  [
    "나이롱뽕의 응답 창 밖 「뽕」",
    nyrongppong,
    { type: "call" },
    "뽕을 부를 때가 아니에요.",
  ],
  [
    "원카드",
    cardTable(shortKit, SHORT_RULES, toKitBot(onecardBotFor(1)), "hwatu"),
    { type: "play", card: "H3" },
    "차례가 아니에요.",
  ],
  [
    "하트(카드를 넘기는 중)",
    async () => (await setupHearts(1)) as unknown as Room,
    { type: "play", card: "H3" },
    "카드를 낼 차례가 아니에요.",
  ],
];

it.each(GAMES)(
  "%s: 차례가 아니면 바로 거절한다",
  async (_name, open, action, error) => {
    const { host, guests, incidents } = await open();
    const guest = guests[0] as AnyGuest;
    await host.start();
    await until(() => guest.match != null, "첫 화면");
    const state = host.match?.rawState() as {
      hands?: string[][];
      round?: { hands: string[][] };
    };
    // 하트는 카드를 넘기는 중이고, 나머지는 방장 차례다
    expect(state).toMatchObject(
      state.round ? { round: { phase: "passing" } } : { turn: 0 },
    );
    const hands = state.hands ?? state.round?.hands ?? [];
    // 참가자가 든 진짜 자리를 싣는다. 자리가 틀리면 카드를 기다리지 않고도 거절된다
    const slot = slotOfToken(hands[guest.seat as number]?.[0] ?? "");
    expect(slot).not.toBeNull();
    const answers: string[] = [];
    guest.on("rejected", (e) => answers.push(String(e)));
    guest.transport.send(
      {
        t: "action",
        action: { ...action, fairSlots: [slot], deckSlot: slot },
      } as never,
      host.transport.selfId,
    );
    // 시험 시계를 옮기지 않으니, 기다렸다가 하는 거절은 오지 않는다.
    await until(() => answers.length > 0, "거절");
    expect(answers).toEqual([error]);
    expect(incidents).toEqual([]);
  },
);
