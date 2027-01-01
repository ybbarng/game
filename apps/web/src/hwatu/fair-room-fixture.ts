/** 화투 멘탈 포커 온라인 방 시험이 같이 쓰는 도우미(민화투·고스톱·나이롱뽕) */

import {
  ManualClock,
  prepareGroup,
  type SeededTestRandom,
} from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { isHiddenId } from "@game/hwatu";
import { expect } from "vitest";
import type { GameKit, KitBot } from "@/game/kit";
import { closeWhenDone } from "@/net/close-when-done";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import type { AuditResult, FairSaved, GuestRoom } from "@/net/guest-room";
import type { HostRoom, IncidentNotice } from "@/net/host-room";
import { type HostStore, memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { rememberPow } from "@/net/remember-pow-fixture";
import { MemoryNetwork } from "@/net/transport";

rememberPow(await prepareGroup("r255"));

/**
 * 조건이 맞을 때까지 기다린다. 상한은 멈춘 시험을 잡는 안전장치라 시험 상한(180초) 바로 아래로 둔다. 조건 안에서 시계를
 * 넘기는 시험이 있어, 서명·확인이 도는 동안에는 조건을 보지 않는다(net/crypto-idle-fixture.ts)
 */
export async function until(
  condition: () => boolean,
  what = "조건",
  ms = 50_000,
): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > ms)
      throw new Error(`${what}을 기다리다 시간이 지났다`);
    await new Promise((resolve) => setTimeout(resolve, 2));
    await cryptoIdle();
  }
}

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
type AnyKit = GameKit<any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
export type AnyHost = HostRoom<any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
export type AnyGuest = GuestRoom<any, any, any, any, any, any>;

/** 참가자 브라우저 저장소(새로고침해도 남는다) */
export function memoryFairStore() {
  let saved: FairSaved | null = null;
  return {
    load: () => saved,
    save: (s: FairSaved) => {
      saved = JSON.parse(JSON.stringify(s));
    },
    clear: () => {
      saved = null;
    },
  };
}

/**
 * 시험의 멘탈 포커 난수원. 섞기·열쇠·비밀 값을 씨앗으로 정해 판의 패가 실행마다 같다(docs/13 8절 「시험」).
 * 방장은 `host`, 참가자는 `guest<i>` 아래 경로를 쓴다. 새로고침한 방장·참가자에는 그 경로 아래
 * `child("reloaded")`를 넘긴다. 같은 경로면 남긴 열쇠를 되살리지 않아도 똑같은 열쇠를 다시 만들어 시험이 통과한다
 */
export const DEFAULT_FAIR_SEED = "hwatu";

/** i번째 참가자 몫(새로 만든 참가자 방에 넘긴다) */
export function guestRandom(random: SeededTestRandom, i: number) {
  return random.child(`guest${i}`);
}

/** 방장 옵션(새로고침한 방장을 새로 만들 때도 쓴다) */
export function hwatuHostOptions(options: {
  kit: AnyKit;
  rules: unknown;
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
  bot: KitBot<any, any>;
  botLevel: number;
  clock: ManualClock;
  store?: HostStore;
  /** 시험 난수원(`setupHwatu`가 돌려준 `random`). 없으면 기본 씨앗 */
  random?: SeededTestRandom;
  /** 일반방으로 연다 */
  plain?: boolean;
}) {
  const random = options.random ?? seededTestRandom(DEFAULT_FAIR_SEED);
  return {
    kit: options.kit,
    hostName: "방장",
    rules: options.rules,
    bot: options.bot,
    botLevel: options.botLevel,
    revealTimeoutMs: 500,
    ...(options.plain ? {} : { fair: { group: "r255" } }),
    clock: options.clock,
    testRandom: random.child("host"),
    ...(options.store ? { store: options.store } : {}),
  };
}

