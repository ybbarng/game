/** 멘탈 포커 온라인 대전 시험이 같이 쓰는 도우미. 시험이 오래 걸려 파일을 나눠 동시에 돌린다 */

import {
  ManualClock,
  prepareGroup,
  type SeededTestRandom,
} from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { heuristicBot, intermediateBot } from "@game/mighty-ai";
import type { Action, PlayerView, RuleSet } from "@game/mighty-engine";
import { type BotLevel, botFor } from "@/game/bots";
import { mightyRoomKit } from "@/game/mighty-fair-table";
import { closeWhenDone } from "./close-when-done";
import { cryptoIdle } from "./crypto-idle-fixture";
import { type FairSaved, GuestRoom } from "./guest-room";

import { HostRoom, type IncidentNotice } from "./host-room";
import type { HostStore } from "./host-store";
import { rememberPow } from "./remember-pow-fixture";
import { MemoryNetwork } from "./transport";

// 실제 방과 같은 타원곡선 군(r255). 앱에서는 방에 들어갈 때(openTransport) 준비한다.
// 같은 거듭제곱을 기기마다·시험마다 다시 계산하지 않게 기억한다(remember-pow-fixture.ts)
rememberPow(await prepareGroup("r255"));

/**
 * 조건이 맞을 때까지 기다린다. 상한은 멈춘 시험을 잡는 안전장치일 뿐이라 시험 상한(180초) 바로 아래로 둔다.
 * 60초였을 때 다른 시험과 함께 돌아 CPU가 바쁜 기기에서 정상 진행이 상한에 걸린 적이 있다.
 * 조건 안에서 시계를 넘기는 시험이 있어, 서명·확인이 도는 동안에는 조건을 보지 않는다(crypto-idle-fixture.ts)
 */
export async function until(
  condition: () => boolean,
  ms = 50_000,
): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > ms)
      throw new Error("조건을 기다리다 시간이 지났다");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await cryptoIdle();
  }
}

/**
 * 방장과 참가자의 멘탈 포커 기기가 모두 할 일을 마칠 때까지 기다린다(섞기 증명 계산까지).
 * 메모리 망은 메시지를 바로(마이크로태스크로) 전하니, 한 바퀴 돌고도 바쁜 기기가 없으면 조용하다.
 * 제한 시간을 지나게 하기 전에 부른다: 정직한 기기의 증명이 이미 와 있어 늦은 것으로 몰리지 않는다.
 */
export async function settleDevices(
  host: HostRoom,
  guests: GuestRoom[],
): Promise<void> {
  const devices = () =>
    [host.fair?.device, ...guests.map((g) => g.fair?.device)].filter(
      (d) => d !== undefined,
    );
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(devices().map((d) => d.idle()));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await cryptoIdle();
    if (devices().every((d) => !d.busy())) return;
  }
}

