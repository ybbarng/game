/** 시험 도우미: 원카드 암호화방에서 한 사람이 한 번만 더 먹으면 파산해 게임이 끝나는 차례까지 간다 */
import type { Action, OnecardState, OnecardView } from "@game/onecard-engine";

import {
  type AnyGuest,
  type AnyHost,
  guestRandom,
  hwatuHostOptions,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { closeWhenDone } from "@/net/close-when-done";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardRoomKit } from "./fair-table";
import { SHORT_RULES, shortKit } from "./short-game-fixture";

/** 열다섯 장이면 파산하는 판 */
const BANKRUPT = { ...SHORT_RULES, bankruptAt: 15 };

/**
 * 암호화방(`plain`이면 일반방)을 열고 시작한다. `bankrupt`면 열다섯 장에 파산하는 판, 아니면 금방 끝나는 짧은 덱.
 * `bots`는 자리(`players`) 가운데 컴퓨터가 앉을 수
 */
export async function startOnecard(
  options: {
    players?: number;
    bots?: number;
    bankrupt?: boolean;
    plain?: boolean;
    seed?: string;
  } = {},
) {
  const players = options.players ?? 2;
  const table = {
    ...(options.plain ? { plain: true } : {}),
    kit: options.bankrupt ? onecardRoomKit : shortKit,
    rules: { ...(options.bankrupt ? BANKRUPT : SHORT_RULES), players },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
  };
  const room = await setupHwatu({
    ...table,
    ...(options.seed ? { seed: options.seed } : {}),
    guests: players - 1 - (options.bots ?? 0),
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    hostStore: true,
  });
  const { host, guests } = room;
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  return { ...room, table, guest: guests[0] as AnyGuest };
}
export type OnecardRoom = Awaited<ReturnType<typeof startOnecard>>;

export const stateOf = (host: AnyHost) =>
  host.match?.rawState() as OnecardState;
export const viewOf = (room: AnyHost | AnyGuest) =>
  room.match?.current() as OnecardView;

/**
 * 모두 같은 화면을 보고, 둘 사람의 화면에 제 차례가 나올 때까지. 방장도 제가 먹은 카드를 열기 전에는 차례가 보이지 않고
 * 수를 받지 않으므로, 방장 엔진이나 참가자 화면만 보고 방장 자리로 두면 안 된다
 */
export async function turnShown(host: AnyHost, guests: AnyGuest[]) {
  const players = [host, ...guests];
  await until(() => {
    const { turn, version } = stateOf(host);
    return (
      // 새로고침한 참가자는 첫 화면을 받기 전에 대국이 없다
      players.every((p) => p.match && viewOf(p).version === version) &&
      viewOf(players[turn] as AnyHost | AnyGuest).decision === "turn"
    );
  }, "둘 사람의 차례 화면");
}

/** 둘 사람이 카드를 먹어(`plays`면 낼 카드가 있으면 내) 다음 판이 모두의 화면에 나올 때까지 */
export async function toNextBoard(room: OnecardRoom, plays = false) {
  const before = stateOf(room.host).turnNo;
  const players = [room.host, ...room.guests];
  let acted = -1;
  await until(() => {
    const { turnNo, version, phase } = stateOf(room.host);
    if (turnNo > before || phase === "over")
      return players.every((p) => p.match && viewOf(p).version === version);
    const mover = players.find((p) => viewOf(p).decision === "turn");
    // 컴퓨터는 시계가 가야 둔다
    if (!mover) room.clock.advance(100);
    else if (viewOf(mover).version !== acted) {
      const { version: now, moves } = viewOf(mover);
      acted = now;
      const card = plays && moves.find((m) => m.type === "play");
      mover.match?.submit(card || { type: "draw" });
    }
    return false;
  }, "다음 판");
}

/** 모인 외침을 방장이 발표할 때까지 시계를 감는다 */
export async function gathered(room: OnecardRoom) {
  for (let i = 0; i < 10; i++) {
    room.clock.advance(200);
    await cryptoIdle();
  }
}

/** `seat`의 파산하는 걸음 */
export const drawsLast = (seat: number) => ({
  seat,
  action: { type: "draw" } as Action,
});

