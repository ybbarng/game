// @vitest-environment node
/** 원카드 암호화방: 방장은 더미를 열며 어떤 걸음에 쓰는지 알리고, 참가자는 그때 보던 화면을 적어 게임 끝에 견준다 */
import { DECK_STEP_UNKNOWN } from "@game/fair-play";
import { expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { slowWelcome } from "@/net/slow-welcome-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, turnShown, viewOf } from "./brink-fixture";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

interface Wire {
  k?: string;
  t?: string;
  by?: { at: number };
}

/** 참가자가 때를 적은 요청의 기록 자리 */
const notedBy = (guest: AnyGuest) =>
  (
    guest.fair as unknown as {
      releases: { deckOpenings: { at: number }[] };
    }
  ).releases.deckOpenings.map(({ at }) => at);

/** 게임을 끝까지 둔다. `old`면 더미를 어떤 걸음에 쓰는지 알리지 않던 예전 화면의 방장이다 */
async function played({ old = false } = {}) {
  const room = await setupHwatu({
    kit: shortKit as never,
    rules: SHORT_RULES,
    guests: 1,
    bot: toKitBot(onecardBotFor(1)) as never,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, incidents, audits } = room;
  const guest = room.guests[0] as AnyGuest;
  const { transport } = host as unknown as {
    transport: { send(message: Wire, to?: string): void };
  };
  /** 방장이 말한, 연 카드를 쓰는 기록의 자리 */
  const said: (number | undefined)[] = [];
  const send = transport.send.bind(transport);
  transport.send = ({ by, ...message }, to) => {
    if (message.k === "deck") said.push(by?.at);
    send(by && !old ? { ...message, by } : message, to);
  };
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  let noted: number[] = [];
  await playToEnd(host, guest, incidents, async () => {
    noted = notedBy(guest);
  });
  await until(() => audits.length > 0, "게임 끝 검증");
  return { host, incidents, audits, said, noted };
}

it("방장이 말한 걸음마다 때를 적고, 그대로 둔 게임은 문제없다", async () => {
  const { host, incidents, audits, said, noted } = await played();
  // 더미가 비어 다시 섞었으면 먹을 카드는 섞은 걸음에서 나온다
  expect(
    said.map((at) => host.match?.actionLog()[at ?? -1]?.action.type),
  ).toEqual(["draw", "draw", "draw", "reshuffle", "draw"]);
  expect(noted).toEqual(said);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("화면을 놓치고 돌아온 참가자는 그 화면보다 먼저 들은 요청의 때를 적지 않고, 방장을 짚지 않는다", async () => {
  const room = await setupHwatu({
    kit: shortKit as never,
    rules: SHORT_RULES,
    guests: 1,
    bot: toKitBot(onecardBotFor(1)) as never,
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { net, host, incidents, audits } = room;
  const guest = room.guests[0] as AnyGuest;
  const { transport } = host as unknown as {
    transport: { send(message: Wire, to?: string): void };
  };
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  await turnShown(host, [guest]);
  if (stateOf(host).turn === 0) {
    host.match?.submit({ type: "draw" });
    await until(() => stateOf(host).turn === 1, "참가자 차례");
    await turnShown(host, [guest]);
  }

  // 참가자가 낸 카드의 결과 화면이 나가는 순간 끊긴다. 방장은 끊긴 줄 모른다
  const send = transport.send.bind(transport);
  let cut = false;
  let asked: number | undefined;
  transport.send = (message, to) => {
    if (!cut && message.t === "snapshot") {
      cut = true;
      net.disconnect("g0", "none");
    }
    if (message.k === "deck") asked = message.by?.at;
    send(message, to);
  };
  const play = viewOf(guest).moves.find((move) => move.type === "play");
  expect(guest.match?.submit(play)).toEqual({ ok: true });
  await until(
    () => cut && viewOf(host).decision === "turn" && stateOf(host).turn === 0,
    "방장 차례",
  );

  const welcome = slowWelcome(host);
  net.reconnect("g0");
  await until(welcome.asked, "참가자가 돌아옴");
  expect(host.match?.submit({ type: "draw" })).toEqual({ ok: true });
  await until(() => asked !== undefined, "더미를 엶");
  const heardEarly = asked;
  welcome.sign();
  let noted: number[] = [];
  await playToEnd(host, guest, incidents, async () => {
    noted = notedBy(guest);
  });
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(noted).not.toContain(heardEarly);
  // 다음 화면을 본 뒤로는 다시 적는다
  expect(noted).toContain(asked);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("예전 화면의 방장은 짚지 않고, 확인하지 못했다고 알린다", async () => {
  const { incidents, audits, noted } = await played({ old: true });
  expect(noted).toEqual([]);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true, unchecked: DECK_STEP_UNKNOWN }]);
});
