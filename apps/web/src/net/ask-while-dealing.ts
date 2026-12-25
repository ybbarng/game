import { type Clock, KEY_ASK_MS } from "@game/fair-play";

/**
 * 카드를 섞고 나누는 일이 오래 끝나지 않으면 방장에게 놓친 것을 다시 청한다(`ask`). 다른 참가자가 보낸 것이 닿지 않았어도
 * 방장은 받아 두었을 수 있다. 느린 기기가 아직 섞는 중일 수도 있어 누구를 기다리는지는 알리지 않고, 청하는 사이를 두 배씩
 * 늘린다
 */
export class AskWhileDealing {
  private cancel: (() => void) | null = null;

  constructor(
    private readonly clock: Clock,
    private readonly ask: () => void,
  ) {}

  /** 섞고 나누는 중인지가 바뀌었다 */
  dealing(busy: boolean): void {
    if (!busy) this.stop();
    else if (!this.cancel) this.wait(KEY_ASK_MS);
  }

  stop(): void {
    this.cancel?.();
    this.cancel = null;
  }

  private wait(ms: number): void {
    this.cancel = this.clock.after(ms, () => {
      this.wait(ms * 2);
      this.ask();
    });
  }
}