/**
 * `last` 자리가 먹기만 해 한 번만 더 먹으면 파산하는 그 사람 차례까지. 다른 사람은 여덟 장이 넘으면 낼 수 있는 카드를 낸다.
 * `drawers`는 똑같이 먹기만 하는 참가자(먼저 파산해 빠진다). `canPlay`면 그 차례에 낼 수 있는 카드도 있어야 한다
 */
export async function toBrink(
  room: OnecardRoom,
  {
    drawers = [],
    last = 0,
    canPlay = false,
  }: { drawers?: readonly number[]; last?: number; canPlay?: boolean } = {},
) {
  const { host, guests, incidents } = room;
  const players = [host, ...guests];
  const mover = players[last] as AnyHost | AnyGuest;
  /** `last` 자리가 지금 먹으면 파산하나(공격을 받았으면 그만큼 먹는다) */
  const busts = () => {
    const { hands, attack } = stateOf(host);
    const after = (hands[last]?.length ?? 0) + Math.max(1, attack);
    return after >= BANKRUPT.bankruptAt;
  };
  const ready = () => {
    const { turn, phase, bankrupt, version } = stateOf(host);
    return (
      phase === "play" &&
      viewOf(mover).version === version &&
      turn === last &&
      busts() &&
      bankrupt.length === drawers.length &&
      (!canPlay || viewOf(mover).moves.some((m) => m.type === "play"))
    );
  };
  while (!ready()) {
    const { version } = stateOf(host);
    await until(() => {
      if (incidents.length > 0) throw new Error(JSON.stringify(incidents));
      if (stateOf(host).phase === "over") throw new Error("먼저 끝났다");
      // 화면은 카드가 열린 뒤에 바뀐다. 두기 바로 전에 다시 보지 않으면 파산하는 차례를 지나친다
      if (stateOf(host).version !== version || ready()) return true;
      for (const [seat, player] of players.entries()) {
        const view = viewOf(player);
        if (view.decision !== "turn") continue;
        const keeps =
          seat === last
            ? busts() // 먼저 파산할 사람이 아직 남았다
            : !drawers.includes(seat) && view.hand.length > 8;
        const play = view.moves.find((m) => m.type === "play");
        player.match?.submit((keeps && play) || { type: "draw" });
      }
      return false;
    }, "다음 걸음");
  }
  await until(
    () =>
      guests.every((g) => viewOf(g).version === stateOf(host).version) &&
      viewOf(mover).decision === "turn",
    "모두 같은 화면",
  );
}

/** 방장이 새로고침한다(`room.host`를 바꾼다). 참가자가 다시 이어질 때까지 기다린다 */
export async function reloadHost(room: OnecardRoom): Promise<AnyHost> {
  const { net, clock, random, store, incidents } = room;
  if (!store || !room.tab) throw new Error("방장 저장소가 없다");
  // 여러 번 새로고침할 수 있게 연결 아이디와 난수가 부를 때마다 다르다
  const { selfId } = room.host.transport;
  const id = `${selfId}-reloaded`;
  net.disconnect(selfId);
  room.tab.reload(room.host);
  room.tab = reloadTab(store);
  const fresh = new HostRoom({
    transport: net.join(id),
    ...hwatuHostOptions({
      ...room.table,
      clock,
      store: room.tab.store,
      random: random.child(id),
    }),
    restore: store.load(),
  } as never) as AnyHost;
  room.host = fresh;
  closeWhenDone(fresh);
  fresh.onIncident((n) => incidents.push(n));
  await until(
    () => fresh.lobby().seats.every((s) => s.connected),
    "참가자 다시 연결",
  );
  return fresh;
}

/** 첫 참가자가 같은 자리로 새로고침한다. 첫 화면은 기다리지 않는다 */
export function reloadGuest(room: OnecardRoom): AnyGuest {
  const { net, clock, random, host, guest, incidents, audits } = room;
  net.disconnect("g0");
  guest.leave();
  const fresh = new GuestRoom({
    kit: room.table.kit as never,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: guest.token,
    secret: guest.secret,
    startFacts: guest.startFacts,
    fairStore: (guest as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("reloaded"), 0),
  }) as AnyGuest;
  closeWhenDone(host, [fresh]);
  fresh.on("incident", (n) => incidents.push(n as never));
  fresh.on("audit", (r) => audits.push(r));
  return fresh;
}
