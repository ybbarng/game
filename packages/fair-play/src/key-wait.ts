import { type Clock, KEY_ASK_MS } from "./clock";
import type { FairDevice } from "./device";

type KeyWaitListener = (
  devices: number[],
  oldHost: boolean,
  passUnkept: boolean,
) => void;

/** 놓친 열쇠를 방장에게 다시 청하는 횟수 */
const ASKS = 3;

/**
 * 낸 카드를 열쇠로 확인하지 못해 기다리는 기기. `players`는 확인하지 못한 카드를 낸 기기다. 낸 카드가 다 확인됐는데도
 * 모자라면 방장이 알려 주지 않은 카드가 있다
 */
export function lackingPlays(
  device: FairDevice,
  deal: number,
  players: readonly number[],
): number[] {
  const others = device.lackingShown(deal);
  if (others.length > 0) return others;
  return players.length > 0 ? [...new Set(players)].sort() : [0];
}

/**
 * 다른 기기의 카드 열쇠가 덜 와 판이 멈췄을 때. 참가자는 놓친 것을 방장에게 몇 번 다시 청하고(`ask`), 그래도 오지 않으면
 * 누구의 열쇠를 기다리는지 알린다. 열쇠를 다시 청할 곳이 없는 방장은 바로 다음 확인 때 알린다. 기다린다고 열쇠를 내지는
 * 않는다
 */
export class KeyWait {
  private stop: (() => void) | null = null;
  private shown = "";
  private oldHost = false;
  private passUnkept = false;
  private readonly listeners = new Set<KeyWaitListener>();

  constructor(
    private readonly options: {
      clock: Clock;
      /** 판이 기다리는 기기. 기다리지 않으면 비었다 */
      missing: () => number[];
      ask?: (() => void) | undefined;
      /** 누구를 기다리는지 아직 모르나. 그동안은 세던 것을 그대로 둔다 */
      unsure?: () => boolean;
    },
  ) {}

  /**
   * 기다리는 기기가 바뀔 때마다 부른다. 기다림이 끝나면 빈 목록. `oldHost`면 방장이 예전 화면이라 새로고침해야 이어진다.
   * `passUnkept`면 내가 넘길 카드를 건네지 못한다. 듣기 전에 멈췄으면 바로 부른다
   */
  onChange(listener: KeyWaitListener): () => void {
    this.listeners.add(listener);
    if (this.devices.length > 0 || this.oldHost || this.passUnkept)
      listener(this.devices, this.oldHost, this.passUnkept);
    return () => this.listeners.delete(listener);
  }

  /** 하트: 고른 카드를 탭에 남기지 못한 채 새로고침해, 넘길 카드를 건네지 못하나 */
  stuckOnPass(stuck: boolean): void {
    if (stuck === this.passUnkept) return;
    this.passUnkept = stuck;
    this.tell();
  }

  /** 예전 화면의 방장이라 판을 끝낼 수 없나(`EndRequests`) */
  stuckOnOldHost(stuck: boolean): void {
    if (stuck === this.oldHost) return;
    this.oldHost = stuck;
    this.tell();
  }

  /** 화면이나 열쇠를 받았다 */
  check(): void {
    if (this.options.unsure?.()) return;
    const waiting = this.options.missing().length > 0;
    if (!waiting) {
      this.stop?.();
      this.stop = null;
      this.show([]);
    } else if (this.shown) this.show(this.options.missing());
    else if (!this.stop) this.wait(this.options.ask ? ASKS : 0);
  }

  private wait(asks: number): void {
    this.stop = this.options.clock.after(KEY_ASK_MS, () => {
      this.stop = null;
      if (this.options.unsure?.()) {
        this.wait(asks);
        return;
      }
      const missing = this.options.missing();
      if (missing.length === 0) return;
      if (asks === 0) this.show(missing);
      else {
        this.wait(asks - 1);
        this.options.ask?.();
      }
    });
  }

  private show(devices: number[]): void {
    const key = devices.join();
    if (key === this.shown) return;
    this.shown = key;
    this.devices = devices;
    this.tell();
  }

  private devices: number[] = [];

  private tell(): void {
    for (const l of this.listeners)
      l(this.devices, this.oldHost, this.passUnkept);
  }
}
