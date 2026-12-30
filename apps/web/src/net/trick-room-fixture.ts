/** 시험 도우미: 턴 게임(마이티·하트) 암호화방을 같은 모양으로 연다. 참가자가 새로고침하고, 게임 끝 검증을 기다린다 */
import { KEY_WAIT_MS } from "@game/fair-play";
import { presetRules } from "@game/mighty-engine";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import * as hearts from "@/hearts/fair-room-fixture";
import { heartsRoomKit } from "@/hearts/fair-table";

import { closeWhenDone } from "./close-when-done";
import * as mighty from "./fair-room-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import type { HostRoom, IncidentNotice } from "./host-room";
import type { MemoryNetwork } from "./transport";
import { countsOpenedKeys } from "./unopened-round-fixture";

export interface TrickRoom {
  net: MemoryNetwork;
  host: HostRoom;
  guests: GuestRoom[];
  incidents: IncidentNotice[];
  clock: { advance(ms: number): void };
  random: Parameters<typeof mighty.guestRandom>[0];
  /** 모두 컴퓨터처럼 둔다. 누가 짚이면 멈춘다 */
  play(done: () => boolean): Promise<void>;
}

export interface TrickTable {
  name: string;
  /** 마지막 턴 번호 */
  last: number;
  kit: unknown;
  /** `long`이면 한 판에 끝나지 않게 하고, 판 끝에서 다음 판으로 넘어간다 */
  open(guests: number, long?: boolean): Promise<TrickRoom>;
}

export const TRICK_TABLES: TrickTable[] = [
  {
    name: "마이티",
    last: 9,
    kit: mightyRoomKit,
    async open(count, long = false) {
      const room = await mighty.setup(presetRules("standard5"), count);
      const { host, guests, incidents } = room;
      return {
        ...room,
        play: (done) =>
          mighty.playUntil(
            host,
            guests,
            () => done() || incidents.length > 0,
            long,
          ),
      };
    },
  },
  {
    name: "하트",
    last: 12,
    kit: heartsRoomKit,
    async open(count, long = false) {
      const room = await hearts.setup(
        count,
        undefined,
        undefined,
        long ? 100 : undefined,
      );
      const { host, guests, incidents } = room;
      for (const g of guests)
        (g as unknown as { fairStore: unknown }).fairStore =
          mighty.memoryStore();
      return {
        ...room,
        host: host as never,
        guests: guests as never,
        play: (done) =>
          hearts.playUntil(host as never, guests as never, done, incidents),
      };
    },
  },
];

/** 여러 판을 할 방을 열고 시작한다 */
export async function openLongTrickRoom(
  table: TrickTable,
  guests = 1,
): Promise<TrickRoom> {
  const room = await table.open(guests, true);
  await room.host.start();
  await mighty.until(() => room.guests.every((g) => g.match !== null));
  return room;
}

/** 방장이 몇째 판을 하는가 */
export const trickRoundOf = ({ host }: TrickRoom): number =>
  host.match?.current().roundNumber ?? 0;

/**
 * 마지막 턴에 첫 참가자(`first`)가 열쇠를 모두 낸 방. `spoil`은 시작하기 전에 기기를 고친다. 방 하나에 드는 시간의 대부분이
 * 기기끼리 섞기 증명을 확인하는 계산이라, 둘째 참가자가 하는 일이 없으면 `guests`를 1로 한다
 */
export async function atLastTurn(
  table: TrickTable,
  spoil: (room: TrickRoom) => void = () => {},
  guests = 2,
): Promise<TrickRoom & { first: GuestRoom }> {
  const room = await table.open(guests);
  const first = room.guests[0] as GuestRoom;
  const opened = countsOpenedKeys(first as never);
  spoil(room);
  await room.host.start();
  await mighty.until(() => room.guests.every((g) => g.match !== null));
  await room.play(() => opened() > 0);
  const trick = room.host.match?.current().trickIndex;
  if (trick !== table.last) throw new Error(`마지막 턴이 아니다: ${trick}`);
  // 둘째 참가자도 열쇠를 다 낸 뒤에 끝낸다. 내기 전에 끊기면 그 판은 정말 확인할 수 없다
  await mighty.settleDevices(room.host, room.guests);
  return { ...room, first };
}

/** 둘째 참가자가 끊기고, 투표가 열리면 방장이 끝내기를 고른다 */
export async function endByVote({ net, host, clock }: TrickRoom) {
  net.disconnect("g1");
  await mighty.until(() => host.lobby().seats.some((s) => !s.connected));
  clock.advance(60_000);
  await mighty.until(() => host.lobby().endVote !== undefined);
  host.vote(true);
}

/** 방장이 게임 도중에 방을 나간다 */
export async function leaveMidway({ host }: TrickRoom) {
  await host.finish();
  host.close();
}

/** `index`번째 참가자가 같은 자리로 새로고침한다. 새 기기의 첫 화면은 기다리지 않는다 */
export function reloadTrickGuest(
  table: TrickTable,
  room: TrickRoom,
  index = 0,
): GuestRoom {
  const old = room.guests[index] as GuestRoom;
  const { selfId } = (old as unknown as { transport: { selfId: string } })
    .transport;
  // 새로고침할 때마다 다른 연결이고 다른 난수를 쓴다
  const again = `${selfId}-reloaded`.slice(`g${index}-`.length);
  room.net.disconnect(selfId);
  old.leave();
  const fresh = new GuestRoom({
    kit: table.kit as never,
    transport: room.net.join(`g${index}-${again}`),
    name: `손님${index}`,
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    folds: old.folds,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock: room.clock as never,
    testRandom: mighty.guestRandom(room.random.child(again), index),
  });
  closeWhenDone(room.host, [fresh]);
  fresh.on("incident", (n) => room.incidents.push(n));
  room.guests[index] = fresh;
  return fresh;
}

/** 첫 참가자가 새로고침하고 새 기기의 첫 화면까지 기다린다 */
export async function reloadAndRejoin(
  table: TrickTable,
  room: TrickRoom,
): Promise<GuestRoom> {
  const fresh = reloadTrickGuest(table, room);
  await mighty.until(() => fresh.match !== null);
  return fresh;
}

/** 둘째 판에서 참가자가 새로고침하고 방장이 그만둔 게임의 검증 결과. `spoil`은 새로고침 앞에 방장 기기를 고친다 */
export async function endAfterReload(
  table: TrickTable,
  room: TrickRoom,
  spoil: (host: never) => void = () => {},
): Promise<AuditResult[]> {
  await room.play(() => trickRoundOf(room) === 2);
  spoil(room.host as never);
  const audits = auditsOf(await reloadAndRejoin(table, room));
  room.host.abandon();
  return verdictIn(room, audits);
}

export function auditsOf(guest: GuestRoom): AuditResult[] {
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  return audits;
}

/**
 * 게임 끝 검증 결과. 열쇠를 기다리는 시간도 지나가게 한다. 기기들이 받은 것을 다 처리한 뒤에만 시계를 넘겨, 계산이 느린
 * 컴퓨터에서도 이미 보낸 열쇠를 놓치지 않는다. 판을 다시 계산하는 것은 기기 밖의 일이라 결과가 나올 때까지 되풀이한다
 */
export async function verdictIn(
  room: TrickRoom,
  audits: AuditResult[],
): Promise<AuditResult[]> {
  const start = Date.now();
  for (;;) {
    await mighty.settleDevices(room.host, room.guests);
    if (audits.length > 0) return audits;
    if (Date.now() - start > 50_000)
      throw new Error("검증 결과가 나오지 않는다");
    room.clock.advance(KEY_WAIT_MS / 10);
  }
}
