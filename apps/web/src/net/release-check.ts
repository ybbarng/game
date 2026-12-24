import {
  type EndPromise,
  type KeyRelease,
  NOT_ENDED,
  promiseBroken,
} from "@game/fair-play";

import type { FairVerdict } from "./fair-verify";

/**
 * 판이 끝나는 걸음 전에 열쇠를 모두 여는 게임(나이롱뽕·원카드)에서 그 걸음이 정말 판을 끝냈는지 보는 법
 * (`FairReplayGame.ending`)
 */
export interface EndingRules {
  /** 이 상태는 이 판이 끝난 뒤인가 */
  over(state: unknown, round: number): boolean;
  /** 이 상태에서 이 자리가 이 행동을 하면 이 판이 끝나나. 그만두기는 아니다 */
  ends(state: unknown, seat: number, action: unknown, round: number): boolean;
}

/**
 * 내가 방장 화면을 믿고 낸 열쇠(`KeyReleases`)가 정말 낼 때였는지 게임 끝에 본다. 그때 믿은 화면이 진짜 카드로 다시 계산한
 * 진행에 있어야 하고, 판이 끝나는 걸음 전에 여는 게임(나이롱뽕·원카드)이면 방장이 약속한 그 걸음으로 판이 끝났어야 한다.
 */
export interface ReleaseCheck {
  releases: readonly KeyRelease[];
  /** 방장 원본 화면을 내 카드로 바꾼다(`KitFairSeat.openView`) */
  openView(view: unknown): unknown;
  /** 다시 계산한 상태들과, 상태마다 만든 내 화면(JSON) */
  states: readonly unknown[];
  replayed: readonly string[];
  /** 이 판까지는 끝까지 다시 계산했다(게임을 끝까지 했으면 Infinity). 그 뒤 판에서 못 찾은 화면은 가리지 못한다 */
  complete: number;
  log: readonly { seat: number; action: unknown }[];
  /** 방장이나 컴퓨터의 자리인가(방장 기기가 넣는 행동) */
  byHost(seat: number): boolean;
  /** 기록 속 행동을 견줄 모양으로(`FairReplayGame.realAction`) */
  realAction(action: unknown): unknown;
  /** 없으면 화면만 본다 */
  ending?: EndingRules | undefined;
}

const FALSE_SCREEN =
  "방장이 실제 진행과 다른 화면을 보내 카드를 미리 열게 했어요.";

/** 약속을 싣지 않는 옛 방장이 열쇠를 받은 뒤 판을 바로 끝내지 않았다 */
export const OLD_HOST =
  "방장 화면이 옛 판이라 모두의 카드를 열 때가 맞았는지 확인하지 못했어요.";

const host = (reason: string): FairVerdict => ({ ok: false, seat: 0, reason });

const typeOf = (action: unknown): unknown =>
  (action as { type?: unknown } | null)?.type;

/** 화면이나 상태의 판 번호. 없는 게임(원카드)은 한 게임이 한 판이라 1 */
export const roundAt = (at: unknown): number =>
  (at as { roundNumber?: number } | null)?.roundNumber ?? 1;

export function releaseProblem(input: ReleaseCheck): FairVerdict {
  let result: FairVerdict = { ok: true };
  for (const release of input.releases) {
    const verdict = checkRelease(release, input);
    if (!verdict.ok) return verdict;
    if (verdict.unchecked) result = verdict;
  }
  return result;
}

function checkRelease(release: KeyRelease, input: ReleaseCheck): FairVerdict {
  const { states, replayed, ending } = input;
  const view = JSON.parse(release.view) as unknown;
  // 정직한 화면이면 카드가 다 열린 판에서 못 여는 카드가 없다. 못 열면 없는 자리를 적은 거짓 화면이다.
  const text = JSON.stringify(input.openView(view));
  const at = replayed.flatMap((v, i) => (v === text ? [i] : []));
  if (at.length === 0)
    return roundAt(view) <= input.complete ? host(FALSE_SCREEN) : { ok: true };
  if (!release.all || !ending) return { ok: true };
  if (at.some((i) => ending.over(states[i], release.round)))
    return { ok: true };
  if (release.end) return checkPromise(release.end, release.round, at, input);
  // 약속을 싣지 않는 옛 방장: 어느 걸음을 말한 것인지 몰라, 바로 다음 기록이 판을 끝냈는지 본다. 그만뒀거나 판이 이어졌으면
  // 끝낼 수 있던 자리였는지 알 수 없다. 정직한 옛 방장도 열쇠가 늦으면 그 걸음을 물리고 이어 간다.
  return at.some((i) => endedAt(i, release.round, input))
    ? { ok: true }
    : { ok: true, unchecked: OLD_HOST };
}

/** 이 기록에서 그만뒀거나 아직 기록이 없나 */
const stoppedAt = (index: number, { log }: ReleaseCheck): boolean =>
  !log[index] || typeOf(log[index].action) === "retire";

/** 이 기록이 판을 끝냈나. 그만둔 것은 아니다 */
function endedAt(index: number, round: number, input: ReleaseCheck): boolean {
  if (stoppedAt(index, input)) return false;
  const after = input.states[index + 1];
  return after !== undefined && input.ending?.over(after, round) === true;
}

/** 약속한 걸음이 믿은 화면 바로 다음이고, 진짜 카드로도 판을 끝내고, 정말 그 걸음을 뒀나 */
function checkPromise(
  { at, seat, action }: EndPromise,
  round: number,
  screens: readonly number[],
  input: ReleaseCheck,
): FairVerdict {
  if (!screens.includes(at)) return host(NOT_ENDED);
  if (!input.ending?.ends(input.states[at], seat, action, round))
    // 참가자가 규칙에 없는 행동을 보냈을 수도 있다. 그 행동은 방장만 받아 여기서는 누구 탓인지 모른다.
    return input.byHost(seat)
      ? host(NOT_ENDED)
      : { ok: false, seat: null, reason: promiseBroken(seat).reason };
  if (stoppedAt(at, input)) return { ok: true };
  const entry = input.log[at];
  const same =
    entry?.seat === seat &&
    JSON.stringify(input.realAction(entry.action)) ===
      JSON.stringify(input.realAction(action));
  return same && endedAt(at, round, input) ? { ok: true } : host(NOT_ENDED);
}
