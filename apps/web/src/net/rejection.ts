/**
 * 거짓 거절 가리기(docs/13 4절): 방장이 받아들여야 할 내 행동을 거절했는지 게임 끝에 다시 계산해 본다.
 *
 * 참가자는 거절된 행동을 보낼 때의 상황과 함께 남긴다. 방장은 거절에 그 순간의 기록 길이(`at`)와 엔진이 아닌 까닭
 * (`why`)을 싣는다. 까닭이 없으면 「엔진이 거절했다」는 말이니, 그 상태에서 엔진이 받아들이면 거짓이다. `at`과 `why`도
 * 방장의 말이라, 참가자가 아는 사실과 맞지 않으면 그것만으로 거짓이다. 확실하지 않으면 짚지 않는다
 */
import { KEY_WAIT_MS } from "@game/fair-play/clock";

import type { RejectWhy } from "@/game/host";

import { sha256Hex } from "./fairness";
import type { StartFacts } from "./start-facts";

/** 「열쇠가 오지 않았다」는 거절이 이보다 일찍 오면 거짓이다(시계가 조금 어긋나도 되게 넉넉히 뺀다) */
const KEYS_TOO_SOON_MS = KEY_WAIT_MS - 5_000;

/** 거절된 내 행동(새로고침해도 남긴다) */
export interface Rejection {
  /** 보낸 행동(JSON) */
  action: string;
  /** 그 앞에 보내 기록에 든 내 행동 수 */
  before: number;
  /** 거절할 때의 기록 길이(방장의 말). 방장이 말하지 않았으면 null */
  at: number | null;
  why?: RejectWhy;
  /** 보낼 때까지 받은 화면 수. 새로고침 전 것이면 null(받은 화면 목록은 새로고침하면 사라진다) */
  saw: number | null;
  /** 보낼 때 보고 있던 화면의 지문(`screenPrint`)이나, 예전 화면이 남긴 JSON. 새로고침한 뒤에는 이것으로 자리를 찾는다 */
  screen: string | null;
  /** 까닭이 내 기기가 아는 사실과 맞지 않는다(`refutes`). 기록 길이가 없으면, 있어야 하는 방장인가(`tellsRejectAt`) */
  refuted: boolean;
}

const PRINT = "sha256:";

/** 화면(JSON)의 지문. 화면은 크고, 자리를 찾을 때는 같은지만 본다 */
export const screenPrint = async (screen: string): Promise<string> =>
  PRINT + (await sha256Hex(screen));

/** 남긴 화면(`Rejection.screen`)을 다시 계산한 화면(기록 길이마다 하나)에서 처음 찾은 자리. 없으면 -1 */
export function screenFinder(replayed: readonly string[]) {
  let prints: Promise<string[]> | null = null;
  return async (screen: string): Promise<number> => {
    if (!screen.startsWith(PRINT)) return replayed.indexOf(screen);
    prints ??= Promise.all(replayed.map(screenPrint));
    return (await prints).indexOf(screen);
  };
}

/** 거절에 늘 기록 길이를 싣는 화면의 가장 낮은 약속 번호(`LobbyState.roomPlan`) */
const REJECT_AT_PLAN = 2;

/**
 * 방장이 거절에 기록 길이를 싣는 화면인가. 시작할 때 들은 번호로 본다: 정직한 방장은 게임 중에 새로고침하면 번호가 오르기만
 * 한다
 */
export const tellsRejectAt = (
  start: Pick<StartFacts, "roomPlan"> | null,
): boolean => (start?.roomPlan ?? 1) >= REJECT_AT_PLAN;

