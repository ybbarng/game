declare function setTimeout(callback: () => void, ms: number): unknown;
declare function clearTimeout(id: unknown): void;
declare const performance: { now(): number };

/**
 * 제한 시간을 재는 시계. 제품은 진짜 시계(`realClock`)를 쓴다.
 * 시험은 `ManualClock`을 넣어, 시험이 시간을 옮길 때만 제한 시간이 지나게 한다.
 * 그러면 기기가 느려도 "늦어서 생기는 일"이 저절로 일어나지 않는다(flaky 시험 막기).
 */
export interface Clock {
  /** 지금 시각(ms) */
  now(): number;
  /**
   * 사람이나 기기가 날짜 시계를 고쳐도 뛰지 않는 시계(ms). 0인 때는 정해져 있지 않아 두 값의 차이만 쓴다. 기기가 잠든
   * 동안 멈출 수 있다. 없으면 `now`를 쓴다
   */
  steady?(): number;
  /** `ms` 뒤에 `fn`을 부른다. 끄는 함수를 돌려준다 */
  after(ms: number, fn: () => void): () => void;
}

/**
 * 방장이 카드 열쇠를 기다리는 시간. 이만큼 기다린 뒤에만 「열쇠가 오지 않았다」며 행동을 거절하므로(`why: "keys"`),
 * 참가자는 그보다 훨씬 일찍 온 거절을 거짓으로 본다
 */
export const KEY_WAIT_MS = 15_000;

/** 열쇠가 오지 않는지 이만큼마다 보고, 오지 않으면 놓친 것을 방장에게 다시 청한다 */
export const KEY_ASK_MS = 5_000;

/** 카드 열쇠를 `KEY_WAIT_MS`만큼 기다렸지만 오지 않아 행동을 거절한다. 엔진이 거절한 것이 아니다 */
export function keysLate(error = "카드가 열리지 않았어요."): {
  ok: false;
  error: string;
  why: "keys";
} {
  return { ok: false, error, why: "keys" };
}

const OUT_OF_TURN = "지금은 이 자리의 차례가 아니에요.";

/**
 * 카드를 여는 행동은 그 사람 차례일 때만 준비한다. 차례가 아니면 카드를 열지 않고 엔진의 거절 글을 돌려준다
 * (`step`: 엔진을 한 걸음 돌려 본다). 엔진이 거절하지 않아도 거절한다
 */
export function outOfTurn(
  step: () => { ok: true } | { ok: false; error: string },
): { ok: false; error: string } {
  try {
    const dry = step();
    return { ok: false, error: dry.ok ? OUT_OF_TURN : dry.error };
  } catch {
    return { ok: false, error: OUT_OF_TURN };
  }
}

export const realClock: Clock = {
  now: () => Date.now(),
  steady: () => performance.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

/** 시험용 시계: `advance`로 옮길 때만 흐른다 */
export class ManualClock implements Clock {
  private time = 0;
  private nextId = 0;
  private timers = new Map<number, { at: number; fn: () => void }>();

  now(): number {
    return this.time;
  }

  after(ms: number, fn: () => void): () => void {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + ms, fn });
    return () => this.timers.delete(id);
  }

  /** 시간을 옮기며 그 사이에 닿은 일을 시각 순서대로 부른다(부른 일이 새로 건 일도) */
  advance(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      let due: [number, { at: number; fn: () => void }] | null = null;
      for (const entry of this.timers)
        if (entry[1].at <= end && (!due || entry[1].at < due[1].at))
          due = entry;
      if (!due) break;
      this.timers.delete(due[0]);
      this.time = Math.max(this.time, due[1].at);
      due[1].fn();
    }
    this.time = end;
  }

  /**
   * 가장 먼저 닿을 일의 시각까지만 옮겨 그 시각의 일을 부른다. 걸린 일이 없으면 옮기지 않고 false.
   * 기다림 사이에 기기가 할 일(계산)을 마치게 하려고 쓴다: 한 번에 크게 옮기면 실제로는 계산이 끝난 뒤에 올
   * 기다림까지 계산 전에 다 지나 버린다
   */
  advanceToNext(): boolean {
    let at = Number.POSITIVE_INFINITY;
    for (const timer of this.timers.values()) at = Math.min(at, timer.at);
    if (at === Number.POSITIVE_INFINITY) return false;
    this.advance(Math.max(0, at - this.time));
    return true;
  }

  /** 걸려 있는 일의 수 */
  pending(): number {
    return this.timers.size;
  }
}
