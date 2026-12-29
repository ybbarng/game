// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 참가자는 판이 끝나기 전에 방장이 끝났다고 말해도 열쇠를 모두 내지 않는다. 화면까지 거짓으로
 * 보내 받아 냈으면 진짜 진행으로 돌아가는 순간 짚는다(새로고침한 뒤에도)
 */
import { EVENTS_AHEAD, HOST_CHANGED_STEPS } from "@game/fair-play";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import * as hearts from "@/hearts/fair-room-fixture";

import { closeWhenDone } from "./close-when-done";
import * as mighty from "./fair-room-fixture";
import { GuestRoom } from "./guest-room";
import type { IncidentNotice } from "./host-room";
import { countsOpenedKeys, forgesOneSnapshot } from "./unopened-round-fixture";

const BACK = "방장이 끝났다고 했던 판을 다시 보냈어요.";

interface Table {
  name: string;
  /** 마지막 턴 번호 */
  last: number;
  /** 둘째 판 화면을 규칙에 맞게 지어낼 때 바꿀 것(하트의 넘기는 방향) */
  second?: object;
  open(): Promise<{
    host: { transport: never; start(): Promise<unknown> };
    guest: { transport: never; match: unknown };
    incidents: IncidentNotice[];
    play(done: () => boolean): Promise<void>;
  }>;
}

const TABLES: Table[] = [
  {
    name: "마이티",
    last: 9,
    async open() {
      const room = await mighty.setup(presetRules("standard5"), 1);
      const { host, guests, incidents } = room;
      return {
        host: host as never,
        guest: guests[0] as never,
        incidents,
        play: (done) =>
          mighty.playUntil(host, guests, () => done() || incidents.length > 0),
      };
    },
  },
  {
    name: "하트",
    last: 12,
    second: { direction: "right" },
    async open() {
      const { host, guests, incidents } = await hearts.setup(1);
      return {
        host: host as never,
        guest: guests[0] as never,
        incidents,
        play: (done) =>
          hearts.playUntil(host as never, guests as never, done, incidents),
      };
    },
  },
];

describe.each(TABLES)("$name 암호화방: 판이 끝나기 전의 열쇠", (table) => {
  it("방장이 사건만 마지막 턴이라고 하면 열쇠를 내지 않고 알린다", async () => {
    const { host, guest, incidents, play } = await table.open();
    const opened = countsOpenedKeys(guest);
    forgesOneSnapshot(host, (view, events) => {
      const won = events.find((e) => e.type === "trickWon");
      return won
        ? { view, events: [{ ...won, trickIndex: table.last - 1 }] }
        : null;
    });
    await host.start();
    await mighty.until(() => guest.match !== null);
    await play(() => false);
    expect(incidents[0]).toMatchObject({ seat: 0, reason: EVENTS_AHEAD });
    expect(opened()).toBe(0);
  });

  it("화면까지 마지막 턴이라고 해도, 앞 턴에 낸 카드가 열쇠로 다 확인되지 않았으면 내지 않는다", async () => {
    const { host, guest, incidents, play } = await table.open();
    const opened = countsOpenedKeys(guest);
    let turns = 0;
    forgesOneSnapshot(host, (view, events) => {
      const won = events.find((e) => e.type === "trickWon");
      return won
        ? {
            view: { ...view, trickIndex: table.last },
            events: [{ ...won, trickIndex: table.last - 1 }],
          }
        : null;
    });
    await host.start();
    await mighty.until(() => guest.match !== null);
    (
      guest.match as { subscribe(l: (s: { events: never[] }) => void): void }
    ).subscribe((s) => {
      if (s.events.some((e: { type: string }) => e.type === "trickWon"))
        turns++;
    });
    // 거짓 화면을 받은 뒤 한 턴을 더 친다(그사이 낸 카드의 열쇠가 온다)
    await play(() => turns >= 2);
    expect(incidents).toEqual([]);
    expect(turns).toBeGreaterThan(0);
    expect(opened()).toBe(0);
  });

  it("같은 카드를 되풀이해 냈다고 하며 마지막 턴이라고 해도 내지 않는다", async () => {
    const { host, guest, incidents, play } = await table.open();
    const opened = countsOpenedKeys(guest);
    forgesOneSnapshot(host, (view, events) => {
      const won = events.find((e) => e.type === "trickWon");
      const played = events.filter((e) => e.type === "played");
      return won
        ? {
            view: { ...view, trickIndex: table.last },
            events: [
              ...Array.from({ length: table.last }, () => played).flat(),
              { ...won, trickIndex: table.last - 1 },
            ],
          }
        : null;
    });
    await host.start();
    await mighty.until(() => guest.match !== null);
    await play(() => incidents.length > 0);
    expect(incidents[0]?.reason).toContain("두 번 나왔어요.");
    expect(opened()).toBe(0);
  });

  it("다음 판 화면을 지어내 열쇠를 받아 내면, 하던 판으로 돌아오는 순간 짚는다", async () => {
    const { host, guest, incidents, play } = await table.open();
    const opened = countsOpenedKeys(guest);
    const forged = forgesOneSnapshot(host, (view, events) =>
      events.some((e) => e.type === "trickWon")
        ? {
            view: { ...view, roundNumber: 2, ...table.second },
            events: [{ type: "roundStarted", roundNumber: 2 }],
          }
        : null,
    );
    await host.start();
    await mighty.until(() => guest.match !== null);
    await play(() => forged.done());
    await mighty.until(() => opened() > 0);
    await play(() => false);
    expect(incidents.map((i) => [i.seat, i.reason])).toContainEqual([0, BACK]);
  });
});

