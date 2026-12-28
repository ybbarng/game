import type { Incident } from "./coordinator";
import type { FairDevice } from "./device";
import type { HeardSteps } from "./heard-steps";
import {
  HOST_CHANGED_STEPS,
  hostChanged,
  type KeyRelease,
  UNDONE_DIFFERS,
} from "./key-release";
import { textPrint } from "./text-print";

/**
 * 새로고침에 대비해 탭에 남기는, 방장에게 들은 것. 걸음과 말은 지문만 남긴다. 내 열쇠를 내게 한 말은 이것을 남긴 뒤에만
 * 따르고, 돌아와 다르게 들으면 멈춘다
 */
export interface KeptHeard {
  /** 들은 걸음(`HeardSteps.printed`) */
  steps: string;
  /** 그 걸음을 모두 알린 방장 연결 하나. 도중에 끊겼거나 모르면 null */
  host: string | null;
  /** 더미 카드의 주인처럼 걸음 밖에서 들은 말과 그 지문 */
  said: [key: string, print: string][];
  /** 원카드: 내가 낸 카드의 판 자리(`OnecardDeck.discarded`) */
  discarded?: number[];
}

/**
 * 방장이 다시 이어진 뒤의 걸음이나 요청이 이 기기가 전에 들은 것과 다르면, 누구 탓인지 모르는 채로 판을 멈춘다. 그 뒤로 이
 * 기기는 열쇠도 답도 내지 않는다. 걸음과 요청만 보고, 남은 시간처럼 때만 다른 것은 보지 않는다. 끊긴 적 없는 연결에서(내가
 * 새로고침한 것은 빼고) 방장이 자기가 알린 걸음을 바꿨으면(`HeardSteps.rewritten`) 방장을 짚으며 멈춘다
 */
export class UndoneWatch {
  /** 방장이 한 말과 그때의 방장 연결 */
  private readonly said = new Map<
    string,
    { text: string; host: string | null }
  >();
  /** `differs`로 들은 말의 지문. 새로고침하기 전에 들은 것은 이것만 안다 */
  private readonly prints: Map<string, string>;

  constructor(
    private readonly options: {
      steps: HeardSteps;
      device: FairDevice;
      incident: (incident: Incident) => void;
      /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
      hostLink: (() => string | null) | undefined;
      /** 새로고침 전에 받은 판 끝 약속 */
      released?: readonly KeyRelease[] | undefined;
      /** 새로고침 전에 들은 것(`kept`) */
      heard?: KeptHeard | undefined;
    },
  ) {
    this.prints = new Map(options.heard?.said);
    if (options.heard) {
      const { steps, host } = options.heard;
      const now = options.hostLink?.() ?? null;
      options.steps.restore(steps, now !== null && !hostChanged(host, now));
    }
    for (const { round, end, host } of options.released ?? [])
      if (end) this.remember(endKey(round), end, host ?? null);
  }

  /** 탭에 남길 것 */
  get kept(): KeptHeard {
    const { steps, hostLink } = this.options;
    return {
      steps: steps.printed,
      host: steps.fromOneLink ? (hostLink?.() ?? null) : null,
      said: [...this.prints],
    };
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

  /** 방장이 `key`를 이렇게 말했다. 새 연결의 방장이나 새로고침하기 전의 방장이 다르게 말했으면 멈추고 true */
  differs(key: string, value: unknown): boolean {
    const host = this.options.hostLink?.() ?? null;
    const text = JSON.stringify(value);
    const before = this.said.get(key);
    const print = textPrint(text);
    const printed = this.prints.get(key);
    this.remember(key, value, host);
    this.prints.set(key, printed ?? print);
    const changed = before
      ? hostChanged(before.host, host) && before.text !== text
      : printed !== undefined && printed !== print;
    if (changed) this.stop();
    return changed;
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
