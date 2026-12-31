import { createRng } from "@game/core";
import { type FairLogged, UNDONE_DIFFERS } from "@game/fair-play";

import type { KitBot } from "@/game/kit";
import { joinUnchecked } from "./audit-text";
import { CONTINUE, chosenIn, kindOf } from "./chosen-together";
import { judgeUnopened, type UnopenedRound } from "./end-verdict";
import {
  REJECTION_UNREAD,
  type Rejection,
  rejectionProblem,
  screenFinder,
} from "./rejection";
import {
  deckUndoneBy,
  type EndingRules,
  type ReleaseCheck,
  releaseProblem,
  roundAt,
} from "./release-check";

/** `unchecked`는 부정의 증거는 없지만 확인하지 못한 것(「문제없음」이 아니다) */
export type FairVerdict =
  | { ok: true; unchecked?: string }
  | { ok: false; seat: number | null; reason: string };

/** 게임 중 검증이 어디까지 봤나 */
export interface Progress {
  /** 이 판까지는 카드가 모두 열려 다시 계산했다 */
  opened: number;
  /** 이 판까지는 끝까지 다시 계산했다 */
  complete: number;
  /** 기록을 끝까지 다시 계산했으면 마지막 상태의 내 화면 */
  last?: unknown;
}

/** 게임마다 다른 것: 진짜 카드로 다시 돌리기, 화면 만들기, 기록 속 행동 바꾸기, 컴퓨터 행동 다듬기 */
export interface FairReplayGame {
  check(
    rules: unknown,
    seed: number,
    log: readonly FairLogged[],
    deals: ReadonlyMap<number, unknown>,
    /** 게임 중 받은 화면(JSON). 받은 화면으로만 누구 탓인지 가려지는 부정(마이티 프렌드 숨기기)에 쓴다 */
    seen?: readonly string[],
  ):
    | {
        ok: true;
        states: { roundNumber: number }[];
        upTo: number;
        /** 다시 계산한 데까지에서 확인하지 못한 것 */
        unchecked?: string;
      }
    | { ok: false; index: number; seat: number | null; reason: string };
  viewOf(state: unknown, seat: number): unknown;
  /** 화면에서 누른 때에 따라 달라지는 칸만 같은 값으로 맞춘다(`HwatuFairSpec.untimed`) */
  untimedView?(view: unknown): unknown;
  untimedAction?(action: unknown): unknown;
  realAction(action: unknown, cards: ReadonlyMap<number, unknown>): unknown;
  annotate?(view: unknown, action: unknown): unknown;
  /**
   * 진짜 카드 상태에서 이 자리의 행동(보낸 모양, `cards`는 그 판의 카드)을 엔진이 받아들이는가. 받아들이는데 다음 판
   * 패를 몰라 더 나아가지 못하는 것도 받아들인 것이다. 보냈는데 기록에 없는 내 행동이 그만두기에 밀린 것인지 본다
   */
  accepts(
    state: unknown,
    seat: number,
    action: unknown,
    cards: ReadonlyMap<number, unknown>,
  ): boolean;
  /**
   * 함께 고르는 때에 이 자리가 고를 수 있는 것 아무거나. 화면에는 남이 골랐다는 것만 보이고 그것이 기록에 없을 때 넣는다.
   * 「다음 판」뿐인 게임은 두지 않는다
   */
  anyChoice?(state: unknown, seat: number): unknown;
  /** 방장 시계가 남긴 기록(응답 창 시간 끝)인가. 누가 둔 수가 아니라 컴퓨터 자리 확인에서 뺀다 */
  byClock?(action: unknown): boolean;
  /** 기록 속 내 행동을 내가 보낸 모양으로(방장이 실은 쓴 시간을 뗀다) */
  sentForm?(action: unknown): unknown;
  /**
   * 사람이 보낸 것이 아닌 기록(`byClock`)마다 게임이 따로 본다(`GameKit.verifyUnsigned`). `state`는 넣기 전 진짜 카드 상태.
   * 문제가 있으면 까닭
   */
  unsigned?(
    state: unknown,
    entry: { seat: number; action: unknown },
    index: number,
  ): string | null;
  /** 기록을 끝까지 본 뒤 마지막 상태로 한 번(`GameKit.verifyUnsignedDone`) */
  unsignedDone?(last: unknown): string | null;
  /**
   * 화면에서 판을 넘어 쌓이고 기록·내 기록에 남는 값(누적 점수·판별 결과)만 뽑는다. 그만둔 게임의 끝 화면이
   * 이 기기가 다시 계산한 마지막 상태와 같은지 본다(`standingProblem`). 없으면(원카드: 한 게임이 한 판이라 쌓이는
   * 값이 없다) 보지 않는다
   */
  standing?(view: unknown): unknown;
  /** 판이 끝나는 걸음 전에 열쇠를 모두 여는 게임(나이롱뽕·원카드)만 둔다 */
  ending?: EndingRules;
  /**
   * 진짜 패를 모르고 만든 게임 첫 상태(첫 판도 열리지 않았을 때 견줄 쌓인 값). 나누자마자 판이 끝나는 패(고스톱 총통)면
   * 점수가 이미 났으니, 판이 끝나지 않은 상태여야 한다
   */
  initial?(rules: unknown, seed: number): unknown;
}

/** 화면에서 이 칸들만 뽑는다(`FairReplayGame.standing`) */
export function pickStanding(keys: readonly string[]) {
  return (view: unknown): Record<string, unknown> => {
    const v = (view ?? {}) as Record<string, unknown>;
    return Object.fromEntries(keys.map((k) => [k, v[k] ?? null]));
  };
}

