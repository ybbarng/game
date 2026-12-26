/**
 * 모두에게 보낸 멘탈 포커 메시지 가운데 다른 참가자가 받지 못했을 수 있는 것을 자리마다 적어 둔다. 참가자끼리는 짝마다 따로
 * 이어져, 새로고침한 사람은 방장과 먼저 이어지고 다른 참가자와는 늦게 이어질 수 있다. 앞 판의 섞기 증명도 남긴다: 방장도
 * 다시 보내지 않아, 빠지면 받은 사람이 그 판의 섞기를 끝까지 확인하지 못한다.
 *
 * 탭에는 남기지 않는다. 새로고침하면 기기가 탭에 남긴 것으로 다시 보낸다: 섞은 덱은 마지막 것(`PartySnapshot.chain`), 낸 카드는
 * 이미 공개한 자리(`PartySnapshot.revealed`), 처음 나눌 때 남에게 간 자리는 자리 주인을 보고 다시 만든다. 하트에서 내가 받았다가
 * 넘긴 자리는 뺀다. 앞 판의 섞기 증명은 다시 만들지 못한다
 */
import type { Clock } from "@game/fair-play";

import type { FairMessage } from "./protocol";

/** 참가자 한 명에게 나중에 보내려고 남기는 메시지 수. 그 사람 없이는 게임이 곧 멈춰 이만큼 쌓이지 않는다 */
export const MISSED_FAIR = 200;
/** 연결이 끊긴 것을 알아채기까지 넉넉히 잡은 시간 */
export const UNNOTICED_MS = 30_000;

export class MissedFair {
  private readonly bySeat = new Map<number, FairMessage[]>();
  /** 막 보낸 것. 끊긴 것을 알아채면 그 사람이 받지 못한 것으로 본다 */
  private lately: { message: FairMessage; at: number }[] = [];

  constructor(private readonly clock: Clock) {}

  /** 모두에게 보낸다. `away`는 지금 나와 이어져 있지 않은 자리 */
  sent(message: FairMessage, away: readonly number[]): void {
    this.lately = [...this.recent(), { message, at: this.clock.now() }];
    for (const seat of away) this.add(seat, [message]);
  }

  /** 이 자리와의 연결이 끊겼거나 바뀌었다. 막 보낸 것도 닿지 않았을 수 있다 */
  unlinked(seat: number): void {
    this.add(
      seat,
      this.recent().map((s) => s.message),
    );
  }

  /** 이 자리가 받지 못했다 */
  add(seat: number, messages: readonly FairMessage[]): void {
    const all = new Set([...(this.bySeat.get(seat) ?? []), ...messages]);
    if (all.size > 0) this.bySeat.set(seat, [...all].slice(-MISSED_FAIR));
  }

  /** 이 자리에 다시 보낼 것을 꺼낸다 */
  take(seat: number): FairMessage[] {
    const messages = this.bySeat.get(seat) ?? [];
    this.bySeat.delete(seat);
    return messages;
  }

  /** 새 게임이다 */
  clear(): void {
    this.bySeat.clear();
    this.lately = [];
  }

  private recent() {
    const since = this.clock.now() - UNNOTICED_MS;
    return this.lately.filter((s) => s.at > since);
  }
}
