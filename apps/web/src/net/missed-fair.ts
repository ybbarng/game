/**
 * 모두에게 보낸 멘탈 포커 메시지 가운데 다른 참가자가 받지 못했을 수 있는 것을 자리마다 적어 둔다. 참가자끼리는 짝마다 따로
 * 이어져, 새로고침한 사람은 방장과 먼저 이어지고 다른 참가자와는 늦게 이어질 수 있다
 */
import type { Clock } from "@game/fair-play";

import type { FairMessage } from "./protocol";

/** 참가자 한 명에게 나중에 보내려고 남기는 메시지 수. 그 사람 없이는 게임이 곧 멈춰 이만큼 쌓이지 않는다 */
export const MISSED_FAIR = 200;
/** 연결이 끊긴 것을 알아채기까지 넉넉히 잡은 시간 */
export const UNNOTICED_MS = 30_000;
/** 탭이 닫히던 순간 다른 참가자에게 닿지 못했을 수 있는 메시지 수 */
export const CLOSING_FAIR = 8;

/** 지난 판의 섞기 증명을 뺀다. 한 통이 수십 KB이고, 그 판이 지나면 다시 보내지 않아도 게임이 이어진다 */
function withoutOldProofs(messages: readonly FairMessage[]): FairMessage[] {
  const latest = Math.max(
    ...messages.map((m) => (m.k === "sproof" ? m.deal : 0)),
  );
  return messages.filter((m) => m.k !== "sproof" || m.deal === latest);
}

/** 탭에 따로 남기지 않는 큰 것인가. 섞은 덱은 기기가 남겨 다시 보내고(`lastChain`), 섞기 증명은 없어도 게임이 이어진다 */
export const isLargeFair = ({ k }: FairMessage): boolean =>
  k === "chain" || k === "sproof";

export class MissedFair {
  private readonly bySeat = new Map<number, FairMessage[]>();
  /** 막 보낸 것. 끊긴 것을 알아채면 그 사람이 받지 못한 것으로 본다 */
  private lately: { message: FairMessage; at: number }[] = [];

  constructor(private readonly clock: Clock) {}

  /** 모두에게 보낸다. `away`는 지금 나와 이어져 있지 않은 자리 */
  sent(message: FairMessage, away: readonly number[]): void {
    const lately = [...this.recent(), { message, at: this.clock.now() }];
    const kept = new Set(withoutOldProofs(lately.map((s) => s.message)));
    this.lately = lately.filter((s) => kept.has(s.message));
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
    if (all.size > 0)
      this.bySeat.set(seat, withoutOldProofs([...all]).slice(-MISSED_FAIR));
  }

  /** 이 자리에 다시 보낼 것을 꺼낸다 */
  take(seat: number): FairMessage[] {
    const messages = this.bySeat.get(seat) ?? [];
    this.bySeat.delete(seat);
    return messages;
  }

  /** 새로고침에 대비해 탭에 남길 것. 탭이 닫히던 순간의 것은 방장에게만 닿았을 수 있다 */
  toKeep(): FairMessage[] {
    const small = (messages: FairMessage[]) =>
      messages.filter((m) => !isLargeFair(m));
    const closing = small(this.lately.map((s) => s.message));
    return [
      ...new Set([
        ...small([...this.bySeat.values()].flat()),
        ...closing.slice(-CLOSING_FAIR),
      ]),
    ];
  }

  /** 새로고침 전에 남긴 것을 이어받는다 */
  restore(kept: readonly FairMessage[], seats: readonly number[]): void {
    const at = this.clock.now();
    this.lately = [...kept.map((message) => ({ message, at })), ...this.lately];
    for (const seat of seats) this.add(seat, kept);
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