/**
 * 게임마다 판을 넘어 쌓이는 화면 칸. 판 하나의 칸(마이티 `result`·`history`는 이번 판 것)은 넣지 않는다
 * - 마이티: 돈, 자리별 전적 / 하트: 누적 점수, 판별 점수 / 민화투: 누적 점수, 판별 결과 / 고스톱: 누적 점수,
 *   판별 정산 / 나이롱뽕: 누적 점수
 */
export const STANDING_KEYS: Readonly<Record<string, readonly string[]>> = {
  mighty: ["money", "records"],
  hearts: ["scores", "history"],
  minhwatu: ["totals", "history"],
  gostop: ["scores", "history"],
  nyrongppong: ["totals"],
};

/** 기록 속 내 행동이 보낸 것과 다를 때. 결과를 기다리는 행동이 있으면 답을 받고 다시 본다(`GuestRoom.verdictOf`) */
export const SENT_MISMATCH = "기록 속 내 행동이 내가 보낸 것과 달라요.";

/** 다시 이어진 방장이 이미 본 자리에서 전과 다른 화면을 보냈는데, 끝난 기록으로 가릴 수 없다 */
export const SCREENS_DIFFER =
  "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.";

/** 다시 이어진 방장이 같은 걸음을 누른 때만 전과 다르게 말했다. 화면은 모두 앞서 본 것과 같다 */
export const TIMES_DIFFER =
  "방장과 다시 이어진 뒤에 응답한 시간이 전과 다르게 와서, 이 게임을 확인하지 못했어요.";

/** 돌아온 방장에게 같은 차례에 전과 다르게 골랐다. 앞서 고른 것이 방장에게 닿았는지는 가릴 수 없다 */
export const CHOSE_AGAIN =
  "방장이 돌아온 뒤 전과 다르게 골라, 이 게임을 확인하지 못했어요.";

/** 그만둔 게임 끝 화면의 쌓인 값이 확인한 판까지와 다를 때 */
export const STANDING_MISMATCH =
  "그만둔 게임 끝 화면의 점수가 확인한 판까지의 점수와 달라요.";

/**
 * 그만둔 게임(다시 계산이 끝까지 치지 않은 마지막 판에서 멈춤)의 끝 화면에 실린 쌓인 값이, 이 기기가 다시
 * 계산한 마지막 상태(마지막 끝난 판까지, 첫 판도 안 열렸으면 게임 첫 상태)와 같은지 본다. 끝까지 치지 않은 판은
 * 결과가 없으니 쌓인 값을 바꿀 수 없다. 방장 기기를 고쳐 판 끝 화면을 보내지 않고 점수를 부풀려도 여기서 걸린다.
 * 다르면 까닭(끝 화면을 만든 방장 탓)
 */
export function standingProblem(input: {
  game: FairReplayGame;
  rules: unknown;
  seed: number;
  seat: number;
  /** 다시 계산한 마지막 상태(없으면 게임 첫 상태로 본다) */
  verified: unknown;
  /** 방장이 보낸 마지막 원본 화면(그만둔 끝 화면) */
  finalView: unknown;
}): string | null {
  const { game } = input;
  if (!game.standing) return null;
  const base = input.verified ?? game.initial?.(input.rules, input.seed);
  if (base === undefined) return null;
  const expected = JSON.stringify(game.standing(game.viewOf(base, input.seat)));
  const shown = JSON.stringify(game.standing(input.finalView));
  return expected === shown ? null : STANDING_MISMATCH;
}