/** 거절을 받았을 때 내 기기가 아는 것 */
export interface RejectionFacts {
  /** 행동을 처음 보내고 지난 시간. 새로고침해 모르면 끝없이 긴 것으로 본다 */
  waitedMs: number;
  /** 방장이 대국을 가지고 있다: 마지막으로 이어진 뒤에 화면을 받았다 */
  hostPlaying: boolean;
  /** 마지막으로 이어진 뒤에 행동을 보냈다. 끊기기 전에 보낸 것은 새로고침한 방장이 받은 적이 없다 */
  sentHere: boolean;
  /** 방장이 부정을 찾아 판을 멈췄다고 알렸다 */
  hostStopped: boolean;
  /** 새로고침하기 전에 보내고 잊은 행동의 결과가 아직 나오지 않았을 수 있다 */
  mayWaitForgotten?: boolean;
}

/** 엔진이 아닌 까닭이 내 기기가 아는 사실과 맞지 않는가 */
export function refutes(
  why: RejectWhy | undefined,
  facts: RejectionFacts,
): boolean {
  switch (why) {
    case "keys":
      return facts.waitedMs < KEYS_TOO_SOON_MS;
    // 결과가 오기 전에는 다음 행동을 보내지 않고, 다시 보낸 행동은 방장이 한 번만 처리한다(`HostRoom`). 끊긴 적이
    // 있어도 준비하는 앞 행동은 있을 수 없다. 잊은 행동이 있으면 방장은 아직 그것을 준비하는 중일 수 있다.
    case "busy":
      return !facts.mayWaitForgotten;
    // 새로고침한 방장은 이번 연결로 받은 행동에, 판을 이어 가기 전에만 이렇게 답한다. 이어 가면 화면부터 보낸다.
    case "resuming":
      return facts.hostPlaying || !facts.sentHere;
    // 방장은 멈추면서 모두에게 알리고, 그때 끊겨 있던 사람에게는 돌아왔을 때 알린다.
    case "stopped":
      return !facts.hostStopped;
    default:
      return false;
  }
}

/** 거짓 거절을 찾았을 때 */
export const FALSE_REJECTION = "방장이 받아들여야 할 내 행동을 거절했어요.";

/** 예전 화면의 방장이 거절해 맞는지 볼 수 없을 때 */
export const REJECTION_UNREAD =
  "방장 화면이 예전 것이라, 방장이 내 행동을 맞게 거절했는지 확인하지 못했어요.";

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
    /** 다 남기지 못한 채 새로고침했다. 내가 센 행동 수(`before`)가 실제보다 적을 수 있다 */
    unsaved?: boolean;
    where: readonly number[];
    /** 새로고침 전 것이면, 보낼 때 본 화면을 다시 계산한 화면에서 찾은 자리(`screenFinder`) */
    place: number;
    /** 기록 `at`개 뒤의 상태에서 엔진이 이 행동을 받아들이나. 그 상태를 모르면 null */
    acceptsAt(at: number, action: unknown): boolean | null;
  },
): string | null {
  const { at, before, why, saw } = rejection;
  // 기록 길이가 없으면 볼 수 없고, 판을 이어 가지 못한 방장은 기록 길이를 모른다.
  if (at === null || why === "resuming")
    return rejection.refuted ? FALSE_REJECTION : null;
  // 거절할 때의 기록에는 그 앞에 보낸 내 행동이 모두 들어 있고, 내가 보고 있던 화면보다 짧을 수 없다. 내 차례처럼 나만
  // 기록을 늘릴 수 있는 때는 이 둘로 `at`이 하나로 정해진다.
  if (!Number.isInteger(at) || at < 0 || at > game.log.length)
    return FALSE_REJECTION;
  const mine = game.mineBefore(at);
  if (game.unsaved ? mine < before : mine !== before) return FALSE_REJECTION;
  const seen = saw !== null ? (game.where[saw - 1] ?? 0) : game.place;
  if (at < seen) return FALSE_REJECTION;
  switch (why) {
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
    // 까닭이 없거나 모르는 까닭이면 엔진이 거절했다는 말로 본다.
    default:
      return game.acceptsAt(at, JSON.parse(rejection.action))
        ? FALSE_REJECTION
        : null;
  }
}
