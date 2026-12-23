import type { KeyRelease } from "@game/fair-play";

/**
 * 내가 방장 화면을 믿고 낸 열쇠(`KeyReleases`)가 정말 낼 때였는지 게임 끝에 본다. 그때 믿은 화면이 진짜 카드로 다시 계산한
 * 진행에 있어야 하고, 판이 끝나는 걸음 전에 여는 게임(나이롱뽕·원카드)이면 그 화면에서 다음 한 걸음으로 판이 끝날 수
 * 있었어야 한다.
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
  /** 이 상태에서 이 판의 열쇠를 모두 내도 되나(`FairReplayGame.mayGiveAll`). 없으면 화면만 본다 */
  mayGiveAll?: (state: unknown, round: number) => boolean;
}

const FALSE_SCREEN =
  "방장이 실제 진행과 다른 화면을 보내 열쇠를 미리 받아 갔어요.";
const NOT_ENDING =
  "방장이 판이 끝날 수 없는 때에 모든 열쇠를 미리 받아 갔어요.";

/** 화면이나 상태의 판 번호. 없는 게임(원카드)은 한 게임이 한 판이라 1 */
export const roundAt = (at: unknown): number =>
  (at as { roundNumber?: number } | null)?.roundNumber ?? 1;

/** 문제가 있으면 까닭(방장 탓) */
export function releaseProblem(input: ReleaseCheck): string | null {
  for (const release of input.releases) {
    const problem = problemOf(release, input);
    if (problem) return problem;
  }
  return null;
}

function problemOf(release: KeyRelease, input: ReleaseCheck): string | null {
  const { states, replayed, mayGiveAll } = input;
  const view = JSON.parse(release.view) as unknown;
  // 정직한 화면이면 카드가 다 열린 판에서 못 여는 카드가 없다. 못 열면 없는 자리를 적은 거짓 화면이다.
  const text = JSON.stringify(input.openView(view));
  const at = replayed.flatMap((v, i) => (v === text ? [i] : []));
  const last = at.at(-1);
  if (last === undefined)
    return roundAt(view) <= input.complete ? FALSE_SCREEN : null;
  if (!release.all || !mayGiveAll) return null;
  // 끊긴 사이에 온 요청은 이 화면보다 앞의 걸음에서 했을 수 있다.
  const when = release.past ? replayed.slice(0, last + 1).keys() : at;
  for (const i of when) if (mayGiveAll(states[i], release.round)) return null;
  return NOT_ENDING;
}