export interface FairVerifyInput {
  /** 어떤 게임인가(킷의 멘탈 포커 판이 만든 것, `KitFairTable.replay`) */
  game: FairReplayGame;
  rules: unknown;
  seed: number;
  seat: number;
  log: readonly FairLogged[];
  deals: ReadonlyMap<number, { cards: ReadonlyMap<number, unknown> }>;
  /** 컴퓨터 자리와 그 컴퓨터(방장이 컴퓨터를 조종하지 않았는지 다시 계산한다) */
  botSeats: ReadonlySet<number>;
  bot: KitBot<unknown, unknown> | null;
  /** 내가 보낸 행동(JSON) */
  sent: readonly string[];
  /** 돌아간 방장에게 같은 차례에 전과 다른 행동을 고른 적이 있다(`RemoteMatch.withdrew`) */
  withdrew?: boolean;
  /** 마지막으로 보낸 행동은 돌아간 방장에게 없었고, 다시 온 그 차례에는 고르지 않았다(`RemoteMatch.lastSkipped`) */
  lastSkipped?: boolean;
  /** 다 남기지 못한 채 새로고침했으면 되살린 행동의 수. `sent`의 그 자리에 빠진 행동이 있을 수 있다 */
  unsavedAfter?: number;
  /** 게임 중 받은 화면(내 카드로 바꾼 것, JSON) */
  seen: readonly string[];
  /**
   * 방장이 앞으로 돌아간 적이 있으면, 가장 멀리 돌아간 자리까지 받은 화면 수와 기록에 든 내 행동 수. 그 뒤의 것이 기록과
   * 다르면 자리 없이 실패로 둔다
   */
  kept?: { screens: number; moves: number };
  /** 이 게임을 하다가 방장과 다시 이어진 적이 있다(이 기기가 스스로 안 것) */
  relinked?: boolean;
  /** 다시 이어질 때마다, 그 전에 받은 화면 수(`RemoteMatch.links`) */
  links?: readonly number[];
  /** 방장이 앞자리로 돌아와 보낸 화면(`seen`의 자리, `RemoteMatch.rewinds`) */
  rewinds?: readonly number[];
  /** 방장이 거절한 내 행동. 게임 끝 검증에서만 본다 */
  rejections?: readonly Rejection[];
  /** 게임 중 검증: 기록 뒤에 보낸 내 행동이 더 있을 수 있다 */
  inFlight?: boolean;
  /**
   * 새로고침한 기기다. 되살린 보낸 행동 목록에는 새로고침하며 잃은 행동이 남을 수 있고 그 결과를 알 길이 없어, 게임 중
   * 검증은 빠진 행동을 보지 않는다
   */
  restored?: boolean;
  /**
   * 이 기기가 처음부터 지켜본 첫 판(없으면 1). 새로고침해 판 중간에 다시 들어왔으면 그다음 판이다.
   * 게임 끝 검증에서 패를 모르는 판이 끝난 판인지 따질 때 이 판부터만 본다(`unopenedRoundProblem`)
   */
  watchedFrom?: number;
  /**
   * 방장이 보낸 원본 화면(자리 표 그대로, 열기 전)에서 본 판(`HostRounds`). 없으면 받은 화면(`seen`)의 판 번호로
   * 가장 큰 판만 센다
   */
  hostRounds?: HostRounds;
  /** 방장이 보낸 마지막 원본 화면. 그만둔 게임이면 끝 화면의 쌓인 값을 견준다(`standingProblem`) */
  finalView?: unknown;
  /**
   * 방장 화면을 믿고 낸 열쇠와, 그 화면을 내 카드로 바꾸는 법(`releaseProblem`). 열리지 않은 판은 누구 열쇠가 없는지 본다
   * (`judgeUnopened`)
   */
  released?: Pick<ReleaseCheck, "releases" | "decks" | "openView"> &
    Pick<UnopenedRound, "nameOf" | "away" | "stopped"> & {
      oneRound?: boolean;
      owing(round: number): readonly number[];
      shuffling(round: number): UnopenedRound["shuffling"];
    };
}

/**
 * 방장이 보낸 원본 화면에서 본 판. 내 카드로 바꾼 화면(`seen`)은 카드가 다 열려야 생기므로, 열쇠가 모자라 열리지
 * 않은 판의 끝 화면은 거기에 없다. 그래서 받는 즉시 원본으로 센다(`GuestRoom.noteHostRound`)
 */
export interface HostRounds {
  /** 가장 큰 판 번호(판 번호가 없는 게임이면 null) */
  last: number | null;
  /** 판 끝(정산)까지 간 판(`finishedRoundOf`) */
  finished: ReadonlySet<number>;
}

/** 판 끝 신호를 읽을 원본 화면 모양(게임마다 쓰는 칸만) */
interface RoundOverView {
  roundNumber?: unknown;
  phase?: unknown;
  retired?: unknown;
  /** 마이티: 정산한 판의 결과 */
  result?: unknown;
  /** 하트: 정산한 판의 점수 */
  roundPoints?: unknown;
}

/**
 * 방장이 보낸 원본 화면이 판 끝(정산)까지 간 판이면 그 판 번호. 게임마다 엔진이 판을 끝냈다고 보이는 신호:
 * - 마이티 `phase: "roundEnd"`, 또는 정산한 뒤의 게임 끝(`gameOver`이고 `result`가 있다. 정산 뒤 그만둬도 남는다)
 * - 하트 `phase: "roundEnd"`, 또는 정산한 뒤의 게임 끝(`roundPoints`가 있다)
 * - 화투 셋 `viewRoundOver`(그만둔 화면 `retired`는 빼고)
 * - 원카드(한 게임이 한 판, 판 번호 1) `phase: "over"`이고 그만둔 것이 아님
 */
export function finishedRoundOf(
  kind:
    | "mighty"
    | "hearts"
    | "onecard"
    | { viewRoundOver(view: never): boolean },
  view: unknown,
): number | null {
  if (typeof view !== "object" || view === null) return null;
  const v = view as RoundOverView;
  if (kind === "onecard")
    return v.phase === "over" && v.retired !== true ? 1 : null;
  const round = typeof v.roundNumber === "number" ? v.roundNumber : null;
  if (round === null) return null;
  if (typeof kind === "object")
    return kind.viewRoundOver(view as never) && v.retired !== true
      ? round
      : null;
  if (v.phase === "roundEnd") return round;
  const scored = kind === "hearts" ? v.roundPoints != null : v.result != null;
  return v.phase === "gameOver" && scored ? round : null;
}

/**
 * 그만둔 게임인가: 기록 끝이 끝내기(`GameKit.retireAction`, 멘탈 포커 카드 게임은 모두 `{ type: "retire" }`)다.
 * 「그만하기」 단추와 끝내기 투표 모두 `LocalMatch.end()`로 이 행동을 기록에 넣는다. 발표했지만 아직 넣지 못한 청구
 * 묶음(원카드 `claims`)은 그 뒤에 들어가므로 넘기고 본다. 끝난 게임이라 아무 효과가 없다
 */
export function endsWithRetire(log: readonly { action: unknown }[]): boolean {
  const typeOf = (e: { action: unknown }) =>
    (e.action as { type?: unknown } | null)?.type;
  const last = log.findLast((e) => typeOf(e) !== "claims");
  return last !== undefined && typeOf(last) === "retire";
}

