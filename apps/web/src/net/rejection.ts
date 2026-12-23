/**
 * 거짓 거절 가리기(docs/13 4절): 방장이 받아들여야 할 내 행동을 거절했는지 게임 끝에 다시 계산해 본다.
 *
 * 참가자는 거절된 행동을 보낼 때의 상황과 함께 남긴다. 방장은 거절에 그 순간의 기록 길이(`at`)와 엔진이 아닌 까닭
 * (`why`)을 싣는다. 까닭이 없으면 「엔진이 거절했다」는 말이니, 그 상태에서 엔진이 받아들이면 거짓이다. `at`과 `why`도
 * 방장의 말이라, 참가자가 아는 사실과 맞지 않으면 그것만으로 거짓이다. 확실하지 않으면 짚지 않는다
 */
import { KEY_WAIT_MS } from "@game/fair-play/clock";

import type { RejectWhy } from "@/game/host";

/** 「열쇠가 오지 않았다」는 거절이 이보다 일찍 오면 거짓이다(시계가 조금 어긋나도 되게 넉넉히 뺀다) */
const KEYS_TOO_SOON_MS = KEY_WAIT_MS - 5_000;

/** 거절된 내 행동(새로고침해도 남긴다) */
export interface Rejection {
  /** 보낸 행동(JSON) */
  action: string;
  /** 그 앞에 보내 기록에 든 내 행동 수 */
  before: number;
  /** 거절할 때의 기록 길이(방장의 말) */
  at: number;
  why?: RejectWhy;
  /** 보낼 때와 거절을 받았을 때까지 받은 화면 수. 새로고침 전 것이면 null(그때 받은 화면을 모른다) */
  sawBefore: number | null;
  sawAfter: number | null;
  /** 까닭이 내 기기가 아는 사실과 맞지 않는다(`refutes`) */
  refuted: boolean;
}

/** 거절을 받았을 때 내 기기가 아는 것 */
export interface RejectionFacts {
  /** 행동을 보내고 지난 시간 */
  waitedMs: number;
  /** 이 게임에서 방장과 끊긴 적이 없고 새로고침하지도 않았다 */
  steady: boolean;
  /** 방장이 부정을 찾아 판을 멈췄다고 알렸다 */
  hostStopped: boolean;
}

/** 엔진이 아닌 까닭이 내 기기가 아는 사실과 맞지 않는가. `held`는 게임 끝에 화면 자리로 본다(`rejectionProblem`) */
export function refutes(
  why: RejectWhy | undefined,
  facts: RejectionFacts,
): boolean {
  switch (why) {
    case "keys":
      return facts.waitedMs < KEYS_TOO_SOON_MS;
    // 결과가 오기 전에는 다음 행동을 보내지 않으니, 이어진 채라면 준비하는 앞 행동이 있을 수 없다.
    case "busy":
    case "resuming":
      return facts.steady;
    case "stopped":
      return facts.steady && !facts.hostStopped;
    default:
      return false;
  }
}

/** 거짓 거절을 찾았을 때 */
export const FALSE_REJECTION = "방장이 받아들여야 할 내 행동을 거절했어요.";

/**
 * 거절 하나가 거짓이면 까닭. `where[i]`는 받은 화면 i를 다시 계산한 화면에서 찾은 가장 이른 자리(진짜 자리보다 뒤일 수
 * 없다)
 */
export function rejectionProblem(
  rejection: Rejection,
  game: {
    log: readonly { action: unknown }[];
    /** 기록 앞 `at`개에 든 내 행동 수 */
    mineBefore(at: number): number;
    where: readonly number[];
    /** 기록 `at`개 뒤의 상태에서 엔진이 이 행동을 받아들이나. 그 상태를 모르면 null */
    acceptsAt(at: number, action: unknown): boolean | null;
  },
): string | null {
  const { at, before, why, sawBefore, sawAfter } = rejection;
  const reached = (saw: number | null) =>
    saw === null ? null : (game.where[saw - 1] ?? null);
  // 판을 이어 가지 못한 방장은 기록 길이를 모른다.
  if (why === "resuming") return rejection.refuted ? FALSE_REJECTION : null;
  // 거절할 때의 기록에는 그 앞에 보낸 내 행동이 모두 들어 있고, 내가 보고 있던 화면보다 짧을 수 없다. 내 차례처럼 나만
  // 기록을 늘릴 수 있는 때는 이 둘로 `at`이 하나로 정해진다.
  if (!Number.isInteger(at) || at < 0 || at > game.log.length)
    return FALSE_REJECTION;
  if (game.mineBefore(at) !== before) return FALSE_REJECTION;
  if (at < (reached(sawBefore) ?? 0)) return FALSE_REJECTION;
  switch (why) {
    case "held": {
      // 아직 보내지 못한 화면이 있다더니 그 상태의 화면을 이미 받았다.
      const seen = reached(sawAfter);
      return seen !== null && seen >= at ? FALSE_REJECTION : null;
    }
    case "stopped": {
      const ended = game.log
        .slice(0, at)
        .some(
          (e) => (e.action as { type?: unknown } | null)?.type === "retire",
        );
      return rejection.refuted && !ended ? FALSE_REJECTION : null;
    }
    case "keys":
    case "busy":
      return rejection.refuted ? FALSE_REJECTION : null;
    default:
      return game.acceptsAt(at, JSON.parse(rejection.action))
        ? FALSE_REJECTION
        : null;
  }
}
