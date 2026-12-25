import type { Clock } from "@game/fair-play";

/**
 * 보내던 메시지가 이만큼 조금도 나아가지 않으면 포기하고 다음 것을 보낸다. trystero도 스스로 그만둔다: 큰 메시지의
 * 승낙이 120초 동안 없거나(`transferTimeoutMs`), 채널 버퍼가 10초 동안 빠지지 않으면(`backpressureWaitTimeoutMs`)
 * 실패로 끝난다. 둘보다 길게 둬, 그것마저 끝나지 않을 때 줄이 영영 막히지 않게 하는 안전장치로만 쓴다
 */
export const SEND_STALL_MS = 130_000;

/** 보내지 못한 한 통 */
export interface SendFailure {
  peerId: string;
  lane: string;
  /** 이 메시지를 보내 본 횟수(1부터) */
  tries: number;
  data: string;
}

export interface SendQueueOptions {
  clock: Clock;
  /** 한 통을 보낸다. 다 보냈으면(내 손을 떠났으면) 풀리고, 보내지 못하면 거절된다 */
  deliver(
    data: string,
    peerId: string,
    options: { signal: AbortSignal; onProgress: () => void },
  ): Promise<void>;
  /**
   * 한 통을 보내지 못했다. `"again"`을 돌려주면 그것부터 다시 보낸다. 여기서 `drop`을 부르면 그 상대의 남은 것도
   * 버리고, 둘 다 아니면 다음 것을 보낸다
   */
  onFail?(failure: SendFailure): "again" | undefined;
}

/** 보낼 글이거나, 앞의 것을 다 보냈을 때 부를 함수 */
type Item = string | (() => void);

interface Lane {
  waiting: Item[];
  /** 줄을 비우는 중이다. 세워 둔 함수가 또 보내도 줄 하나를 둘이 비우지 않는다 */
  running: boolean;
  /** 지금 보내는 것을 그만둔다 */
  stop: (() => void) | null;
}

/**
 * 상대마다 줄을 세워 앞 메시지를 다 보낸 뒤 다음 것을 보낸다. 상대끼리는 서로 기다리지 않는다. 같은 상대라도
 * `lane`이 다르면 따로 줄을 선다
 */
export class SendQueue {
  private readonly peers = new Map<string, Map<string, Lane>>();

  constructor(private readonly options: SendQueueOptions) {}

  /** 줄이 비어 있으면 부른 그 자리에서 보낸다. 함수를 세우면 앞의 것을 다 보냈을 때 부른다(줄을 버리면 부르지 않는다) */
  push(peerId: string, lane: string, item: Item): void {
    const lanes = this.peers.get(peerId) ?? new Map<string, Lane>();
    this.peers.set(peerId, lanes);
    const line = lanes.get(lane) ?? { waiting: [], running: false, stop: null };
    lanes.set(lane, line);
    line.waiting.push(item);
    if (!line.running) void this.run(peerId, lane, line);
  }

  /** 떠난 상대의 줄을 버린다. 같은 상대가 다시 오면 새 줄에서 시작한다 */
  drop(peerId: string): void {
    const lanes = this.peers.get(peerId);
    this.peers.delete(peerId);
    for (const line of lanes?.values() ?? []) {
      line.waiting.length = 0;
      line.stop?.();
    }
  }

  /**
   * 방을 떠나기 직전: 남은 것을 기다리지 않고 차례대로 모두 보내기 시작한다. 작은 메시지는 바로 나가지만, 승낙을 받아야
   * 하는 큰 메시지는 다 보내기 전에 연결이 닫혀 닿지 못할 수 있다
   */
  flush(): void {
    for (const [peerId, lanes] of this.peers)
      for (const line of lanes.values())
        for (const item of line.waiting.splice(0))
          if (typeof item === "string")
            void this.deliver(peerId, item, () => {});
  }

  private async run(peerId: string, lane: string, line: Lane): Promise<void> {
    line.running = true;
    let tries = 0;
    for (;;) {
      const item = line.waiting.shift();
      if (item === undefined) break;
      if (typeof item !== "string") {
        item();
        continue;
      }
      tries++;
      const sent = await this.deliver(peerId, item, (stop) => {
        line.stop = stop;
      });
      // 떠난 상대의 버린 줄에서 끝난 것은 실패로 알리지 않는다
      const current = this.peers.get(peerId)?.get(lane) === line;
      if (
        !sent &&
        current &&
        this.options.onFail?.({ peerId, lane, tries, data: item }) === "again"
      )
        line.waiting.unshift(item);
      else tries = 0;
    }
    line.stop = null;
    line.running = false;
  }

  /** 다 보냈으면 true로, 보내지 못했거나 나아가지 않아 포기하면 false로 풀린다 */
  private deliver(
    peerId: string,
    data: string,
    onStart: (stop: () => void) => void,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const controller = new AbortController();
      const { clock } = this.options;
      let cancel = () => {};
      const finish = (sent: boolean) => {
        cancel();
        resolve(sent);
      };
      const stop = () => {
        finish(false);
        controller.abort();
      };
      const watch = () => {
        cancel();
        cancel = clock.after(SEND_STALL_MS, stop);
      };
      watch();
      onStart(stop);
      this.options
        .deliver(data, peerId, {
          signal: controller.signal,
          onProgress: watch,
        })
        .then(
          () => finish(true),
          () => finish(false),
        );
    });
  }
}