/** 받은 화면(JSON)의 판 번호. 판 번호가 없는 게임(원카드)이면 null */
function roundOfView(view: string): number | null {
  try {
    const round = (JSON.parse(view) as { roundNumber?: unknown }).roundNumber;
    return typeof round === "number" ? round : null;
  } catch {
    return null;
  }
}

/** 판 번호는 1부터 하나씩 오른다 */
const isRound = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0;

/** 패를 모르는 첫 판. 다시 계산은 판 차례대로 돌다가 이 판에서 멈춘다 */
function firstUnopened(deals: ReadonlyMap<number, unknown>): number {
  let round = 1;
  while (deals.has(round)) round++;
  return round;
}

/** 받은 화면(JSON)들에서 가장 큰 판 번호(원본 화면을 따로 세지 않은 호출용) */
function lastRoundOf(seen: readonly string[]): number | null {
  let last: number | null = null;
  for (const view of seen) {
    const round = roundOfView(view);
    if (round !== null && (last === null || round > last)) last = round;
  }
  return last;
}

/**
 * 게임 끝 검증에서 다시 계산이 패를 모르는 판에서 멈췄을 때, 그 판이 정말 끝까지 치지 않은 판인지 본다.
 * 문제가 있으면 까닭.
 *
 * 패를 몰라도 되는 판은 그만둔 게임(기록 끝이 끝내기 `retire`)의 마지막 판이면서, 판 끝(정산)까지 가지 않은
 * 판뿐이다: 끝까지 치지 않은 판이라 결과가 없다. 그 밖에 패를 모르면 끝난 판의 카드가 다 열리지 않은 것이다
 * (누군가 판 끝에 열쇠를 다 공개하지 않아 그 판을 다시 계산하지 못하게 했다).
 * - 그보다 앞 판: 방장이 불리한 판을 끝낸 뒤 열쇠를 숨기고 다음 판에서 그만두기
 * - 판 끝까지 간 판(`finished`): 판을 끝까지 친 직후, 다음 판 화면을 보내기 전에 그만두기. 판 중에 열리지 않는
 *   카드(마이티 바닥 패·버린 카드, 화투 남은 더미 등)를 끝까지 숨길 수 있다
 * - 끝까지 친 게임(그만두지 않음)의 마지막 판
 * 판과 판 끝은 방장이 보낸 원본 화면으로 센다(이미 보낸 화면은 거둘 수 없다). 이 기기가 처음부터 지켜본
 * 판(`watchedFrom`부터)만 따진다. 새로고침 앞 판은 이 기기가 다시 계산할 수 없다(`GuestRoom.verifyRound`).
 * 판 번호가 없는 게임(원카드, 한 게임이 한 판)은 그만두지 않았거나 판 끝 신호를 봤으면 끝난 판이다
 */
export function unopenedRoundProblem(input: {
  deals: ReadonlyMap<number, unknown>;
  log: readonly { action: unknown }[];
  rounds: HostRounds;
  watchedFrom: number;
}): string | null {
  const stopped = firstUnopened(input.deals);
  if (stopped < input.watchedFrom) return null;
  const problem = `${stopped}판은 끝났는데 카드가 다 열리지 않아 다시 계산하지 못했어요.`;
  if (input.rounds.finished.has(stopped)) return problem;
  const last = input.rounds.last;
  const retired = endsWithRetire(input.log);
  if (last === null) return retired ? null : problem;
  if (stopped < last || (stopped === last && !retired)) return problem;
  return null;
}

/**
 * 보냈는데 기록에 없는 내 행동(`missing`)이 그만두기에 밀린 것인가. 방장이 처리하기 전에 게임이 끝나면 거절도 없이
 * 버려진다. 끝낸 뒤에 청구 묶음이 더 들어간 기록은 봐주지 않는다: 그 방장은 버린 행동에 바로 답한다(`LocalMatch.end`).
 * 둘 다 맞아야 한다:
 * - 하나뿐이다. 보낸 행동의 결과가 오기 전에는 다음 행동을 보내지 않는다(`RemoteMatch.submit`)
 * - 끝내기 바로 앞 상태에서 엔진이 받아들인다. 방장이 내 응답(나이롱뽕 「뽕」)을 삼키고 판을 이어 가 끝낸 뒤 그만두면
 *   그때는 받아들이지 않는다
 */
function cutOffByRetire(
  input: FairVerifyInput,
  states: readonly { roundNumber: number }[],
  missing: readonly string[],
): boolean {
  const { log, game, seat, deals } = input;
  const [action, ...more] = missing;
  const before = states[log.length - 1];
  const last = log.at(-1)?.action as { type?: unknown } | undefined;
  if (last?.type !== "retire" || action === undefined || more.length > 0)
    return false;
  if (!before) return false;
  return game.accepts(before, seat, JSON.parse(action), cardsOf(deals, before));
}

/**
 * 기록 속 내 행동에서, 다 남기지 못한 채 새로고침해 보낸 목록에 없을 수 있는 행동을 뺀 것들. 빠진 행동은 되살린 행동(`after`개)
 * 바로 뒤에 이어져 있다. 되살린 마지막 행동은 결과를 듣지 못했다가 거절됐을 수 있어 그 앞도 본다
 */
function withoutUnsaved(
  mine: readonly string[],
  after: number | undefined,
): string[][] {
  if (after === undefined) return [];
  return [after, after - 1]
    .filter((at) => at >= 0 && at < mine.length)
    .flatMap((at) =>
      Array.from({ length: mine.length - at }, (_, i) => [
        ...mine.slice(0, at),
        ...mine.slice(at + i + 1),
      ]),
    );
}

