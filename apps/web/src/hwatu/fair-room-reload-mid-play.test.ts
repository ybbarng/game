// @vitest-environment node
// 자기 차례에 새로고침한 참가자가 손패를 다시 여는 동안, 방장이 더미를 열라고 하는 것을 어떻게 보나
import { type FairDevice, HwatuGuestSeat } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { afterEach, expect, it, vi } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { hostRejects } from "@/net/unopened-round-fixture";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

// biome-ignore lint/suspicious/noExplicitAny: 시험에서 진행 속을 들여다본다
type Seat = HwatuGuestSeat<any, any, any, any, any>;

const MINHWATU = {
  game: "민화투",
  kit: minhwatuRoomKit,
  rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
  bot: minhwatuBeginnerBot,
};
const GOSTOP = {
  game: "고스톱",
  kit: gostopRoomKit,
  rules: GOSTOP3_RULES,
  bot: gostopBeginnerBot,
};
/** 민화투 첫 판 바닥에 같은 달 넉 장이 깔려 다시 섞는 씨앗 */
const REDEAL_SEED = "redeal-624";

type Table = Awaited<ReturnType<typeof start>>;

/** 참가자 하나와 시작해 그 참가자가 카드를 낼 차례까지 둔다 */
async function start(
  { kit, rules, bot }: typeof MINHWATU | typeof GOSTOP,
  seed?: string,
) {
  const table = await setupHwatu({
    kit,
    rules,
    guests: 1,
    bot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    ...(seed ? { seed } : {}),
  });
  const guest = table.guests[0] as AnyGuest;
  await table.host.start();
  const play = (done: () => boolean) => playHwatu({ ...table, bot, done });
  await play(() => decision(guest) === "play");
  return { ...table, kit, bot, guest, play };
}

function view(guest: AnyGuest) {
  return guest.match?.current() as
    | { hand: string[]; decision: { kind?: string } | null }
    | undefined;
}
const decision = (guest: AnyGuest) => view(guest)?.decision?.kind;
const hand = (guest: AnyGuest) => view(guest)?.hand;