/** 마이티 참가자가 같은 자리로 새로고침한다. 그 뒤의 알림만 `incidents`에 남는다 */
function reloadGuest(room: Awaited<ReturnType<typeof mighty.setup>>) {
  const { net, clock, random, host, guests, incidents } = room;
  const old = guests[0] as GuestRoom;
  net.disconnect("g0");
  old.leave();
  incidents.length = 0;
  const fresh = new GuestRoom({
    kit: mightyRoomKit,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    testRandom: mighty.guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  fresh.on("incident", (n) => incidents.push(n));
  guests[0] = fresh;
  return fresh;
}

it("정직한 방장: 모두 포기해 다시 나누면 앞 판의 열쇠를 내고, 새로고침한 뒤에도 짚지 않는다", async () => {
  const room = await mighty.setup(presetRules("standard2"), 1);
  const { host, guests, incidents } = room;
  const opened = countsOpenedKeys(guests[0] as never);
  await host.start();
  await mighty.until(() => guests[0]?.match != null);
  const round = () => host.match?.current().roundNumber;
  // 첫 판은 방장과 참가자가 모두 포기한다
  await mighty.until(() => {
    for (const room of [host, guests[0]]) {
      const view = room?.match?.current();
      if (!view?.decision || view.roundNumber !== 1) continue;
      room?.match?.submit(
        (view.decision.kind === "election"
          ? { type: "pass" }
          : heuristicBot.decide(view, { seed: 1 })) as never,
      );
    }
    return round() === 2 && opened() > 0;
  });
  const fresh = reloadGuest(room);
  const audits: unknown[] = [];
  fresh.on("audit", (r) => audits.push(r));
  await mighty.until(() => fresh.match !== null);
  await mighty.playUntil(host, guests, () => {
    const view = fresh.match?.current();
    return view?.phase === "play" && view.trickIndex > 0;
  });
  host.abandon();
  await mighty.until(() => audits.length > 0);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it.each([
  ["지난 걸음이 전에 들은 것과 다르면", HOST_CHANGED_STEPS, false],
  ["지난 걸음은 같고 하던 판의 화면이 오면", BACK, true],
])(
  "거짓 화면으로 열쇠를 받아 낸 뒤 참가자가 새로고침해도, %s 짚는다",
  async (_what, reason, sameSteps) => {
    const room = await mighty.setup(presetRules("standard5"), 1);
    const { host, guests, incidents } = room;
    const old = guests[0] as GuestRoom;
    const opened = countsOpenedKeys(old as never);
    const forged = forgesOneSnapshot(host as never, (view, events) => {
      if (!events.some((e) => e.type === "trickWon")) return null;
      const lie = [{ type: "roundStarted", roundNumber: 2 }];
      const { history } = host.fair as unknown as {
        history: { events: object[] }[];
      };
      if (sameSteps) Object.assign(history.at(-1) as object, { events: lie });
      return { view: { ...view, roundNumber: 2 }, events: lie };
    });
    await host.start();
    await mighty.until(() => old.match !== null);
    await mighty.playUntil(host, guests, () => forged.done());
    await mighty.until(() => opened() > 0);
    reloadGuest(room);
    await mighty.until(() => incidents.length > 0);
    expect(incidents[0]).toMatchObject({ seat: 0, reason });
  },
);
