import { useSyncExternalStore } from "react";

import { GAME_NS, getServices } from "../services";
import {
  type CheckOptions,
  checkPracticeLedger,
  checkServerLedger,
  type LedgerCheckResult,
  SERVER_API,
} from "./check";

/** 서버 주소가 있으면 서버 장부, 없으면 이 기기의 연습 장부를 검사한다 */
export async function runCheck(
  options: Pick<CheckOptions, "powSample" | "onRound"> = {},
): Promise<LedgerCheckResult> {
  if (SERVER_API) return checkServerLedger(options);
  const practice = getServices(GAME_NS).practice;
  if (!practice) throw new Error("연습 장부가 없습니다");
  return checkPracticeLedger(practice);
}

export interface LedgerRun {
  running: boolean;
  /** 지금까지 따라간 회차. 장부를 받는 동안과 끝난 뒤에는 없다 */
  progress: { done: number; total: number } | null;
  result: LedgerCheckResult | null;
  error: string | null;
}

const IDLE: LedgerRun = {
  running: false,
  progress: null,
  result: null,
  error: null,
};

/** 검사는 오래 걸려, 다른 화면에 다녀와도 이어서 보이게 화면 밖에 둔다 */
let run = IDLE;
const listeners = new Set<() => void>();

function set(next: LedgerRun) {
  run = next;
  for (const listener of listeners) listener();
}

export async function startLedgerRun(): Promise<void> {
  if (run.running) return;
  // 앞 결과를 남겨 두면 도중에 실패했을 때 이번 결과처럼 보인다
  set({ ...IDLE, running: true });
  try {
    const result = await runCheck({
      onRound: (done, total) => set({ ...run, progress: { done, total } }),
    });
    set({ ...IDLE, result });
  } catch (err) {
    set({ ...IDLE, error: err instanceof Error ? err.message : String(err) });
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useLedgerRun = (): LedgerRun =>
  useSyncExternalStore(
    subscribe,
    () => run,
    () => IDLE,
  );
