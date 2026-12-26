import type { Action, GameEvent, PlayerView } from "@game/mighty-engine";

/** 엔진이 한 번 진행할 때마다 화면에 넘기는 것. 기본은 마이티, 하트는 하트 타입으로 쓴다 */
export interface Snapshot<View = PlayerView, Event = GameEvent> {
  view: View;
  events: Event[];
}

/**
 * 엔진이 아닌 까닭의 거절. 참가자는 이 까닭이 없는 거절을 「엔진이 거절했다」는 말로 보고 게임 끝에 다시 계산해 본다
 * (`net/rejection.ts`). 까닭을 더하면 예전 판 참가자는 그것도 엔진 거절로 보니, 정직한 방장이 짚일 수 있다
 * - `busy`: 그 자리의 앞 행동을 준비하는 중. 정직한 방장이 참가자에게 이 까닭을 댈 일은 없다(결과가 오기 전에는 다음
 *   행동을 보내지 않는다)
 * - `stopped`: 대국을 멈췄거나 끝냈다
 * - `resuming`: 새로고침한 방장이 판을 아직 이어 가지 못했다
 * - `keys`: 카드 열쇠를 기다렸지만 오지 않았다(`KEY_WAIT_MS`)
 */
export type RejectWhy = "busy" | "stopped" | "resuming" | "keys";

export type SubmitResult =
  | { ok: true }
  | { ok: false; error: string; why?: RejectWhy };

/** 읽을 수 없거나 참가자가 보낼 수 없는 행동의 거절 */
export const UNREADABLE_ACTION = "할 수 없는 행동이에요.";

/**
 * 화면이 아는 유일한 대국 창구. 누가 엔진을 돌리는지(브라우저, 방장 기기)는 모른다.
 * 혼자 할 때와 방장은 LocalMatch, 참가자는 RemoteMatch다.
 */
export interface MatchHost<
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
> {
  /** 이 화면의 자리 */
  readonly seat: number;
  current(): View;
  submit(action: ActionT): SubmitResult;
  /** 새로 뜬 화면이 처음 보일 것. 카드를 여는 중이라 최신 화면을 보일 수 없으면 마지막에 보인 화면이다. 없으면 `current` */
  showing?(): View;
  /** 이 화면에서 했지만 그 결과가 아직 화면에 나오지 않은 행동(고른 카드 그대로). 새로고침해도 남는다. 없으면 null */
  sending?(): ActionT | null;
  /** 진행될 때마다 순서대로 받는다. 돌려준 함수로 그만 받는다 */
  subscribe(listener: (snapshot: Snapshot<View, Event>) => void): () => void;
}
