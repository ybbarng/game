/** 시험 도우미: 두 사람 나이롱뽕 암호화방 한 판. 참가자나 방장이 새로고침한다 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  type NyrongppongState,
  type NyrongppongView,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";

import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { reloadTab } from "@/net/reload-tab";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  type AnyHost,
  guestRandom,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

type Room = Awaited<ReturnType<typeof setupHwatu>>;

export const shown = (room: AnyHost | AnyGuest) =>
  room.match?.current() as NyrongppongView | undefined;

const tableFor = (players: 2 | 3, rounds: number) => ({
  kit: nyrongppongRoomKit,
  rules: onlineRules({ ...STANDARD_RULES, players, rounds }),
  bot: nyrongppongBeginnerBot,
  botLevel: 0,
});

/**
 * 방장과 참가자, `rounds`판(사람이 모자라면 컴퓨터가 앉는다). `play`는 사람들이 `bot`(기본은 초급)처럼 둔다. 새로고침하면
 * `host`·`guests`를 바꿔 이어 둔다
 */
export async function openNyrongppong(
  seed: string,
  players: 2 | 3 = 2,
  guests = 1,
  { rounds = 1, bot = nyrongppongBeginnerBot } = {},
) {
  const table = tableFor(players, rounds);
  const room = await setupHwatu({
    ...table,
    guests,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    hostStore: true,
    seed,
  });
  const now = { host: room.host, tab: room.tab };
  /** 뽕을 부를 사람이 없는 창이면 시계를 끝까지 보낸다 */
  const closeCallWindow = () => {
    const devices = [now.host, ...room.guests];
    const state = now.host.match?.rawState() as NyrongppongState | undefined;
    if (state?.phase !== "call") return;
    if (devices.some((r) => r.fair?.device.busy() || shown(r)?.decision))
      return;
    room.clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
  };
  return {
    ...room,
    table,
    guest: room.guests[0] as AnyGuest,
    now,
    play: (done: () => boolean) =>
      playHwatu({
        host: now.host,
        guests: room.guests,
        bot,
        done,
        incidents: room.incidents,
        tick: closeCallWindow,
      }),
  };
}

/** 첫 참가자가 같은 자리 토큰과 저장소로 다시 들어온다. 첫 화면까지(`ready`가 있으면 그것이 참일 때까지) 기다린다 */
export async function reloadGuest(
  room: Pick<Room, "net" | "clock" | "random" | "host" | "incidents">,
  old: AnyGuest,
  ready = (fresh: Pick<AnyGuest, "match" | "fair">) => fresh.match !== null,
) {
  const { net, clock, random, host, incidents } = room;
  net.disconnect("g0");
  const tab = old as unknown as { fairStore: { save(saved: never): void } };
  const { fairStore } = tab;
  // 닫힌 탭은 하던 계산이 끝나도 더 저장하지 못한다
  tab.fairStore = { ...fairStore, save: () => {} };
  old.leave();
  const fresh = new GuestRoom({
    kit: nyrongppongRoomKit,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: old.token,
    secret: old.secret,
    startFacts: old.startFacts,
    fairStore: fairStore as never,
    clock,
    // 같은 난수면 남긴 열쇠를 되살리지 않아도 똑같은 열쇠를 다시 만들어 통과한다
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  const audits: AuditResult[] = [];
  fresh.on("audit", (r) => audits.push(r));
  fresh.on("incident", (n) => incidents.push(n as never));
  await until(() => ready(fresh), "새로고침한 참가자 화면");
  return { fresh, audits };
}

/** 방장이 새로고침한다. 참가자가 다시 이어질 때까지 기다린다 */
export async function reloadHost(
  room: Awaited<ReturnType<typeof openNyrongppong>>,
): Promise<AnyHost> {
  const { net, clock, random, store, incidents, now } = room;
  if (!store || !now.tab) throw new Error("방장 저장소가 없다");
  // 여러 번 새로고침할 수 있게 연결 아이디와 난수가 부를 때마다 다르다
  const { selfId } = now.host.transport;
  const id = `${selfId}-reloaded`;
  net.disconnect(selfId);
  now.tab.reload(now.host);
  now.tab = reloadTab(store);
  const fresh = new HostRoom({
    transport: net.join(id),
    ...hwatuHostOptions({
      ...room.table,
      clock,
      store: now.tab.store,
      random: random.child(id),
    }),
    restore: store.load(),
  } as never) as AnyHost;
  now.host = fresh;
  fresh.onIncident((n) => incidents.push(n));
  closeWhenDone(fresh);
  await until(
    () => fresh.lobby().seats.every((s) => s.connected),
    "참가자 다시 연결",
  );
  return fresh;
}