/** 참가자 브라우저 저장소(새로고침해도 남는다) */
export function memoryStore() {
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
 * 시험의 멘탈 포커 난수원 씨앗. 섞기·열쇠·비밀 값을 씨앗으로 정해 판의 패가 실행마다 같다(docs/13 8절 「시험」).
 * 방장은 `host`, 참가자는 `guest<i>` 아래 경로를 쓴다. 새로고침한 방장·참가자에는 그 경로 아래
 * `child("reloaded")`를 넘긴다. 같은 경로면 남긴 열쇠를 되살리지 않아도 똑같은 열쇠를 다시 만들어 시험이 통과한다
 */
export const DEFAULT_FAIR_SEED = "mighty";

/** i번째 참가자 몫(새로 만든 참가자 방에 넘긴다) */
export function guestRandom(random: SeededTestRandom, i: number) {
  return random.child(`guest${i}`);
}

/** 방장 옵션. 제한 시간은 시험의 시계로 잰다. 난수원은 `setup`이 돌려준 `random`(없으면 기본 씨앗) */
export function hostOptions(
  rules: RuleSet,
  clock: ManualClock,
  store?: HostStore,
  random: SeededTestRandom = seededTestRandom(DEFAULT_FAIR_SEED),
) {
  return {
    kit: mightyRoomKit,
    hostName: "방장",
    rules,
    revealTimeoutMs: 500,
    bot: intermediateBot,
    botLevel: 1,
    fair: { group: "r255" as const },
    clock,
    testRandom: random.child("host"),
    ...(store ? { store } : {}),
  };
}

export async function setup(
  rules: RuleSet,
  guestCount: number,
  store?: HostStore,
  voteDelayMs?: number,
  /** 판을 정하는 씨앗(없으면 `DEFAULT_FAIR_SEED`). 같은 씨앗이면 같은 패·같은 흐름이다 */
  seed = DEFAULT_FAIR_SEED,
  /** 빈자리 컴퓨터의 단계 */
  botLevel: BotLevel = 1,
) {
  const net = new MemoryNetwork();
  // 제한 시간(투표 열기 등)은 시험이 이 시계를 옮길 때만 지난다.
  const clock = new ManualClock();
  const random = seededTestRandom(seed);
  const host = new HostRoom({
    transport: net.join("host"),
    ...hostOptions(rules, clock, store, random),
    bot: botFor(botLevel),
    botLevel,
    ...(voteDelayMs !== undefined ? { voteDelayMs } : {}),
  });
  const guests: GuestRoom[] = [];
  for (let i = 0; i < guestCount; i++) {
    const guest = new GuestRoom({
      kit: mightyRoomKit,
      transport: net.join(`g${i}`),
      name: `손님${i}`,
      token: null,
      fairStore: memoryStore(),
      clock,
      testRandom: guestRandom(random, i),
    });
    await until(() => guest.seat !== null);
    guests.push(guest);
  }
  await until(() =>
    guests.every((g) => g.lobby?.seats.length === rules.playerCount),
  );
  const incidents: IncidentNotice[] = [];
  host.onIncident((n) => incidents.push(n));
  for (const g of guests) g.on("incident", (n) => incidents.push(n));
  closeWhenDone(host, guests);
  return { net, host, guests, incidents, clock, random };
}

export type Cheat = (view: PlayerView, key: string) => Action | null;

/**
 * 방장(사람 자리)이 공약을 가장 높게 건다. 공약 자체를 보는 시험이 아니면 이것으로 첫 공약에서 판이 이어지고
 * 방장이 주공이 된다. 판의 패는 시험 난수원으로 정해져 운은 없지만, 모두 포기·딜미스로 다시 나누는 판은 멘탈 포커로
 * 다시 섞어 비싸고 공약 걸음도 길어 진행 논리 시험에는 필요 없다
 */
export const hostBidsTop: Cheat = bidsTop("host");

/** 이 자리(`host`, `g0` …)가 공약을 가장 높게 걸어 주공이 된다 */
export function bidsTop(who: string): Cheat {
  return (view, key) => {
    if (key !== who || view.decision?.kind !== "election") return null;
    const top = view.decision.bids.at(-1);
    return top ? { type: "bid", goal: top } : null;
  };
}

/**
 * 사람 자리(방장·참가자)를 컴퓨터처럼 `done`까지 둔다. 판 끝의 「다음 판」(continue)은 누르지 않는다(판 끝에서
 * 멈춰 그만두는 시험). `declarer`가 공약을 가장 높게 걸어 모두 포기로 다시 섞는 판이 없게 한다
 */
export async function playUntil(
  host: HostRoom,
  guests: GuestRoom[],
  done: () => boolean,
  /** 판 끝의 「다음 판」도 눌러 다음 판으로 간다 */
  continueRounds = false,
  declarer = "host",
): Promise<void> {
  const match = host.match;
  const cheat = bidsTop(declarer);
  await until(() => {
    if (done()) return true;
    const views: [string, PlayerView | undefined, (a: never) => void][] = [
      ["host", match?.current(), (a) => match?.submit(a)],
      ...guests.map(
        (g, k) =>
          [`g${k}`, g.match?.current(), (a: never) => g.match?.submit(a)] as [
            string,
            PlayerView | undefined,
            (a: never) => void,
          ],
      ),
    ];
    for (const [key, view, submit] of views) {
      if (!view?.decision) continue;
      if (view.decision.kind === "continue" && !continueRounds) continue;
      submit(
        (cheat(view, key) ?? heuristicBot.decide(view, { seed: 3 })) as never,
      );
    }
    return false;
  });
}

/** 사람 자리(방장과 참가자)도 봇처럼 둔다. `cheat`가 행동을 돌려주면 0번 참가자는 그것을 낸다 */
export async function playRounds(
  host: HostRoom,
  guests: GuestRoom[],
  rounds: number,
  incidents: IncidentNotice[],
  cheat?: Cheat,
): Promise<number> {
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  const submitted = new Map<string, string>();
  const start = Date.now();
  let scored = 0;
  match.subscribe((snapshot) => {
    if (snapshot.events.some((e) => e.type === "roundScored")) scored++;
  });
  // 거절되면(예: 낸 직후 새로고침해 열쇠가 가지 못함) 사람처럼 다시 낸다.
  const offs = guests.map((g, i) =>
    g.on("rejected", () => submitted.delete(`g${i}`)),
  );
  match.drain();
  while (scored < rounds) {
    // 다른 시험과 CPU를 나눠 쓰거나 기기가 바쁘면 몇 배 느려진다. 멈춘 판만 잡도록 넉넉히 둔다.
    if (Date.now() - start > 50_000) throw new Error("판이 끝나지 않는다");
    if (incidents.length > 0) break;
    const hostView = match.current();
    if (hostView.phase === "gameOver") break;
    const act = (
      key: string,
      view: typeof hostView,
      submit: (a: never) => void,
    ) => {
      if (!view.decision) return;
      const stamp = JSON.stringify([
        view.roundNumber,
        view.phase,
        view.trickIndex,
        view.trick?.plays.length,
        view.election.log.length,
        view.decision.kind,
        view.turn,
        view.dead,
        view.killFailed,
        view.handCounts,
      ]);
      // 같은 화면이면 다시 내지 않는다. 다만 낸 행동이 더는 결과를 기다리지 않는데 화면이 그대로면
      // (끊긴 사이에 사라진 행동) 사람처럼 다시 낸다.
      const waiting =
        key === "host"
          ? false
          : (guests[Number(key.slice(1))]?.match?.awaiting() ?? false);
      if (submitted.get(key) === stamp && (key === "host" || waiting)) return;
      submitted.set(key, stamp);
      const forced = cheat ? cheat(view, key) : null;
      submit((forced ?? heuristicBot.decide(view, { seed: 7 })) as never);
    };
    act("host", hostView, (a) => match.submit(a));
    for (const [i, g] of guests.entries()) {
      const view = g.match?.current();
      if (view) act(`g${i}`, view, (a) => g.match?.submit(a));
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  for (const off of offs) off();
  return scored;
}
