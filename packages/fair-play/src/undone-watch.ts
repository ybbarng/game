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
  /** 새로 이어진 방장이 누른 때만 다르게 다시 말한 적이 있다(`UndoneWatch.retimed`) */
  retimed?: true;
  /** 원카드: 내가 낸 카드의 판 자리(`OnecardDeck.discarded`) */
  discarded?: number[];
}

/**
 * 방장이 다시 이어진 뒤의 걸음이나 요청이 이 기기가 전에 들은 것과 다르면, 누구 탓인지 모르는 채로 판을 멈춘다. 그 뒤로 이
 * 기기는 열쇠도 답도 내지 않는다. 걸음과 요청만 보고, 남은 시간처럼 때만 다른 것은 보지 않는다. 끊긴 적 없는 연결에서(내가
 * 새로고침한 것은 빼고) 방장이 자기가 알린 걸음을 바꿨으면(`HeardSteps.rewritten`) 방장을 짚으며 멈춘다
 */
export class UndoneWatch {
  /** 방장이 한 말(`whole`), 누른 때를 맞춘 말, 그때의 방장 연결 */
  private readonly said = new Map<
    string,
    { text: string; whole: string; host: string | null }
  >();
  private timeChanged: boolean;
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
    this.timeChanged = options.heard?.retimed === true;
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
      ...(this.timeChanged ? { retimed: true as const } : {}),
    };
  }

  /** 새로고침 전에 들은 말을 되살린다 */
  remember(key: string, value: unknown, host: string | null): void {
    const text = JSON.stringify(value);
    this.said.set(key, { text, whole: text, host });
  }

  /** 다시 들은 걸음이 전과 다르면 멈춘다 */
  checkSteps(): void {
    const { steps } = this.options;
    if (steps.same) return;
    this.stop(
      steps.rewritten ? { seat: 0, reason: HOST_CHANGED_STEPS } : undefined,
    );
  }

  /**
   * 방장이 `key`를 이렇게 말했다. 새 연결의 방장이나 새로고침하기 전의 방장이 다르게 말했으면 멈추고 true. `untimed`는 말에서
   * 누른 때에 따라 달라지는 칸을 같은 값으로 맞춘 것이다. 새로 이어진 방장이 누른 때만 다르게 말했으면 멈추지 않고
   * `retimed`에 남긴다
   */
  differs(key: string, value: unknown, untimed: unknown = value): boolean {
    const relinked = this.relinkedSince(key);
    const [whole, text] = [JSON.stringify(value), JSON.stringify(untimed)];
    const before = this.said.get(key);
    const printed = this.prints.get(key);
    // 누른 때를 따로 남기지 않은 탭의 지문은 들은 말 그대로의 것이다
    const timed = this.prints.get(timedKey(key)) ?? printed;
    const same = before
      ? before.whole === whole
      : timed === undefined || timed === textPrint(whole);
    const sameButTime = before
      ? before.text === text
      : same || printed === textPrint(text);
    this.said.set(key, {
      text,
      whole,
      host: this.options.hostLink?.() ?? null,
    });
    if (printed === undefined) {
      this.prints.set(key, textPrint(text));
      if (whole !== text) this.prints.set(timedKey(key), textPrint(whole));
    }
    // 끊기지 않은 방장이 바꿔 말한 것은 게임 끝에 기록과 견줘 짚는다
    const changed = relinked ? !sameButTime : !before && !same;
    if (changed) this.stop();
    else if (relinked && !same) this.timeChanged = true;
    return changed;
  }

  /** 새로 이어진 방장이 같은 말을 누른 때만 다르게 다시 말한 적이 있다. 새로고침해도 남는다 */
  get retimed(): boolean {
    return this.timeChanged;
  }

  /** `key`를 말한 적 있는 방장이 그 뒤 새로 이어졌나. `differs`가 이 말을 듣기 전에 묻는다 */
  relinkedSince(key: string): boolean {
    const { heard, hostLink } = this.options;
    const host = hostLink?.() ?? null;
    const before = this.said.get(key);
    if (before) return hostChanged(before.host, host);
    return this.prints.has(key) && hostChanged(heard?.host, host);
  }

  stop(incident: Incident = { seat: null, reason: UNDONE_DIFFERS }): void {
    this.options.device.seal();
    this.options.incident(incident);
  }
}

/** 누른 때까지 든 말의 지문을 남기는 이름 */
const timedKey = (key: string) => `${key}:timed`;

/** 이 판을 끝내는 걸음의 약속 */
export const endKey = (round: number) => `end:${round}`;
/** 더미 자리 하나를 누구에게 어느 걸음에 여는지 */
export const deckKey = (deal: number, slot: number) => `deck:${deal}:${slot}`;
/** 기록 `at`번째 걸음에 쓴다는 물음 */
export const askKey = (deal: number, at: number) => `ask:${deal}:${at}`;