/** 방장 하나와 참가자 여럿, 빈자리는 컴퓨터. 암호화방(r255), `plain`이면 일반방 */
export async function setupHwatu(options: {
  kit: AnyKit;
  rules: unknown;
  guests: number;
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
  bot: KitBot<any, any>;
  botLevel: number;
  HostRoom: new (o: never) => AnyHost;
  GuestRoom: new (o: never) => AnyGuest;
  hostStore?: boolean;
  plain?: boolean;
  /** 판을 정하는 씨앗(없으면 `DEFAULT_FAIR_SEED`). 같은 씨앗이면 같은 패·같은 흐름이다 */
  seed?: string;
  /** 기기를 잇는 망(없으면 보낸 차례대로 닿는 `MemoryNetwork`) */
  net?: MemoryNetwork;
}) {
  const net = options.net ?? new MemoryNetwork();
  const clock = new ManualClock();
  const random = seededTestRandom(options.seed ?? DEFAULT_FAIR_SEED);
  const store = options.hostStore ? memoryHostStore() : undefined;
  // 방장 새로고침을 흉내 내는 시험은 `tab.reload(옛 방장)` 뒤 `reloadTab(store)`로 새 방장을 연다(reload-tab.ts)
  const tab = store ? reloadTab(store) : undefined;
  const host = new options.HostRoom({
    transport: net.join("host"),
    ...hwatuHostOptions({
      ...options,
      clock,
      random,
      ...(tab ? { store: tab.store } : {}),
    }),
  } as never);
  const guests: AnyGuest[] = [];
  for (let i = 0; i < options.guests; i++) {
    const guest = new options.GuestRoom({
      kit: options.kit,
      transport: net.join(`g${i}`),
      name: `손님${i}`,
      token: null,
      fairStore: memoryFairStore(),
      clock,
      testRandom: guestRandom(random, i),
    } as never);
    await until(() => guest.seat !== null, "자리");
    guests.push(guest);
  }
  const count = options.kit.playerCount(options.rules);
  await until(
    () => guests.every((g) => g.lobby?.seats.length === count),
    "대기실",
  );
  const incidents: IncidentNotice[] = [];
  host.onIncident((n) => incidents.push(n));
  for (const g of guests)
    g.on("incident", (n) => incidents.push(n as IncidentNotice));
  const audits: AuditResult[] = [];
  for (const g of guests) g.on("audit", (r) => audits.push(r));
  const verified: number[] = [];
  for (const g of guests) g.on("roundVerified", (r) => verified.push(r));
  // 시험이 끝나면 방을 닫는다. 닫지 않으면 기기들이 남은 섞기 증명을 계속 계산해 같은 파일의 다음 시험 처음
  // 0.5~1초를 차지했다(2026-11-24 재 보니 fair-room-extra의 둘째·셋째 시험 처음이 앞 시험의 증명 확인이었다).
  // 시험 중에 새로 연 방장·참가자도 `closeWhenDone`으로 닫는다
  closeWhenDone(host, guests);
  return {
    net,
    clock,
    host,
    guests,
    incidents,
    audits,
    verified,
    store,
    tab,
    random,
  };
}

/** 방장 엔진 상태에 이 자리들의 진짜 카드가 없는지(자리 표뿐인지) */
export function expectHidden(cards: readonly string[]): void {
  // 걸음마다 모든 카드를 보므로 카드마다 `expect`를 만들지 않고 드러난 카드만 모아 한 번에 확인한다
  // (카드마다 만들면 시험 시간의 열에 하나쯤을 썼다)
  const shown = cards.filter((id) => !isHiddenId(id));
  if (shown.length > 0) expect(shown, "숨은 카드여야 한다").toEqual([]);
}

/**
 * 사람 자리(방장·참가자)도 컴퓨터처럼 둔다. 같은 화면이면 다시 내지 않는다.
 * `check`는 걸음마다 부른다(방장이 남의 패를 모르는지 등)
 */
export async function playHwatu(options: {
  host: AnyHost;
  guests: AnyGuest[];
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
  bot: KitBot<any, any>;
  done: () => boolean;
  incidents: IncidentNotice[];
  check?: () => void;
  /** 방장 자리는 두지 않는다(방장 차례에서 멈추는 시험) */
  skipHost?: boolean;
  /** 걸음마다 시계를 옮긴다(응답 창 같은 제한 시간) */
  tick?: () => void;
  ms?: number;
}): Promise<void> {
  const match = options.host.match;
  if (!match) throw new Error("시작하지 않았다");
  const stamps = new Map<string, string>();
  for (const [i, g] of options.guests.entries())
    g.on("rejected", () => stamps.delete(`g${i}`));
  options.host.onOwnError(() => stamps.delete("host"));
  const start = Date.now();
  let seed = 1;
  while (!options.done() && options.incidents.length === 0) {
    if (Date.now() - start > (options.ms ?? 170_000))
      throw new Error(
        `끝나지 않는다: 방장 ${JSON.stringify(match.current()).slice(0, 400)}`,
      );
    options.check?.();
    const act = (
      key: string,
      view: { decision: unknown } | undefined,
      submit: (a: unknown) => void,
    ) => {
      if (!view?.decision) return;
      const stamp = JSON.stringify(view);
      if (stamps.get(key) === stamp) return;
      stamps.set(key, stamp);
      submit(options.bot.decide(view, { seed: seed++ }));
    };
    if (!options.skipHost) act("host", match.current(), (a) => match.submit(a));
    for (const [i, g] of options.guests.entries())
      act(`g${i}`, g.match?.current(), (a) => g.match?.submit(a));
    options.tick?.();
    await new Promise((resolve) => setTimeout(resolve, 2));
    await cryptoIdle();
  }
}