/** 이 상태의 판 카드(자리 표 → 카드). 판 번호가 없는 게임(원카드)은 판 1 */
function cardsOf(
  deals: FairVerifyInput["deals"],
  state: { roundNumber: number },
): ReadonlyMap<number, unknown> {
  return deals.get(state.roundNumber ?? 1)?.cards ?? new Map();
}

/** 끝내기(`endsWithRetire`). 누가 골랐든 방장 자리(0)로 기록에 든다(`LocalMatch.end`) */
const RETIRE = { seat: 0, action: { type: "retire" } } as const;

/** 화면(JSON)에서 「다음 판」을 누른 자리마다 true. 그 표시가 없는 화면이면 빈 배열 */
function pressedIn(view: string): readonly boolean[] {
  const shown = chosenIn(view);
  return shown?.kind === "continue" ? shown.seats : [];
}

/**
 * 다시 계산한 마지막 화면(`last`)에서 몇 자리가 「다음 판」을 더 누르거나 게임을 그만두기만 한 화면인가. 그 행동을 기록 뒤에
 * 이어 다시 계산해 글자까지 같을 때만 그렇다. 내 자리는 내가 눌렀을 때(`asked`)만 잇는다. 모두 누르면 다음 판으로 넘어가 이런
 * 화면이 없다
 */
function endsRoundAs(
  { game, rules, seed, seat, log, deals, seen }: FairVerifyInput,
  last: string,
  view: string,
  asked: boolean,
): boolean {
  const before = pressedIn(last);
  const now = pressedIn(view);
  if (now.length > 0 && now.every(Boolean)) return false;
  const seats = now.flatMap((on, s) => (on && !before[s] ? [s] : []));
  if (seats.includes(seat) && !asked) return false;
  const pressed = seats.map((s) => ({ seat: s, action: CONTINUE }));
  return [pressed, [...pressed, RETIRE]].some((more) => {
    const checked = game.check(rules, seed, [...log, ...more], deals, seen);
    return (
      checked.ok &&
      JSON.stringify(game.viewOf(checked.states.at(-1), seat)) === view
    );
  });
}

/**
 * 다시 이어진 방장에게서 온 화면이, 여럿이 함께 고르는 때(`kindOf`)에 먼저 고른 사람만 다른 화면인가. 이 기기가 진짜 카드로
 * 다시 계산한 그때의 처음에, 화면에 보이는 사람의 것만 이어 글자까지 같을 때만 그렇다. 모두 고르기 전에 게임을 그만둬, 화면에
 * 보이는 사람의 것이 기록에 없어도 된다. 내 자리에는 내가 보낸 것만 넣어 본다(다 남기지 못했으면 기록에 든 것도). 그러면
 * 기록에서 그때의 처음 자리, 아니면 null
 */
function chosenInOtherOrder(
  input: FairVerifyInput,
  states: readonly { roundNumber: number }[],
  view: string,
): number | null {
  const { game, rules, seed, seat, log, deals, seen } = input;
  const round = roundOfView(view);
  const now = chosenIn(view);
  const kind = now?.kind ?? "continue";
  const start = states.findIndex(
    (state, at) =>
      state.roundNumber === round && kindOf(log[at]?.action) === kind,
  );
  if (round === null || start < 0) return null;
  const before = log
    .slice(0, start)
    .filter((e) => e.seat === seat && !game.byClock?.(e.action)).length;
  const recorded = (s: number): unknown =>
    log.slice(start).find((e) => e.seat === s && kindOf(e.action) === kind)
      ?.action ??
    (kind === "continue" ? CONTINUE : game.anyChoice?.(states[start], s));
  const mine = [...new Set(input.sent.slice(before))]
    .map((action): unknown => JSON.parse(action))
    .filter((action) => kindOf(action) === kind);
  if (input.unsavedAfter !== undefined) mine.push(recorded(seat));
  // 고른 자리가 보이지 않는 게임의 화면은 내가 골랐는지에만 달려 있다.
  const chosen = now
    ? [now.seats.flatMap((on, s) => (on ? [s] : []))]
    : [[], [seat]];
  const same = chosen
    .flatMap((seats) =>
      (seats.includes(seat) ? mine : [undefined]).map((own) =>
        seats.map((s) => ({
          seat: s,
          action: s === seat ? own : recorded(s),
        })),
      ),
    )
    .some((more) => {
      if (more.some(({ action }) => action === undefined)) return false;
      const until = [...log.slice(0, start), ...(more as FairLogged[])];
      const checked = game.check(rules, seed, until, deals, seen);
      return (
        checked.ok &&
        JSON.stringify(game.viewOf(checked.states.at(-1), seat)) === view
      );
    });
  return same ? start : null;
}

/**
 * 보낸 행동에서, 방장이 돌아간 뒤(`from`번째부터) 함께 고르는 때에 잇달아 다시 고른 것을 뺀 것. 기록(`mine`)에 있는 만큼은
 * 남기고, 다르게 골랐으면 기록에 든 쪽을 남긴다. 그 밖의 행동은 건드리지 않는다
 */
function withoutChosenAgain(
  mine: readonly string[],
  sent: readonly string[],
  from: number,
): string[] {
  const kinds = sent.map((action) => kindOf(JSON.parse(action)));
  const kept: string[] = [];
  for (const [i, action] of sent.entries()) {
    const again = i > from && kinds[i] !== null && kinds[i - 1] === kinds[i];
    const at = kept.length;
    if (!again || mine[at] === action) kept.push(action);
    else if (mine[at - 1] === action) kept[at - 1] = action;
  }
  return kept;
}

