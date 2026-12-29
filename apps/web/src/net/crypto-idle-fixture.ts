import type { ManualClock } from "@game/fair-play";

/**
 * 시험: 서명·확인(WebCrypto)은 다른 스레드에서 실제 시간으로 돈다. 시험용 시계만 넘기며 기다리면 느린 기기에서 계산이 끝나기
 * 전에 시간이 다 간다. 도는 계산을 세어, 모두 끝난 뒤에만 시험용 시계를 넘긴다.
 */

const CALLS = [
  "digest",
  "exportKey",
  "generateKey",
  "importKey",
  "sign",
  "verify",
] as const;

/** 이만큼 지나도록 끝난 계산이 하나도 없으면 멈춘 시험으로 본다(실제 시간, ms). 계산은 수천 개가 이어질 수 있다 */
const STUCK_MS = 10_000;

let running = 0;
let lastDone = 0;

const subtle = crypto.subtle as unknown as Record<
  string,
  (...args: unknown[]) => Promise<unknown>
>;
for (const name of CALLS) {
  const call = subtle[name]?.bind(crypto.subtle);
  if (!call) throw new Error(`WebCrypto에 ${name}이 없음`);
  Object.defineProperty(crypto.subtle, name, {
    configurable: true,
    writable: true,
    value: async (...args: unknown[]) => {
      running += 1;
      try {
        return await call(...args);
      } finally {
        running -= 1;
        lastDone = performance.now();
      }
    },
  });
}

/** 도는 계산과, 그 결과를 이어받는 일이 모두 끝날 때까지 기다린다 */
export async function cryptoIdle(): Promise<void> {
  const start = performance.now();
  do {
    if (performance.now() - Math.max(start, lastDone) > STUCK_MS)
      throw new Error("서명·확인 계산이 끝나지 않음");
    await new Promise((r) => setImmediate(r));
  } while (running > 0);
}

/** 조건이 맞을 때까지 시험용 시계를 넘긴다. 서명·확인이 도는 동안에는 시계가 멈춰 있다 */
export async function untilWithCrypto(
  clock: ManualClock,
  done: () => boolean,
  ms: number,
): Promise<void> {
  const end = clock.now() + ms;
  await cryptoIdle();
  while (!done()) {
    if (clock.now() >= end) throw new Error("조건이 맞지 않은 채 시간이 다 감");
    clock.advance(10);
    await cryptoIdle();
  }
}
