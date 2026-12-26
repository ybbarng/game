// @vitest-environment node
/** 처음 펼친 카드가 특수 카드라 다시 펴는 원카드 온라인 방 */
import type { Card } from "@game/mighty-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  guestRandom,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { resultOf } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, turnShown } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";

const DECK = ["H", "D", "S"].flatMap((suit) =>
  ["A", "2", "4", "5", "6", "7", "9", "J", "Q"].map((r) => `${suit}${r}`),
) as Card[];

/** `guest`가 카드를 여는 값을 `to`에게만 늦게 보낸다. 부르면 밀린 것을 보낸다 */
function delaysKeysTo(guest: AnyGuest, to: string): () => void {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  const held: unknown[] = [];
  let late = true;
  transport.send = (message, peer) => {
    const { k } = message as { k?: string };
    if (!late || k !== "keys" || (peer && peer !== to))
      return send(message, peer);
    held.push(message);
    if (!peer) send(message, "host");
  };
  return () => {
    late = false;
    for (const message of held.splice(0)) send(message, to);
  };
}

/**
 * 셋이 시작해 처음 펼친 카드를 방장이 다시 펴는데, 그 카드를 여는 `g1`의 값이 `g0`에게만 아직 닿지 않았다.
 * `deliver`를 부르면 닿는다
 */
async function flipping() {
  const kit = {
    ...onecardKit,
    fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
  };
  const room = await setupHwatu({
    kit: kit as never,
    rules: { ...STANDARD_ONECARD_RULES, players: 3, handSize: 5 },
    guests: 2,
    bot: toKitBot(onecardBotFor(1)) as never,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    // 처음 펼친 카드가 특수 카드인 씨앗
    seed: "c",
  });
  const [g0, g1] = room.guests as [AnyGuest, AnyGuest];
  const deliver = delaysKeysTo(g1, "g0");
  let flips = 0;
  g0.transport.onMessage((message) => {
    const { k, to } = message as { k?: string; to?: number };
    if (k === "deck" && to === -1) flips++;
  });
  // 다시 편 카드가 열려야 시작이 끝난다
  void resultOf(room.host.start());
  await until(() => flips > 0, "다시 펴기");
  const { device } = (g0 as unknown as { fair: Fair }).fair;
  await until(() => !device.busy(), "받은 것 처리");
  return {
    ...room,
    kit,
    deliver,
    shown: () =>
      until(
        () =>
          room.guests.every((g) => g.match != null) ||
          room.incidents.length > 0,
        "첫 화면",
      ),
  };
}

it("처음 펼친 카드가 다른 참가자에게서 늦게 열려도, 다시 펴는 방장을 의심하지 않는다", async () => {
  const { deliver, shown, incidents } = await flipping();
  deliver();
  await shown();
  expect(incidents).toEqual([]);
});

it("카드를 다시 편 게임에서 끊겼다 이어진 참가자는 그 뒤에 먹는 카드도 이어서 받는다", async () => {
  const { deliver, shown, net, host, guests, incidents } = await flipping();
  deliver();
  await shown();
  /** 이 차례의 사람이 한 장 먹고, 모두 그다음 차례를 본다 */
  const draw = async () => {
    await turnShown(host, guests);
    const { turn, version } = stateOf(host);
    const mover = [host, ...guests][turn];
    expect(mover?.match?.submit({ type: "draw" })).toEqual({ ok: true });
    await until(() => stateOf(host).version !== version, "먹은 뒤");
  };
  await draw();
  await turnShown(host, guests);

  const [g0] = guests as [AnyGuest];
  let welcomed = false;
  g0.transport.onMessage((message) => {
    if ((message as { t?: string }).t === "welcome") welcomed = true;
  });
  net.disconnect("g0");
  net.reconnect("g0");
  await until(() => welcomed, "다시 이어짐");

  for (let turn = 0; turn < 3; turn++) await draw();
  await turnShown(host, guests);
  expect(incidents).toEqual([]);
});

it("새로고침한 참가자에게 카드를 여는 값이 오기 전에 방장이 그만둬도, 게임 끝 결과를 알리고 짚지 않는다", async () => {
  const { kit, deliver, shown, net, clock, random, host, guests, incidents } =
    await flipping();
  deliver();
  await shown();
  const [old] = guests as [AnyGuest];
  net.disconnect("g0");
  old.leave();
  const transport = net.join("g0-again");
  let flipHeard = false;
  const listen = transport.onMessage.bind(transport);
  transport.onMessage = (handler) =>
    listen((message, from) => {
      const { k, t, items } = message as Resent;
      if (k === "keys") return;
      if (t !== "fpRelay" || !items) return handler(message, from);
      flipHeard ||= items.some((item) => item.message.k === "deck");
      const rest = items.filter((item) => item.message.k !== "keys");
      handler({ ...(message as Resent), items: rest }, from);
    });
  const again: AnyGuest = new GuestRoom({
    kit: kit as never,
    transport,
    name: "손님0",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("again"), 0),
  });
  closeWhenDone(host, [again]);
  again.on("incident", (n) => incidents.push(n));
  const audits: unknown[] = [];
  again.on("audit", (result) => audits.push(result));
  await until(() => flipHeard, "다시 편 카드를 들음");

  expect(host.match?.submit({ type: "retire" })).toEqual({ ok: true });
  await until(() => {
    clock.advance(1000);
    return audits.length > 0;
  }, "게임 끝 결과");
  expect(audits).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});

interface Resent {
  k?: string;
  t?: string;
  items?: { message: { k?: string } }[];
}
interface Fair {
  device: { busy(): boolean };
}
