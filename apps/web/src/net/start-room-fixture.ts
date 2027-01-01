/** 「시작할 때 들은 값」 시험이 같이 쓰는 마이티 방 */

import { ManualClock, prepareGroup } from "@game/fair-play";
import { heuristicBot, intermediateBot } from "@game/mighty-ai";
import { presetRules, type RuleSet } from "@game/mighty-engine";

import { mightyRoomKit } from "@/game/mighty-fair-table";
import { memoryFairStore } from "@/hwatu/fair-room-fixture";

import { closeWhenDone } from "./close-when-done";
import { cryptoIdle } from "./crypto-idle-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import type { HostStore } from "./host-store";
import type { Commitment, HostMessage, LobbyState, Reveal } from "./protocol";
import { rememberPow } from "./remember-pow-fixture";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

rememberPow(await prepareGroup("r255"));

export const rules = presetRules("standard5");
export const random = roomRandom("attacks");

export async function until(condition: () => boolean): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error("조건을 기다리다 시간이 지났다");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await cryptoIdle();
  }
}

export type Tell = (lobby: LobbyState) => LobbyState;
type View = Extract<HostMessage, { t: "snapshot" }>["view"];
type Log = Extract<HostMessage, { t: "audit" }>["log"];

/** 시험이 쓰는 방장 안쪽 */
export interface HostInside {
  guests: Map<number, { commit: string }>;
  hostSecret: string;
  hostCommit: string | null;
  commitments: Commitment[];
  gameNo: number;
  names: Map<number, string>;
  broadcastLobby(): void;
  waitForReveals(): Promise<void>;
  reveals(): Reveal[];
  welcome(
    peerId: string,
    seat: number,
    token: string,
    nonce: string | null,
  ): Promise<HostMessage>;
}
export const inside = (host: HostRoom): HostInside =>
  host as unknown as HostInside;

/** 방장과 철수, 컴퓨터 셋 */
export async function openRoom(
  options: {
    rules?: RuleSet;
    bot?: typeof intermediateBot;
    fair?: boolean;
    store?: HostStore;
    /** 시작을 알릴 때까지의 소식 */
    before?: Tell;
    /** 첫 화면을 보낸 뒤의 소식 */
    after?: Tell;
    view?: (view: View) => View;
    log?: (log: Log) => Log;
    /** 그 밖의 말 */
    say?: (message: HostMessage) => HostMessage;
  } = {},
) {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const host = new HostRoom({
    kit: mightyRoomKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: options.rules ?? rules,
    revealTimeoutMs: 300,
    bot: options.bot ?? intermediateBot,
    botLevel: 1,
    testRandom: random.host,
    ...(options.store ? { store: options.store } : {}),
    ...(options.fair ? { fair: { group: "r255" as const } } : {}),
  });
  let begun = false;
  const same: Tell = (lobby) => lobby;
  const send = host.transport.send.bind(host.transport);
  host.transport.send = (message, to) => {
    const m = message as HostMessage;
    if (m.t === "lobby") {
      const tell = (begun ? options.after : options.before) ?? same;
      send({ ...m, lobby: tell(m.lobby) }, to);
    } else if (m.t === "snapshot" && options.view)
      send({ ...m, view: options.view(m.view) }, to);
    else if (m.t === "audit" && options.log)
      send({ ...m, log: options.log(m.log) }, to);
    else send(options.say ? options.say(m) : message, to);
  };
  // 연결 알림을 놓치지 않게 지문을 먼저 받아 두고 들어간다.
  const hostFingerprint = await host.fingerprint();
  const audits: AuditResult[] = [];
  const guests: GuestRoom[] = [];
  const stores = new Map<GuestRoom, ReturnType<typeof memoryFairStore>>();
  closeWhenDone({ close: () => host.close() }, [
    {
      leave: () => {
        for (const g of guests) g.leave();
      },
    },
  ]);
  const sit = (
    id: string,
    kept: {
      name?: string;
      token?: string | null;
      secret?: string;
      startFacts?: GuestRoom["startFacts"];
      testRandom?: ReturnType<typeof random.guest>;
    } = {},
  ) => {
    // 자리 토큰이 같으면 같은 탭이라 남긴 것도 같다.
    const before = guests.findLast((g) => kept.token && g.token === kept.token);
    const fairStore = (before && stores.get(before)) ?? memoryFairStore();
    const guest = new GuestRoom({
      kit: mightyRoomKit,
      transport: net.join(id),
      clock,
      name: "철수",
      token: null,
      hostFingerprint,
      testRandom: random.guest(0),
      fairStore,
      ...kept,
    });
    guests.push(guest);
    stores.set(guest, fairStore);
    return guest;
  };
  const hear = (guest: GuestRoom) => {
    guest.on("audit", (r) => audits.push(r));
    return guest;
  };
  let a = hear(sit("a"));
  let reloads = 0;
  await until(() => a.seat !== null && a.lobby !== null);
  const room = {
    net,
    clock,
    host,
    audits,
    get a() {
      return a;
    },
    /** 다른 참가자를 앉힌다(첫 참가자가 그 소식을 들을 때까지) */
    async join(id: string, name: string) {
      // 저마다 다른 비밀 값을 낸다
      const guest = sit(id, { name, testRandom: random.guest(guests.length) });
      await until(() => guest.seat !== null);
      await until(() => a.lobby?.seats[guest.seat as number]?.kind === "guest");
      return guest;
    },
    sit,
    async start() {
      await host.start();
      await until(() => a.match !== null);
      begun = true;
      room.tellAgain();
    },
    tellAgain() {
      inside(host).broadcastLobby();
    },
    /** 철수가 새로고침한다. `keep`은 탭에 남긴 것(`nothing`: 시작할 때 들은 값을 남기지 못했다). 이어 가거나 멈출 때까지 */
    async reload(keep: "facts" | "nothing") {
      const { token, secret } = a;
      const startFacts = keep === "facts" ? a.keptStart : undefined;
      a.transport.leave();
      a = hear(
        sit(`a-reloaded-${++reloads}`, {
          token,
          secret,
          // 남기지 못한 열쇠는 새로고침한 뒤 다시 만들어지지 않는다
          testRandom: random.guest(0).child(`reloaded${reloads}`),
          ...(startFacts !== undefined ? { startFacts } : {}),
        }),
      );
      await until(() => a.match !== null || a.fair?.device.sealed === true);
    },
    /** 게임을 끝낸다(한 판 더를 할 수 있다) */
    async end() {
      host.abandon();
      await until(() => audits.length > 0);
    },
    /** 게임을 끝내고 결과를 듣는다 */
    async finish() {
      host.abandon();
      await until(() => audits.length > 0);
      return audits;
    },
  };
  return room;
}

export type StartRoom = Awaited<ReturnType<typeof openRoom>>;

/** 첫 판을 끝까지 둔다. `roundEnd`면 둘째 판이 시작되기 전에 멈춘다 */
export async function playRound(
  { host, a }: Pick<StartRoom, "host" | "a">,
  to: "nextRound" | "roundEnd" = "nextRound",
): Promise<void> {
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  await until(() => {
    const { roundNumber, phase } = match.current();
    if (roundNumber > 1 || phase === to) return true;
    const hv = match.current();
    if (hv.decision) match.submit(heuristicBot.decide(hv, { seed: 1 }));
    const gv = a.match?.current();
    if (gv?.decision) a.match?.submit(heuristicBot.decide(gv, { seed: 1 }));
    return false;
  });
}