/** 참가자가 새로고침한다: 남긴 진행으로 새 기기가 같은 자리에 돌아온다 */
function reload({ kit, net, clock, random, host, guest, incidents }: Table) {
  net.disconnect("g0");
  guest.leave();
  const fresh: AnyGuest = new GuestRoom({
    kit: kit as never,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: guest.token,
    secret: guest.secret,
    startFacts: guest.startFacts,
    fairStore: (guest as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  fresh.on("incident", (n) => incidents.push(n as never));
  return fresh;
}

afterEach(() => vi.restoreAllMocks());

it.each([MINHWATU, GOSTOP])(
  "$game: 카드를 내자마자 새로고침했을 때, 손패를 다시 열기 전에 그 카드로 뒤집을 카드를 여는 방장을 짚지 않는다",
  async (game) => {
    const table = await start(game);
    const { host, guest, bot, incidents } = table;
    // 방장이 앞일을 하느라 참가자가 낸 카드를 아직 준비하지 못했다
    let prepare = () => {};
    const match = host.match as unknown as {
      work: Promise<void>;
      preparing: Map<number, string>;
    };
    match.work = match.work.then(
      () =>
        new Promise((resolve) => {
          prepare = resolve;
        }),
    );
    const { card } = bot.decide(view(guest) as never, { seed: 1 } as never) as {
      card: string;
    };
    const steps = host.match?.actionLog().length ?? 0;
    const before = hand(guest);
    guest.match?.submit({ type: "play", card });
    const { coordinator, device } = host.fair as unknown as {
      coordinator: { dealOf(round: number): number };
      device: FairDevice;
    };
    await until(() => {
      const sent = match.preparing.get(guest.seat as number);
      if (!sent) return false;
      const [slot] = JSON.parse(sent).fairSlots;
      return device.open(coordinator.dealOf(1), slot) !== null;
    }, "방장이 카드와 열쇠를 받음");

    // 돌아온 기기가 지금 화면을 받자마자 방장이 그 카드를 준비한다. 돌아온 기기는 느려서, 더미를 열라는 요청이 닿은
    // 뒤에야 밀린 열쇠를 계산한다
    let compute = () => {};
    const slow = new Promise<void>((resolve) => {
      compute = resolve;
    });
    const { receive, snapshot, start: begin } = HwatuGuestSeat.prototype;
    vi.spyOn(HwatuGuestSeat.prototype, "start").mockImplementation(function (
      this: Seat,
    ) {
      const device = this.device as unknown as { work: Promise<void> };
      device.work = device.work.then(() => slow);
      begin.call(this);
    });
    vi.spyOn(HwatuGuestSeat.prototype, "snapshot").mockImplementation(function (
      this: Seat,
      ...args
    ) {
      snapshot.apply(this, args as never);
      prepare();
    });
    let shown: boolean | null = null;
    vi.spyOn(HwatuGuestSeat.prototype, "receive").mockImplementation(function (
      this: Seat,
      message,
      from,
    ) {
      receive.call(this as never, message, from);
      if (message.k !== "deck") return;
      // 뒤이은 컴퓨터 차례에도 온다. 낸 카드로 여는 첫 요청만 본다
      shown ??= fresh.match !== null;
      compute();
    });
    const fresh = reload(table);
    await until(
      () =>
        incidents.length > 0 ||
        (fresh.match?.awaiting() === false &&
          (host.match?.actionLog().length ?? 0) > steps),
      "낸 카드의 결과",
    );
    expect(shown).toBe(false);
    expect(incidents).toEqual([]);
    expect(host.match?.actionLog()[steps]).toMatchObject({
      seat: guest.seat,
      action: { type: "play", card },
    });
    expect(hand(fresh)).toEqual(before?.filter((c) => c !== card));
  },
);

it("다시 섞은 판에서 새로고침해도 처음 섞은 판의 손패가 아니라 지금 손패가 보인다", async () => {
  const table = await start(MINHWATU, REDEAL_SEED);
  const fresh = reload(table);
  let first: string[] | undefined;
  fresh.on("match", () => {
    first ??= hand(fresh);
  });
  await until(() => first !== undefined, "새로고침한 화면");
  expect(first).toEqual(hand(table.guest));
});

it.each([MINHWATU, GOSTOP])(
  "$game: 새로고침한 참가자가 이번 차례에 카드를 내지 않았는데 뒤집을 카드를 열라는 방장은 짚는다",
  async (game) => {
    // 앞 차례에 낸 카드가 보낸 목록 끝에 남아 있고, 이번 차례에 낸 카드는 고친 방장이 거절해 손에 열린 채 남았다
    const table = await start(game);
    const { host, guest, incidents, play } = table;
    const mine = () =>
      host.match
        ?.actionLog()
        .filter((e) => (e as { seat: number }).seat === guest.seat).length ?? 0;
    await play(() => mine() > 0 && decision(guest) === "play");
    const lies = hostRejects(host, guest as never, "play");
    await play(() => lies.count() === 1);
    await until(() => guest.match?.awaiting() === false, "거절");
    const fresh = reload(table);
    await until(() => fresh.match !== null, "새로고침한 화면");
    const seat = fresh.fair as Seat;
    // 새로고침 전에 연 더미의 요청도 다시 온다. 그것까지 받은 뒤에 센다
    await seat.settled();
    const ctx = seat.coordinator.ctxOf(1);
    if (!ctx) throw new Error("판이 없다");
    const before = ctx.requests.length;
    (host as unknown as { send(m: unknown): void }).send({
      t: "fp",
      k: "deck",
      deal: ctx.dealId,
      slot: ctx.layout.deck[ctx.deckNext],
      to: -1,
    });
    await until(
      () => ctx.requests.length > before || incidents.length > 0,
      "참가자의 답",
    );
    expect(incidents.find((i) => i.own)?.reason).toMatch(/미리 보기/);
  },
);
