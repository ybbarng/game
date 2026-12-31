import {
  type DeckOpening,
  type EndPromise,
  type KeyRelease,
  NOT_ENDED,
  promiseBroken,
  UNDONE_DIFFERS,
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
  /** 방장이 더미를 열라고 한 때들(`KeyReleases.deckOpenings`) */
  decks: readonly DeckOpening[];
  /** 방장 원본 화면을 내 카드로 바꾼다(`KitFairSeat.openView`) */
  openView(view: unknown): unknown;
  /** 누른 때에 따라 달라지는 칸을 맞춘 화면(`FairReplayGame.untimedView`) */
  untimedView?: ((view: unknown) => unknown) | undefined;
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

export const DECK_TOO_EARLY =
  "방장이 더미 카드를 쓸 차례가 오기 전에 열었어요.";

const host = (reason: string): FairVerdict => ({ ok: false, seat: 0, reason });

const typeOf = (action: unknown): unknown =>
  (action as { type?: unknown } | null)?.type;

/** 화면이나 상태의 판 번호. 없는 게임(원카드)은 한 게임이 한 판이라 1 */
export const roundAt = (at: unknown): number =>
  (at as { roundNumber?: number } | null)?.roundNumber ?? 1;

export function releaseProblem(input: ReleaseCheck): FairVerdict {
  let differs = false;
  for (const release of input.releases) {
    const verdict = checkRelease(release, input);
    if (verdict.ok) continue;
    if (!release.undone) return verdict;
    differs = true;
  }
  const early = input.decks.filter((deck) => openedEarly(deck, input));
  if (early.some((deck) => !deck.undone)) return host(DECK_TOO_EARLY);
  // 방장이 돌아간 자리 뒤의 것이 다르면 누구 탓인지 모른다
  return differs || early.length > 0
    ? { ok: false, seat: null, reason: UNDONE_DIFFERS }
    : { ok: true };
}

/**
 * 되돌려진 더미 요청 가운데 기록이 그 걸음과 다르게 이어진 것이 기록 `index`번째나 그 앞에 있나. 있으면 거기부터는 연 더미가
 * 기록과 맞지 않아도 누구 탓인지 모른다
 */
export function deckUndoneBy(
  index: number,
  {
    decks,
    log,
    realAction,
  }: Pick<ReleaseCheck, "decks" | "log" | "realAction">,
): boolean {
  const text = (step: { seat: number; action: unknown } | undefined) =>
    step && JSON.stringify([step.seat, realAction(step.action)]);
  return decks.some(
    ({ by, undone }) =>
      undone === true && by.at <= index && text(log[by.at]) !== text(by),
  );
}

/**
 * 더미를 열라고 했을 때 내가 보던 화면이, 그 카드를 쓴다던 걸음 바로 앞의 화면이 아닌가. 방장은 화면을 보낸 뒤에 다음 걸음을
 * 준비하고, 놓친 화면이 없으면 메시지는 보낸 차례대로 닿는다. 놓쳤을 수 있거나(`view`가 없음) 그 걸음까지 다시 계산하지
 * 못했으면 모른다
 */
function openedEarly(
  { by, view, undone }: DeckOpening,
  { replayed, openView, untimedView }: ReleaseCheck,
): boolean {
  const due = replayed[by.at];
  if (view === undefined || due === undefined) return false;
  const seen = openView(JSON.parse(view));
  if (JSON.stringify(seen) === due) return false;
  // 방장이 돌아가 이어 하면 같은 걸음도 누른 때가 달라진다
  return !(
    undone &&
    untimedView &&
    JSON.stringify(untimedView(seen)) ===
      JSON.stringify(untimedView(JSON.parse(due)))
  );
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
  // 약속 없이는 열쇠를 내지 않는다(`EndRequests`). 약속이 없으면 판이 끝났다는 화면이라 낸 것인데, 끝나지 않았다.
  return release.end
    ? checkPromise(release.end, release.round, at, input)
    : host(NOT_ENDED);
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
