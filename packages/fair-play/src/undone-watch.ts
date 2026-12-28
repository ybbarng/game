import type { Incident } from "./coordinator";
import type { FairDevice } from "./device";
import type { HeardSteps } from "./heard-steps";
import {
  HOST_CHANGED_STEPS,
  hostChanged,
  type KeyRelease,
  UNDONE_DIFFERS,
} from "./key-release";

/**
 * 방장이 다시 이어진 뒤의 걸음이나 요청이 이 기기가 전에 들은 것과 다르면, 누구 탓인지 모르는 채로 판을 멈춘다. 그 뒤로 이
 * 기기는 열쇠도 답도 내지 않는다. 걸음과 요청만 보고, 남은 시간처럼 때만 다른 것은 보지 않는다. 끊긴 적 없는 연결에서 방장이
 * 자기가 알린 걸음을 바꿨으면(`HeardSteps.rewritten`) 방장을 짚으며 멈춘다
 */
export class UndoneWatch {
  /** 방장이 한 말과 그때의 방장 연결 */
  private readonly said = new Map<
    string,
    { text: string; host: string | null }
  >();

  constructor(
    private readonly options: {
      steps: HeardSteps;
      device: FairDevice;
      incident: (incident: Incident) => void;
      /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
      hostLink: (() => string | null) | undefined;
      /** 새로고침 전에 받은 판 끝 약속 */
      released?: readonly KeyRelease[] | undefined;
    },
  ) {
    for (const { round, end, host } of options.released ?? [])
      if (end) this.remember(endKey(round), end, host ?? null);
  }

  /** 새로고침 전에 들은 말을 되살린다 */
  remember(key: string, value: unknown, host: string | null): void {
    this.said.set(key, { text: JSON.stringify(value), host });
  }

  /** 다시 들은 걸음이 전과 다르면 멈춘다 */
  checkSteps(): void {
    const { steps } = this.options;
    if (steps.same) return;
    this.stop(
      steps.rewritten ? { seat: 0, reason: HOST_CHANGED_STEPS } : undefined,
    );
  }

  /** 방장이 `key`를 이렇게 말했다. 새 연결의 방장이 전과 다르게 말했으면 멈추고 true */
  differs(key: string, value: unknown): boolean {
    const host = this.options.hostLink?.() ?? null;
    const before = this.said.get(key);
    this.remember(key, value, host);
    if (!before || !hostChanged(before.host, host)) return false;
    if (before.text === JSON.stringify(value)) return false;
    this.stop();
    return true;
  }

  stop(incident: Incident = { seat: null, reason: UNDONE_DIFFERS }): void {
    this.options.device.seal();
    this.options.incident(incident);
  }
}

/** 이 판을 끝내는 걸음의 약속 */
export const endKey = (round: number) => `end:${round}`;
/** 더미 자리 하나를 누구에게 어느 걸음에 여는지 */
export const deckKey = (deal: number, slot: number) => `deck:${deal}:${slot}`;
/** 기록 `at`번째 걸음에 쓴다는 물음 */
export const askKey = (deal: number, at: number) => `ask:${deal}:${at}`;
