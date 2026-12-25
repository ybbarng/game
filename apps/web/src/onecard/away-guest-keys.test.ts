// @vitest-environment node
/** 방장이 새로고침한 뒤, 아직 다시 들어오지 않은 참가자가 보낸 카드 여는 값도 다른 참가자가 받아들인다 */
import type { Card } from "@game/mighty-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";

/** 특수 카드 없는 21장: 손패 5·5·5, 펼칠 카드 1, 더미 5 */
const DECK = ["H", "D", "S"].flatMap((suit) =>
  ["3", "4", "5", "6", "8", "9", "10"].map((rank) => `${suit}${rank}` as Card),
);

const OPTIONS = {
  kit: {
    ...onecardKit,
    fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
  } as never,
  rules: {
    ...STANDARD_ONECARD_RULES,
    players: 3 as const,
    handSize: 5 as const,
  },
  // 누구나 자기 차례에 더미를 먹는다
  bot: { ...toKitBot(onecardBotFor(1)), decide: () => ({ type: "draw" }) },
  botLevel: 1,
};

interface Message {
  t: string;
  k?: string;
  to?: number;
}

it("방장이 새로고침하고 다른 참가자가 아직 돌아오지 않아도, 먹은 카드가 열려 다음 차례에 이어 둔다", async () => {
  const room = await setupHwatu({
    ...OPTIONS,
    guests: 2,
    hostStore: true,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: "away-keys",
  });
  const { net, clock, host, guests, incidents, random, store, tab } = room;
  const [drawer, other] = guests as [AnyGuest, AnyGuest];
  if (!store || !tab) throw new Error("저장소가 없다");
  await host.start();
  await until(() => guests.every((g) => g.match != null), "첫 화면");

  // 방장이 첫 참가자에게 줄 더미를 열라고 하면, 둘째 참가자의 여는 값을 잠시 붙잡는다
  let asked = false;
  const send = host.transport.send.bind(host.transport);
  host.transport.send = (message, to) => {
    const { k, to: seat } = message as Message;
    if (k === "deck" && seat === drawer.seat) asked = true;
    send(message, to);
  };
  const waiting: (() => void)[] = [];
  let away = true;
  let heldKeys = false;
  const sendOther = other.transport.send.bind(other.transport);
  other.transport.send = (message, to) => {
    if (asked && away) {
      if ((message as Message).k === "keys") heldKeys = true;
      waiting.push(() => sendOther(message, to));
    } else sendOther(message, to);
  };
  await playHwatu({ ...room, ...OPTIONS, done: () => heldKeys });

  net.disconnect("host");
  tab.reload(host);
  const again: AnyHost = new HostRoom({
    transport: net.join("host-again"),
    ...hwatuHostOptions({
      ...OPTIONS,
      clock,
      store: reloadTab(store).store,
      random: random.child("again"),
    }),
    restore: store.load(),
  } as never);
  again.onIncident((n) => incidents.push(n));
  closeWhenDone(again);
  // 첫 참가자는 돌아온 방장에게 둘째 참가자가 아직 없다고 듣는다
  await until(
    () =>
      drawer.lobby?.seats.some((s) => s.seat === other.seat && !s.connected) ===
      true,
    "둘째 참가자가 없는 대기실",
  );
  away = false;
  for (const resume of waiting) resume();

  // 먹은 카드를 연 참가자는 다음 자기 차례에 또 둘 수 있다
  const turns = () =>
    (again.match?.actionLog() ?? []).filter((e) => e.seat === drawer.seat)
      .length;
  await playHwatu({
    ...room,
    ...OPTIONS,
    host: again,
    done: () => turns() === 2,
  });
  expect(incidents).toEqual([]);
});