function idle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * 멘탈 포커 판 검증: 모든 카드가 열린 뒤 행동 기록을 진짜 카드로 다시 돌려
 * ① 모든 행동이 규칙에 맞는지(누가 어겼는지) ② 컴퓨터 수가 같은 컴퓨터·같은 난수로 나오는지
 * ③ 기록 속 내 행동이 내가 보낸 것인지 ④ 게임 중 받은 화면이 다시 계산한 화면과 같은지 본다.
 */
export async function verifyFairLog(
  input: FairVerifyInput,
  onProgress?: (progress: Progress) => void,
): Promise<FairVerdict> {
  const { game, rules, seed, seat, log, deals } = input;
  const checked = game.check(rules, seed, log, deals, input.seen);
  if (!checked.ok) {
    const undone =
      checked.seat === 0 &&
      deckUndoneBy(checked.index, {
        decks: input.released?.decks ?? [],
        log,
        realAction: (action) => {
          const real = game.realAction(action, new Map());
          return game.untimedAction?.(real) ?? real;
        },
      });
    return {
      ok: false,
      seat: undone ? null : checked.seat,
      reason: `기록 ${checked.index + 1}번째: ${undone ? UNDONE_DIFFERS : checked.reason}`,
    };
  }
  const { states } = checked;
  const partial = checked.upTo < log.length;
  const done = log.slice(0, checked.upTo);
  const stopped = firstUnopened(deals);
  const hostRounds: HostRounds = input.hostRounds ?? {
    last: lastRoundOf(input.seen),
    finished: new Set(),
  };
  let unchecked: string | undefined;
  // 게임 끝: 다시 계산이 멈춘 판은 그만둔 게임의 마지막 판(끝까지 치지 않은 판)이어야 한다.
  if (partial && !input.inFlight) {
    const finished = unopenedRoundProblem({
      deals,
      log,
      rounds: hostRounds,
      watchedFrom: input.watchedFrom ?? 1,
    });
    const { released } = input;
    const verdict = judgeUnopened({
      round: stopped,
      gave: (released?.releases ?? []).filter((r) => r.all).map((r) => r.round),
      finished,
      owing: released?.owing(stopped) ?? [],
      shuffling: released?.shuffling(stopped) ?? null,
      away: released?.away ?? [],
      stopped: released?.stopped ?? [],
      oneRound: released?.oneRound === true,
      nameOf: (s) => released?.nameOf(s) ?? "",
    });
    if (!verdict.ok) return verdict;
    unchecked = verdict.unchecked;
    // 그만둔 게임 끝 화면의 쌓인 값(점수·순위)은 다시 계산한 마지막 상태 그대로여야 한다. 끝난 판이 열리지 않았거나 이 기기가
    // 처음부터 지켜보지 않은 판에서 멈췄으면(새로고침 앞 판) 견줄 상태가 없어 보지 않는다.
    if (
      endsWithRetire(log) &&
      input.finalView !== undefined &&
      finished === null &&
      stopped >= (input.watchedFrom ?? 1)
    ) {
      const standing = standingProblem({
        game,
        rules,
        seed,
        seat,
        verified: states.at(-1),
        finalView: input.finalView,
      });
      if (standing) return { ok: false, seat: 0, reason: standing };
    }
  }

  // 사람이 보낸 것이 아닌 기록(방장 시계·방장 기기가 넣은 것)은 게임이 따로 본다(지어낸 청구, 뺀 발표 등)
  if (game.unsigned)
    for (const [index, entry] of done.entries()) {
      if (!game.byClock?.(entry.action)) continue;
      const problem = game.unsigned(states[index], entry, index);
      if (problem)
        return {
          ok: false,
          seat: 0,
          reason: `기록 ${index + 1}번째: ${problem}`,
        };
    }
  if (!partial) {
    const problem = game.unsignedDone?.(states[log.length]) ?? null;
    if (problem) return { ok: false, seat: 0, reason: problem };
  }

  if (input.bot) {
    const botRng = createRng(seed ^ 0x2545f491);
    for (const [index, entry] of done.entries()) {
      if (game.byClock?.(entry.action)) continue;
      if (input.botSeats.has(entry.seat) && !entry.bot)
        return {
          ok: false,
          seat: 0,
          reason: `기록 ${index + 1}번째: 컴퓨터 자리를 사람이 뒀어요.`,
        };
      if (!entry.bot) continue;
      const state = states[index];
      if (!state) break;
      const cards = deals.get(state.roundNumber)?.cards ?? new Map();
      const view = game.viewOf(state, entry.seat);
      const decided = input.bot.decide(view, botRng);
      const expected = game.annotate ? game.annotate(view, decided) : decided;
      if (
        JSON.stringify(game.realAction(expected, cards)) !==
        JSON.stringify(game.realAction(entry.action, cards))
      )
        return {
          ok: false,
          seat: 0,
          reason: `기록 ${index + 1}번째: 컴퓨터가 둘 수와 달라요(방장이 컴퓨터를 조종했어요).`,
        };
      if (index % 8 === 0) await idle();
    }
  }

  // 다시 계산하지 못한 뒤쪽(끝까지 치지 않은 판)의 내 행동도 내가 보낸 차례 그대로여야 한다. 방장이 내 수를
  // 지어내 판을 끝까지 친 것처럼 꾸미지 못한다. 끝까지 다시 계산했으면 빠진 내 행동도 없어야 한다(그만두기에 밀린 것만
  // 괜찮다, `cutOffByRetire`).
  const mine = log
    .filter((e) => e.seat === seat && !game.byClock?.(e.action))
    .map((e) =>
      JSON.stringify(game.sentForm ? game.sentForm(e.action) : e.action),
    );
  const { sent, unsavedAfter } = input;
  const { screens: keptScreens, moves: keptMoves } = input.kept ?? {
    screens: Number.POSITIVE_INFINITY,
    moves: Number.POSITIVE_INFINITY,
  };
  const asSent = (mine: readonly string[], sent: readonly string[]) =>
    JSON.stringify(sent.slice(0, mine.length)) === JSON.stringify(mine) &&
    (partial ||
      (input.inFlight && !(endsWithRetire(log) && !input.restored)) ||
      sent.length === mine.length ||
      cutOffByRetire(input, states, sent.slice(mine.length)));
  // 보낸 행동의 결과가 오기 전에는 다음 행동을 보내지 않으므로, 끝난 기록에 없는 행동은 많아야 하나다
  const forgot = (kept: readonly string[], sent: readonly string[]) =>
    (input.inFlight || sent.length - kept.length <= 1) && asSent(kept, sent);
  // 되살린 마지막 행동이 거절된 것을 남기지 못했을 수 있어, 그 행동을 뺀 것과도 견준다
  const unrefused = sent.filter((_, i) => i + 1 !== unsavedAfter);
  /** 다시 이어진 뒤의 것에서 함께 고르는 때에 고른 차례만 다르다 */
  const wentBack = input.relinked === true && input.kept !== undefined;
  const asRecorded =
    asSent(mine, sent) ||
    withoutUnsaved(mine, unsavedAfter).some(
      (kept) => forgot(kept, sent) || forgot(kept, unrefused),
    );
  let reordered =
    !asRecorded &&
    wentBack &&
    asSent(mine, withoutChosenAgain(mine, sent, keptMoves));
  // 기록에 그 행동이 있으면 위에서 이미 맞는다
  const skipped =
    !asRecorded &&
    !reordered &&
    input.lastSkipped === true &&
    asSent(mine, sent.slice(0, -1));
  if (!asRecorded && !reordered && !skipped) {
    const differs = mine.findIndex((action, i) => action !== sent[i]);
    const at = differs < 0 ? Math.min(mine.length, sent.length) : differs;
    // 다 남기지 못했으면 그 뒤로는 몇 번째 행동인지 알 수 없다.
    const known = input.kept
      ? Math.min(keptMoves, (unsavedAfter ?? Number.POSITIVE_INFINITY) - 1)
      : keptMoves;
    return {
      ok: false,
      seat: at < known ? 0 : null,
      reason: SENT_MISMATCH,
    };
  }
  const choseAgain = skipped || input.withdrew === true;

  // 받은 화면이 다시 계산한 화면 중에 차례대로 있어야 한다. 게임 중이거나 끝까지 다시 계산하지 못했으면, 마지막 다시
  // 계산한 화면 뒤로 받은 것은 그 뒤의 진행이므로 건너뛴다. 끝까지 다시 계산한 게임 끝에는 그런 화면이 없다(끝 화면 뒤에
  // 방장이 다른 끝 화면을 더 보냈다). 새로고침한 기기는 처음 받은 화면부터 이 기록보다 뒤일 수 있어(마지막 턴에
  // 새로고침), 게임 중에는 첫 화면을 못 찾아도 게임 끝 검증에 맡긴다. 끝까지 다시 계산한 판(`complete`까지)의 화면은
  // 언제나 있어야 한다.
  const replayed = states.map((s) => JSON.stringify(game.viewOf(s, seat)));
  // 패를 모르는 판에서 멈췄으면 그 앞 판까지, 게임 중이면 지금 판의 앞 판까지는 끝까지 다시 계산했다.
  const reached = states.length === 0 ? 0 : roundAt(states.at(-1));
  const complete = partial
    ? Math.min(reached, stopped - 1)
    : input.inFlight
      ? reached - 1
      : Number.POSITIVE_INFINITY;
  const more = partial || input.inFlight === true;
  // 이 게임의 화면에 판 번호가 있는가(원카드는 한 게임이 한 판이라 없다). 받은 화면이 아니라 이 기기가 만든 화면으로 본다.
  const first = states[0] ?? game.initial?.(rules, seed);
  const numbered =
    first !== undefined &&
    roundOfView(replayed[0] ?? JSON.stringify(game.viewOf(first, seat))) !==
      null;
  /** 받은 화면마다 다시 계산한 화면에서 찾은 자리. 그 뒤의 진행이면 마지막 자리다(진짜 자리보다 뒤일 수 없다) */
  const where: number[] = [];
  let cursor = 0;
  /** 기록 뒤로 내가 「다음 판」을 눌렀는가 */
  const asked =
    unsavedAfter !== undefined ||
    sent.slice(mine.length).includes(JSON.stringify(CONTINUE));
  const lastLink = input.links?.at(-1) ?? 0;
  /**
   * 시간을 재는 게임에서 방장이 앞자리로 돌아오면 모두 전과 같이 두어도 누른 때가 달라진다. 이어지기 전에 받은 화면은 누른
   * 때에 따라 달라지는 칸만 빼고 차례까지 같아야 하고, 이어진 뒤 처음 적은 화면은 글자까지 같은 것이 앞에 있어야 한다. 그
   * 자리, 아니면 null
   */
  const pressedLater = (i: number): number | null => {
    const { untimedView } = game;
    if (!untimedView) return null;
    const view = input.seen[i] as string;
    const plain = (text: string) =>
      JSON.stringify(untimedView(JSON.parse(text)));
    const back = input.links?.includes(i) ? replayed.indexOf(view) : -1;
    if (back >= 0) return back;
    if (i >= lastLink) return null;
    const mine = plain(view);
    // 이어진 뒤 처음 적은 화면은 앞에서 찾는다. 방장이 다시 돌아왔으면 그 화면도 이어지기 전에 받은 것이다
    const from = input.links?.includes(i) ? 0 : cursor;
    const at = replayed.findIndex((r, n) => n >= from && plain(r) === mine);
    return at < 0 ? null : at;
  };
  /** 다시 계산한 화면 뒤의 진행에 들어섰다 */
  let beyond = false;
  for (const [i, view] of input.seen.entries()) {
    // 앞자리로 돌아온 화면은 처음부터 찾고, 그 뒤의 화면은 거기서부터 이어진다. 앞에 받은 화면도 모두 기록에 있어야 한다.
    // 같은 화면이 여럿이면 맨 앞의 것으로 본다: 뒤의 화면이 이어질 자리가 하나라도 있으면 거기서도 이어진다.
    const back = input.rewinds?.includes(i) ? replayed.indexOf(view) : -1;
    if (back >= 0) {
      beyond = false;
      cursor = back;
      where[i] = back;
      continue;
    }
    if (!beyond) {
      const found = replayed.indexOf(view, cursor);
      if (found >= 0) {
        cursor = found;
        where[i] = found;
        continue;
      }
      // 새로고침한 기기의 첫 화면은 이 기록보다 뒤일 수 있다. 그 뒤로 받은 것도 마찬가지다.
      if (i === 0 && input.inFlight && input.restored) break;
      beyond =
        partial ||
        (more &&
          (cursor === replayed.length - 1 ||
            endsRoundAs(input, replayed.at(-1) ?? "null", view, asked)));
    }
    const round = roundOfView(view);
    if (!beyond || (numbered && !(isRound(round) && round > complete))) {
      const at =
        ((wentBack && i >= keptScreens) || (input.relinked && i < lastLink)
          ? chosenInOtherOrder(input, states, view)
          : null) ?? (wentBack && i >= keptScreens ? pressedLater(i) : null);
      if (at !== null) {
        reordered = true;
        beyond = false;
        // 새 판의 화면도 처음부터 다시 온다
        cursor = at;
        where[i] = at;
        continue;
      }
      return {
        ok: false,
        seat: i < keptScreens ? 0 : null,
        reason: `게임 중 받은 ${i + 1}번째 화면이 진짜 카드로 다시 계산한 것과 달라요.`,
      };
    }
    // 다음 판을 끝까지 치기 전에는 쌓인 값(점수·순위)이 확인한 판까지 그대로다. 처음부터 지켜본 판만 견준다(위 끝 화면과 같다).
    if (
      !input.inFlight &&
      round === complete + 1 &&
      round >= (input.watchedFrom ?? 1) &&
      !hostRounds.finished.has(round) &&
      standingProblem({
        game,
        rules,
        seed,
        seat,
        verified: states.at(-1),
        finalView: JSON.parse(view),
      })
    )
      return {
        ok: false,
        seat: i < keptScreens ? 0 : null,
        reason: `게임 중 받은 ${i + 1}번째 화면의 점수가 확인한 판까지의 점수와 달라요.`,
      };
    where[i] = Math.max(0, replayed.length - 1);
  }

  if (input.released) {
    const verdict = releaseProblem({
      ...input.released,
      untimedView: game.untimedView,
      states,
      replayed,
      log,
      byHost: (s) => s === 0 || input.botSeats.has(s),
      realAction: (action) => game.realAction(action, new Map()),
      ending: game.ending,
      complete,
    });
    if (!verdict.ok) return verdict;
    unchecked = joinUnchecked(unchecked, verdict.unchecked);
  }
  unchecked = joinUnchecked(
    unchecked,
    checked.unchecked,
    reordered ? SCREENS_DIFFER : null,
    choseAgain ? CHOSE_AGAIN : null,
  );

  if (!input.inFlight) {
    const { rejections = [] } = input;
    const placeOf = screenFinder(replayed);
    for (const rejection of rejections) {
      const { saw, screen } = rejection;
      const place = saw === null && screen !== null ? await placeOf(screen) : 0;
      const problem = rejectionProblem(rejection, {
        log,
        mineBefore: (at) =>
          log
            .slice(0, at)
            .filter((e) => e.seat === seat && !game.byClock?.(e.action)).length,
        unsaved: input.unsavedAfter !== undefined,
        where,
        place,
        acceptsAt: (at, action) => {
          const state = states[at];
          if (!state) return null;
          return game.accepts(state, seat, action, cardsOf(deals, state));
        },
      });
      if (problem) return { ok: false, seat: 0, reason: problem };
    }
    if (rejections.some((r) => r.at === null))
      unchecked = joinUnchecked(unchecked, REJECTION_UNREAD);
  }
  const last = partial ? undefined : states[log.length];
  onProgress?.({
    opened: stopped - 1,
    complete,
    ...(last ? { last: game.viewOf(last, seat) } : {}),
  });
  return unchecked ? { ok: true, unchecked } : { ok: true };
}
