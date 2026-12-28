import type { FairMessage } from "./protocol";

/** 진행을 만들 때까지 모아 두는 멘탈 포커 메시지. `relayed`면 방장이 다시 보낸 지난 메시지다 */
export interface HeldFair {
  message: FairMessage;
  from: number;
  relayed: boolean;
}

/**
 * 한 사람에게서 직접 받아 모아 두는 수와 글자 수. 가장 많이 보내는 일곱 명 마이티의 방장이 한 판에 115개, 40만 7천 자를
 * 보내고, 진행을 만들기 전에는 지금 판과 다음 판 것만 온다
 */
export const HELD_FAIR = 500;
export const HELD_FAIR_CHARS = 2_000_000;

/** 진행을 만들기 전에 온 멘탈 포커 메시지. 온 차례대로 꺼낸다 */
export class HeldFairs {
  private items: HeldFair[] = [];
  /** 보낸 사람 → 직접 받은 수와 글자 수 */
  private readonly direct = new Map<number, { count: number; chars: number }>();
  /** 방장이 다시 보낸 것의 수 */
  private relayed = 0;

  /** `relayedMost`는 방장이 다시 보낸 것을 모아 두는 수 */
  constructor(private readonly relayedMost = Number.POSITIVE_INFINITY) {}

  /** 보낸 사람의 몫이 넘치면 새로 온 것을 받지 않는다. 다른 사람의 것은 그대로 받는다 */
  add(item: HeldFair): void {
    if (item.relayed) {
      if (this.relayed >= this.relayedMost) return;
      this.relayed += 1;
    } else {
      const sent = this.direct.get(item.from) ?? { count: 0, chars: 0 };
      const chars = sent.chars + JSON.stringify(item.message).length;
      if (sent.count >= HELD_FAIR || chars > HELD_FAIR_CHARS) return;
      this.direct.set(item.from, { count: sent.count + 1, chars });
    }
    this.items.push(item);
  }

  /** 이 사람의 것을 버린다. 새로고침한 방장은 제가 아는 것을 처음부터 다시 보낸다 */
  forget(from: number): void {
    for (const item of this.take()) if (item.from !== from) this.add(item);
  }

  /** 모두 꺼내고 비운다 */
  take(): HeldFair[] {
    const { items } = this;
    this.items = [];
    this.direct.clear();
    this.relayed = 0;
    return items;
  }
}
