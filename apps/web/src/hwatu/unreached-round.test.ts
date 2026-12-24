// @vitest-environment node
/**
 * 화투 암호화방(고스톱·나이롱뽕): 참가자가 열쇠를 모두 낸 판에 다시 계산이 닿지 못했으면, 뒤 판이 문제없어도 통과가 아니다.
 * 정직한 방장이면 새로고침이 겹쳐도 통과한다
 */
import { hwatuDealId } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  type NyrongppongState,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  countsOpenedKeys,
  hidesHostKeys,
  losesToOne,
  slipsInSnapshot,
} from "@/net/unopened-round-fixture";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  guestRandom,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

const TABLES = [
  {
    name: "고스톱",
    kit: gostopRoomKit,
    rules: { ...GOSTOP3_RULES, rounds: 2 },
    bot: gostopBeginnerBot,
  },
  {
    name: "나이롱뽕",
    kit: nyrongppongRoomKit,
    rules: onlineRules({ ...STANDARD_RULES, players: 2, rounds: 2 }),
    bot: nyrongppongBeginnerBot,
  },
];

interface Shown {
  roundNumber: number;
  phase: string;
  decision: unknown;
}

async function openTable(table: (typeof TABLES)[number], people = 1) {
  const room = await setupHwatu({
    ...table,
    guests: people,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { net, clock, random, host, guests, incidents } = room;
  const guest = () => guests[0] as AnyGuest;
  const viewOf = (r: { match: unknown }) =>
    (r.match as { current(): Shown } | null)?.current();
  const tick = () => {
    // 참가자 열쇠를 이미 다 받은 방장은 올 열쇠가 없어도 더미를 열어 본다(고친 방장이 그렇게 한다)
    const table = host.fair as unknown as { coordinator: { notify(): void } };
    table.coordinator.notify();
    // 나이롱뽕: 뽕을 부를 사람이 없는 창이면 시계를 끝까지 보낸다
    const state = host.match?.rawState() as NyrongppongState | undefined;
    if (state?.phase !== "call") return;
    const busy = [host, guest()].some(
      (r) => r.fair?.device.busy() || viewOf(r)?.decision,
    );
    if (!busy) clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
  };
  const play = (done: () => boolean) =>
    playHwatu({ host, guests, bot: table.bot, incidents, done, tick });
  /** 참가자가 새로고침한다. 첫 화면까지 기다린다 */
  const reload = async () => {
    const old = guest();
    net.disconnect(old === first ? "g0" : `g0-${reloads}`);
    reloads++;
    old.leave();
    const fresh = new GuestRoom({
      kit: table.kit as never,
      transport: net.join(`g0-${reloads}`),
      name: "손님0",
      token: old.token,
      secret: old.secret,
      fairStore: (old as unknown as { fairStore: never }).fairStore,
      clock,
      testRandom: guestRandom(random.child(`reloaded${reloads}`), 0),
    }) as AnyGuest;
    closeWhenDone(host, [fresh]);
    fresh.on("incident", (n) => incidents.push(n as never));
    guests[0] = fresh;
    await until(() => fresh.match !== null, "새로고침한 참가자 화면");
    return fresh;
  };
  let reloads = 0;
  const first = guest();
  await host.start();
  await until(() => guest().match !== null, "첫 화면");
  /** 게임을 끝까지 두고 참가자의 게임 끝 검증 결과를 받는다 */
  const verdict = async () => {
    const audits: AuditResult[] = [];
    guest().on("audit", (r) => audits.push(r));
    await play(() => viewOf(host)?.phase === "gameOver");
    expect(incidents).toEqual([]);
    host.finish();
    await until(() => {
      if (audits.length > 0) return true;
      clock.advance(1_000);
      return false;
    }, "게임 끝 검증");
    return audits;
  };
  return { ...room, guest, viewOf, play, reload, verdict };
}

type Table = Awaited<ReturnType<typeof openTable>>;

/** 방장 프로그램이 새로고침한 참가자에게 하던 판이 끝났다고 말해 열쇠를 모두 받고, 하던 판을 이어 간다 */
async function takesKeysEarly({ host, guest, play, viewOf }: Table) {
  const { roundNumber } = viewOf(host) as { roundNumber: number };
  const opened = countsOpenedKeys(guest() as never);
  const forged = slipsInSnapshot(host as never, (view) =>
    view.roundNumber === roundNumber && !view.decision
      ? { ...view, phase: "roundEnd" }
      : null,
  );
  await play(() => forged.done());
  await until(() => opened() > 0, "참가자 열쇠");
}

const ofFirstRound = (deal: number) => deal < hwatuDealId(2, 0);

const WITHHELD = {
  ok: false,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};

describe.each(TABLES)("$name 암호화방: 다시 계산이 닿지 못한 판", (table) => {
  it("첫 판 열쇠를 먼저 받고 제 것을 숨긴 방장은 둘째 판을 정상으로 끝내도 짚는다", async () => {
    const room = await openTable(table);
    hidesHostKeys(room.host as never, ofFirstRound);
    await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 2);
    await room.reload();
    await takesKeysEarly(room);
    expect(await room.verdict()).toEqual([WITHHELD]);
  });

  it("새로고침한 참가자에게 앞 판의 제 열쇠만 빼고 보내면 짚는다", async () => {
    const room = await openTable(table);
    await room.play(() => room.viewOf(room.host)?.roundNumber === 2);
    hidesHostKeys(room.host as never, ofFirstRound);
    await room.reload();
    expect(await room.verdict()).toEqual([WITHHELD]);
  });

  it("정직한 방이면 참가자가 두 판에서 한 번씩 새로고침해도 통과한다", async () => {
    const room = await openTable(table);
    await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 2);
    await room.reload();
    await room.play(() => room.viewOf(room.host)?.roundNumber === 2);
    await room.reload();
    expect(await room.verdict()).toEqual([{ ok: true }]);
  });
});

it("고스톱 암호화방: 앞 판에서 다른 참가자의 열쇠가 나에게만 닿지 않았으면 게임 끝에 방장에게 다시 청해 통과한다", async () => {
  const room = await openTable(TABLES[0] as (typeof TABLES)[number], 2);
  const lost = losesToOne(
    room.guests[1] as never,
    ["host", "g0"],
    "g0",
    (m) =>
      m.k === "keys" && m.reason === "audit" && ofFirstRound(Number(m.deal)),
  );
  expect(await room.verdict()).toEqual([{ ok: true }]);
  expect(lost.count()).toBeGreaterThan(0);
});
