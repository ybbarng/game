import type { RngState } from "@game/mighty-engine";

import { createJobWorker, isAbort } from "@/lib/job-worker";

import {
  type BotJob,
  type BotKey,
  type BotResult,
  loadBot,
} from "./bot-registry";

/**
 * 컴퓨터 한 수를 다른 곳(웹 워커)에서 셈한다. 받은 난수 상태는 바꾸지 않고, 고른 행동과 그 뒤의 난수 상태를
 * 돌려준다. 부르는 쪽(LocalMatch)이 그 난수를 이어 써서, 같은 스레드에서 `decide`를 부를 때와 같은 기록이 된다.
 * `signal`이 끊기면(무르기·새 판·떠나기) 계산을 버린다
 */
export type BotRunner<View, ActionT> = (
  view: View,
  rng: RngState,
  signal?: AbortSignal,
) => Promise<{ action: ActionT; rng: RngState }>;

/** 워커 하나를 함께 쓴다. 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
const bots = createJobWorker<BotJob, BotResult>(
  () => new Worker(new URL("./bot-worker", import.meta.url)),
);

/** 같은 스레드에서 셈한다(워커를 못 쓸 때) */
async function decideHere({ key, view, seed }: BotJob): Promise<BotResult> {
  const bot = await loadBot(key);
  const rng = { seed };
  const action = bot.decide(view, rng);
  return { action, seed: rng.seed };
}

/** 이 열쇠의 봇으로 한 수를 셈한다. 워커가 있으면 워커에서, 없으면 같은 스레드에서(늘 비동기) */
export async function thinkWith<ActionT>(
  key: BotKey,
  view: unknown,
  rng: RngState,
  signal?: AbortSignal,
): Promise<{ action: ActionT; rng: RngState }> {
  const job: BotJob = { key, view, seed: rng.seed };
  const { action, seed } = await bots.run(job, () => decideHere(job), signal);
  return { action: action as ActionT, rng: { seed } };
}

/**
 * 이 열쇠의 봇으로 한 수만 고른다(힌트·문제 받는 수). 난수 상태는 쓰고 버린다.
 * `fallback`이 있으면 워커 계산이 실패할 때(새 배포 뒤 열어 둔 탭이 옛 봇 파일에서 404 등) 그 함수로
 * 화면 스레드에서 이어서 셈한다. 답을 기다리는 화면(문제 받는 수)이 영영 멈추지 않게 한다(LocalMatch와 같은 방식)
 */
export async function adviseWith<ActionT>(
  key: BotKey,
  view: unknown,
  seed: number,
  fallback?: () => ActionT,
): Promise<ActionT> {
  try {
    return (await thinkWith<ActionT>(key, view, { seed })).action;
  } catch (err) {
    if (!fallback || isAbort(err)) throw err;
    console.error("컴퓨터 계산 실패, 화면 스레드에서 이어서 셈한다", err);
    return fallback();
  }
}

/**
 * LocalMatch·HostRoom에 넘길 워커 계산(`runBot`). 워커가 없는 곳(vitest node, 오래된 브라우저)은
 * `undefined`를 돌려줘 지금처럼 같은 스레드에서 바로 셈한다
 */
export function workerBot<View, ActionT>(
  key: BotKey,
): BotRunner<View, ActionT> | undefined {
  if (typeof Worker === "undefined") return undefined;
  return (view, rng, signal) => thinkWith<ActionT>(key, view, rng, signal);
}

/**
 * LocalMatch·HostRoom 옵션에 펼쳐 넣는 모양(`...workerBotOption(key)`). 워커가 없으면 빈 객체라 같은 스레드에서 셈한다.
 * 화면은 무엇이든 받고 행동은 받는 게임 것으로 두어(`unknown`·`never`) 어느 게임 옵션에도 맞는다.
 * 화면·행동 모양은 등록부의 봇이 그 게임 것으로 정한다
 */
export function workerBotOption(key: BotKey): {
  runBot?: BotRunner<unknown, never>;
} {
  const runBot = workerBot<unknown, never>(key);
  return runBot ? { runBot } : {};
}
