import { createRng } from "@game/core";
import type {
  FairLogged,
  Incident,
  KeptHeard,
  KeyRelease,
  LateView,
  PartySnapshot,
  SeededTestRandom,
  ToldQuery,
} from "@game/fair-play";
import { type Clock, realClock } from "@game/fair-play/clock";
import { sealsDevice, UNDONE_DIFFERS } from "@game/fair-play/key-release";
import type {
  Action,
  GameEvent,
  MatchState,
  PlayerView,
  PresetDeal,
  RuleSet,
} from "@game/mighty-engine";
import type { MatchHost, Snapshot, SubmitResult } from "@/game/host";
import {
  type GameKit,
  isUnsigned,
  type KitLoggedAction,
  type VerifyContext,
} from "@/game/kit";
import { QUIT_STATUS } from "@/game/quit-end";
import { stoppedView } from "@/game/stopped-view";
import type { ArchiveSource } from "@/review/recorder";
import { serializeDeals } from "@/review/replay";
import { AskWhileDealing } from "./ask-while-dealing";
import {
  type AuditResult,
  HOST_LEFT_UNREAD,
  type HostLeft,
  isHostLeftFailure,
  joinUnchecked,
  OWN_OFFLINE_UNREAD,
} from "./audit-text";
import { botCheckFor, lobbyBotPlan } from "./bot-plan";
import { firstChosen, kindOf } from "./chosen-together";
import {
  type ClaimsResolved,
  SHOUT_ANNOUNCE_UNSURE,
  SHOUT_TIME_UNSURE,
} from "./claim";
import { ClaimHub, type OrderDoubt, type ScreenArrival } from "./claim-hub";
import { watchFairDevice } from "./diag";
import { FAIR_TABLE_MISSING, type KitFairSeat } from "./fair-table";
import {
  endsWithRetire,
  type FairVerdict,
  type FairVerifyInput,
  type Progress,
  SCREENS_DIFFER,
  SENT_MISMATCH,
  SHOUTS_UNORDERED,
  TIMES_DIFFER,
  verifyFairLog,
} from "./fair-verify";
import {
  commit,
  deriveSeed,
  newSecret,
  type SeedResult,
  tokenProof,
} from "./fairness";
import {
  type FoldSeen,
  type FoldWitness,
  foldSeen,
  foldTally,
} from "./fold-tally";
import type { FoldedNotice } from "./folded-start";
import { HeldFairs } from "./held-fair";
import { isWellFormed } from "./host-message-shape";
import { firstUnmatched, type HostReturn, sentInLog } from "./host-returns";
import { maxViewChars } from "./host-view-size";
import {
  type Refusal,
  refusalStatement,
  verifyHostProof,
  welcomeStatement,
} from "./identity";
import { whenKeysCome } from "./keys-come";
import { MissedFair } from "./missed-fair";
import {
  type AuditReport,
  accusedSeat,
  type ChatMessage,
  type Commitment,
  type FairMessage,
  type Folded,
  fairGameOf,
  type GuestMessage,
  gameOf,
  type HostMessage,
  hostIsOutdated,
  type IncidentReport,
  isFairMessage,
  isHostMessage,
  keepDirect,
  type LobbyState,
  ofOtherGame,
  type Reveal,
  tagFair,
  untagFair,
} from "./protocol";
import {
  type Rejection,
  refutes,
  screenPrint,
  tellsRejectAt,
} from "./rejection";
import { type SameDevice, sameDevice } from "./same-device";
import {
  changedCommitment,
  guestSeatOf,
  holdStart,
  type StartFacts,
  startFactsOf,
  strayCommitment,
  vacatedIn,
} from "./start-facts";
import {
  ArrivalBook,
  arrivalsByState,
  type Moment,
  spentOf,
  witnessTimes,
} from "./time-witness";
import { connectionFingerprints, randomId, type Transport } from "./transport";

/** 다른 게임의 방에 들어왔을 때 알리는 글. 화면들이 이 글로 오류 화면을 고른다(글을 바꾸면 함께 바뀌게 상수 하나) */
export const OTHER_GAME_ROOM = "다른 게임의 방이에요.";

/** 첫 화면의 규칙이 시작할 때 들은 것과 다르다 */
export const OTHER_RULES =
  "방장이 게임을 시작할 때 알린 것과 다른 규칙으로 진행했어요.";

/** 암호화방이라고 들었는데 함께 섞지 않고 첫 화면이 왔다 */
export const NOT_FAIR = "방장이 암호화방이라고 알리고 일반방으로 진행했어요.";

/** 이번 게임의 시작을 들은 것이 남아 있지 않거나, 이 방의 앞 게임을 끝까지 보지 못했다(`startUnheard`) */
export const START_UNHEARD =
  "이 방에서 시작부터 끝까지 확인하지 못한 게임이 있을 수 있어요.";

/** 새로고침하기 전에 찾은 부정이 어느 게임의 것인지 모른다(`foundBefore`) */
const FOUND_BEFORE =
  "새로고침하기 전에 찾은 문제가 이 게임의 것인지 알 수 없어요.";

/** 새로고침하기 전의 진행을 탭에 다 남기지 못했다(`FairSaved.unsaved`) */
export const NOT_SAVED =
  "이 기기에 게임 진행을 다 저장하지 못한 채 새로고침해서 모두 확인하지는 못했어요.";

/** 새로고침하기 전에 보낸 행동이 탭에 남아 있지 않다(저장하지 못했거나, 행동을 남기지 않던 예전 화면에서 새로고침했다) */
export const MOVES_LOST = "새로고침하기 전에 내가 한 행동은 확인하지 못했어요.";

/** 끊긴 적이 있는 게임의 기록에 내 행동이 없다(그동안 컴퓨터가 대신 둔 수는 있을 수 있다) */
const SENT_MISSING = "내가 보낸 행동이 기록에서 빠졌거나 바뀌었어요.";

const commitChanged = (seat: number) =>
  `${seat}번 자리 약속이 시작 때와 달라요.`;

/** 방장이 공개한 끝 기록의 모양이 틀려 다시 계산하지 못했다 */
export const UNREADABLE_END = "방장이 공개한 끝 기록을 읽을 수 없어요.";

/** 방장이 공개한 비밀 값의 모양이 틀렸다 */
const UNREADABLE_SEED = "방장이 공개한 비밀 값을 읽을 수 없어요.";

/** 기록을 끝까지 다시 계산하지 못해 게임이 끝났는지 알 수 없다 */
export const END_UNKNOWN =
  "기록을 끝까지 다시 계산하지 못해 게임이 끝까지 진행됐는지 확인하지 못했어요.";

/** 다시 섞은 카드가 모두에게 열린 카드였는지 게임이 끝날 때까지 다 보지 못했다 */
const REFILL_UNSEEN =
  "버린 카드가 다 열리지 않아 다시 섞은 더미를 확인하지 못했어요.";

/** 방장과 내내 이어져 있었는데 다시 청한 것이 제때 오지 않았다. 늦게 보냈을 수도 있어 내가 받지 못했다고만 말한다 */
const REFILL_UNANSWERED =
  "방장에게 놓친 카드 값을 다시 받지 못해 다시 섞은 더미를 확인하지 못했어요.";

/** 끝나지 않은 기록을 공개한 방장이 다음 게임을 시작했다 */
export const LEFT_MIDWAY =
  "방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.";

/**
 * 게임 중에 방장이 나를 뺀 까닭(`removedByHost`). `hidden`은 끝 기록을 받지 못했을 때, `midway`는 받은 기록에서 게임이
 * 끝나지 않았을 때의 글이다
 */
const REMOVED = {
  leftBehind: {
    hidden:
      "방장이 판 끝 기록을 공개하지 않고 나를 뺀 채 새 게임을 시작했어요.",
    midway: LEFT_MIDWAY,
  },
  kicked: {
    hidden: "방장이 판 끝 기록을 공개하지 않고 나를 내보냈어요.",
    midway: "방장이 끝나지 않은 게임을 두고 나를 내보냈어요.",
  },
  otherGame: {
    hidden: "방장이 판 끝 기록을 공개하지 않고 다른 게임을 시작했어요.",
    midway: "방장이 끝나지 않은 게임을 두고 다른 게임을 시작했어요.",
  },
};

/** 게임을 하다 새로고침했는데 방장이 다시 받지 않았다(`tellRefused`) */
export const UNSEEN =
  "게임을 하다 새로고침한 뒤 방에 다시 들어가지 못해, 게임의 끝을 확인하지 못했어요.";

/** 다시 이어진 방장이 놓친 화면을 다시 보내기를 기다리는 시간. 화면은 환영 바로 뒤에 오므로 느린 기기에도 넉넉하다 */
const LOST_SCREEN_WAIT_MS = 30_000;

/** 끝 결과를 내기 전에, 받은 외침 발표의 순서를 맞춰 보는 해시를 기다리는 시간 */
const ORDER_WAIT_MS = 5_000;

/** 돌아온 방에서 다시 누른 행동을, 전에 이 행동 바로 앞에 본 화면이 올 때까지 맡아 두는 시간. 다른 사람이 다시 고를 만큼 둔다 */
const HOLD_MS = 15_000;

/** 보낸 행동의 결과를 기다린 끝: 들었다, 방장이 이어진 채 답하지 않는다, 방장이 없어 들을 수 없다 */
type Answer = "answered" | "silent" | "gone";

/**
 * 끝내기가 결과를 정했는데, 그 앞에 보낸 내 행동이 기록에 없다. 방장이 끝난 뒤에야 받았다고 답했거나, 답을 듣기 전에
 * 방장이 나갔다. 정말 늦게 닿았는지 참가자는 알 수 없다
 */
export const UNANSWERED_END =
  "마지막에 보낸 행동이 게임이 끝나기 전에 방장에게 닿았는지 알 수 없어요.";

/**
 * 나를 기다리던 중에 끝내 내가 졌는데, 내 기기는 끊긴 줄 몰랐다. 기다리지 않고 끝내기는 방장 화면에 그 사람이 끊긴 것으로
 * 보일 때만 나오지만, 정말 그렇게 보였는지 참가자는 알 수 없다. `outcome`은 그 게임의 결과(`GameKit.quitOutcome`)
 */
const endedOnMe = (
  outcome = "나를 기다리던 중에 게임이 끝나 내가 진 것으로 됐어요.",
) => `${outcome} 방장 쪽에서 내 연결이 끊긴 것으로 보였을 수도 있어요.`;

export type { AuditResult };

/** 어느 게임의 어떤 결과인가 */
export interface AuditAbout {
  /** 이 방에서 몇 번째 게임의 결과인가. 어느 게임의 것인지 모르면 null */
  gameNo: number | null;
  /** 게임에서 빠지거나 방에 들어가지 못해 알리는 것이다. 끝 기록을 본 결과가 아니고, 앞서 알린 것을 다시 보이기도 한다 */
  refused: boolean;
}

/** 기록을 확인하기 시작한 때의 내 자리와 함께 앉은 사람. 확인하는 동안 방을 나가거나 새 자리에 앉아도 그대로다 */
export interface AuditPlace {
  seat: number | null;
  lobby: LobbyState | null;
}

/** 게임 하나의 결과로 알린 것 */
export interface ToldResult {
  gameNo: number;
  result: AuditResult;
}

/** 행동을 처음 보낼 때 방이 적어 두는 것 */
interface SentContext {
  /** 그때 열쇠를 공개한 섞기의 번호(`KitFairSeat.keyDeal`) */
  deal: number | null;
  /** 보낸 때 */
  sentAt: number;
  /** 그 행동으로 내는 카드(`KitFairSeat.playedBy`) */
  cards?: string[];
}

/**
 * 보낸 행동 하나와 그때의 상황. 한데 둔다: 따로 두면 거절로 행동을 뺄 때 짝이 어긋나, 앞 판의 행동을 이 판의 것으로
 * 알고 아직 내지 않은 카드의 열쇠를 공개할 수 있다
 */
export interface SentAction {
  /** 보낸 행동(JSON) */
  action: string;
  /** 행동마다 새로 짓는 이름. 다시 보내도 같다 */
  id: string;
  /** 처음 보낼 때 보고 있던 화면(JSON). 크기가 커서 맨 끝 행동에만 둔다 */
  screen: string | null;
  /** 그때까지 받은 화면 수. 새로고침 전에 보냈으면 null(받은 화면 목록은 새로고침하면 사라진다) */
  saw: number | null;
  /** 그 화면이 방장이 알린 몇 번째 걸음의 것인지. 걸음을 세지 않는 일반방이거나 예전 판이 남긴 행동이면 없다 */
  step?: number;
  /** 이 행동이 기록에 든 것을 처음 본 화면의 걸음. 아직 보지 못했으면 없다 */
  done?: number;
  /** 예전 판이 남긴 행동이면 없다 */
  context?: SentContext;
  /** 화면에서 고른 그대로(JSON, 카드 이름). 보낸 것과 다를 때 맨 끝 행동에만 둔다 */
  picked?: string;
}

/** 돌아온 방장과, 그 방장에게 없을 수 있는 행동·발표(`ClaimsResolved`의 자리, `to` 앞까지) */
interface Returned extends HostReturn {
  readonly lost: ReadonlySet<SentAction>;
  readonly claims: { readonly from: number; readonly to: number };
}

/** 돌아온 방장의 첫 화면을 앞서 본 적이 없어, 그대로 남은 화면을 아직 모른다 */
interface Unplaced {
  readonly kept: null;
  readonly seen: number;
  /** 그때까지 보낸 행동과 들은 발표 수 */
  readonly sent: readonly SentAction[];
  readonly to: number;
}

/** 보낸 행동으로 낸 카드. 예전 판이 남긴 행동에는 적혀 있지 않아 행동에 적힌 카드로 본다 */
function cardsOf({ action, context }: SentAction): readonly string[] {
  if (context?.cards) return context.cards;
  const { card } = JSON.parse(action) as { card?: unknown };
  return typeof card === "string" ? [card] : [];
}

/**
 * 전에 보낸 행동과 지금 고른 행동(JSON)이 같은 것인가. 이미 열린 카드를 고르면 연 카드의 자리(`fairSlots`·`deckSlot`)가
 * 붙지 않는다. 자리가 둘 다 있으면 자리까지 같아야 한다
 */
function sameMove(sent: string, picked: string): boolean {
  if (sent === picked) return true;
  const {
    fairSlots: _,
    deckSlot: __,
    ...bare
  } = JSON.parse(sent) as { fairSlots?: unknown; deckSlot?: unknown };
  return JSON.stringify(bare) === picked;
}

/** 새로고침 전에 보낸 행동과 함께 되살리는 것 */
export interface RestoredMoves {
  /** 남기지 못해 목록에 없는 앞 행동의 수(`FairSaved.lost`) */
  lost?: number;
  keptMoves?: number | undefined;
  withdrew?: boolean | undefined;
  /** 이 게임에서 다 남기지 못한 것이 있어, 목록의 것이 몇 번째 행동인지 모른다 */
  uncounted?: boolean;
  /** 암호화방: 방장의 지난 걸음을 전에 들은 것과 견준 결과 */
  heard?:
    | Pick<KitFairSeat["hostSteps"], "standing" | "lost" | "fromOneLink">
    | undefined;
  /** 이 게임을 하다가 새로고침해 되살린 대국이다 */
  resumed?: boolean;
}

/** 참가자 화면이 아는 대국. 행동은 방장에게 보내고, 방장이 보낸 스냅숏을 받는다 */
export class RemoteMatch<
  View extends { decision: unknown } = PlayerView,
  ActionT = Action,
  Event = GameEvent,
> implements MatchHost<View, ActionT, Event>
{
  private last: View;
  private readonly listeners = new Set<
    (snapshot: Snapshot<View, Event>) => void
  >();
  private readonly pending: Snapshot<View, Event>[] = [];
  /** 받은 화면을 모두 적어 둔다. 판 끝 검증에서 기록을 다시 돌린 화면과 하나하나 맞춰 본다 */
  readonly seen: string[] = [];
  /** 내가 보낸 행동(거절된 것은 뺀다). 새로고침에 대비해 남긴다 */
  readonly outbox: SentAction[] = [];
  /** 방장이 거절한 내 행동. 게임 끝에 거짓 거절인지 다시 계산해 본다(rejection.ts) */
  readonly rejections: Rejection[] = [];
  /** 게임이 끝난 뒤에 처음 거절된 내 행동(JSON) */
  refusedAfterEnd: string | null = null;
  /** 방장 기록 속 내 자리 행동 수(방장이 화면마다 알려 준다). 모르면 null */
  private mine: number | null;
  /** 결과를 기다리는 행동이 기록에 들어가면 될 `mine`. 모르면 null(화면이 오면 결과로 본다) */
  private expectMine: number | null = null;

  constructor(
    readonly seat: number,
    first: Snapshot<View, Event>,
    /** 행동을 방장에게 보낸다. 방장 연결이 없어 보내지 못했으면 false */
    private readonly sendAction: (
      action: ActionT,
      nth: number | undefined,
      /** 행동의 이름과, 다시 보내는 것인지 */
      sending: { id: string; again: boolean },
    ) => boolean,
    /** 보내기 전에 행동을 바꾼다(멘탈 포커: 낼 카드 열쇠 공개, 버릴 카드를 자리 표로). null이면 못 보낸다 */
    private readonly transform?: (action: ActionT) => ActionT | null,
    /** 내 차례가 아니어도 보낼 수 있는 행동(`GameKit.offTurn`) */
    private readonly offTurn?: (view: View, action: ActionT) => boolean,
    /** 첫 화면과 함께 온 기록 속 내 행동 수 */
    firstMine?: number,
    firstLate?: LateView<View>,
    /** 행동과 함께 적어 둘 것 */
    private readonly context?: (action: ActionT) => SentContext,
    /** 방장이 이미 본 자리로 돌아왔을 때. 없으면 보냈던 행동을 다시 보내지 않는다 */
    private readonly back?: {
      /** 전과 똑같은 화면이 다시 왔을 때, 거기서 보냈던 행동을 이 기기가 그대로 다시 보내도 되나 */
      mayRepeat(
        view: View,
        action: ActionT,
        context: SentContext | undefined,
      ): boolean;
      /** 맡아 둔 행동을 더 기다리지 않을 때 부른다. 돌려주는 함수를 부르면 그만둔다 */
      later(run: () => void): () => void;
      /** 누가 도중에 그만둬 끝난 화면인가. 고르던 차례가 지나간 것이 아니다 */
      quit(view: View): boolean;
    },
    firstStep?: number,
  ) {
    this.last = first.view;
    this.mine = firstMine ?? null;
    this.mostMine = firstMine ?? 0;
    this.see(JSON.stringify(first.view), firstLate, firstStep);
    this.lastStep = firstStep;
    this.pending.push(first);
  }

  /** 방장이 이미 본 자리로 돌아갔으면 지금 화면이 `seen`의 몇 번째인가. 새 화면을 받고 있으면 null */
  private replayed: number | null = null;
  /**
   * 방장이 이미 본 자리로 돌아간 뒤 전과 다른 화면을 보냈거나, 방장과 이어진 채로만 받았는데 앞 화면이 다시 왔다. 한 번이라도
   * 그러면 그 뒤로 온 화면은 모두 적는다
   */
  strayed = false;
  /** 방장이 말한 기록 속 내 행동 수 가운데 가장 큰 것 */
  private mostMine: number;
  /** 보낸 행동이 기록에 들면 될 `mine` */
  private readonly nths = new WeakMap<SentAction, number>();
  /** 방장이 돌아간 뒤 이 기기가 다시 보낸 행동. 또 돌아가면 비운다 */
  private readonly repeated = new Set<SentAction>();
  /** 다시 보내 결과를 기다리는, 전에 받아들여진 행동 */
  private retry: SentAction | null = null;
  /** `retry` 가운데, 전에 보냈던 화면이 다시 올 때까지 맡아 둔 것 */
  private held: SentAction | null = null;
  private stopHolding: (() => void) | null = null;
  /** 전에 보낸 것과 같은 행동을 사람이 다시 눌렀다: 화면에서 고른 그대로 */
  private pressed: ActionT | null = null;
  /** 새로고침하기 전에 보낸 행동이 기록보다 둘 이상 많았으면, 그때 기록에 있던 내 행동 수 */
  private restoredKept: number | null = null;
  /**
   * 다시 이어진 방장이 처음 보낸 화면을 보고 방장이 돌아간 것을 알았으면, 그대로 남은 화면 수 가운데 가장 작은 것. 여럿이 함께
   * 고르는 때(`kindOf`)에는 누가 골랐는지가 걸음에 없어, 돌아간 방장이 먼저 고르면 걸음은 그대로고 화면만 다르다
   */
  private shownAgain: number | null = null;
  /** 방장과 다시 이어질 때마다, 그 전에 받은 화면 수 */
  readonly links: number[] = [];

  /** 방장이 지금 보인 자리까지의 화면 수 */
  get place(): number {
    return this.replayed === null ? this.seen.length : this.replayed + 1;
  }

  /** 마지막 화면보다 앞에서 본 화면이면 그 자리와, 그 뒤에 보낸 행동. 아니면 null */
  returnTo(view: View): (HostReturn & { lost: Set<SentAction> }) | null {
    const at = this.seen.lastIndexOf(JSON.stringify(view));
    if (at < 0 || at === this.seen.length - 1) return null;
    const kept = at + 1;
    const lost = this.sentAfter(kept, this.outbox);
    return { kept, seen: this.seen.length, lost };
  }

  /** 마지막에 받은 화면인가 */
  isLastSeen(view: View): boolean {
    return this.seen.at(-1) === JSON.stringify(view);
  }

  /** `sent` 가운데 `kept`번째 화면을 받은 뒤에 보낸 행동 */
  sentAfter(kept: number, sent: readonly SentAction[]): Set<SentAction> {
    return new Set(sent.slice(this.sentSeen[kept - 1]));
  }

  private resumed = false;
  /** 바로 앞에 받은 화면의 걸음 */
  private lastStep: number | undefined;
  /**
   * 새로고침한 기기가 다시 이어진 방장에게서 처음 받은 화면 가운데, 걸음이 바로 앞에 받은 화면보다 앞인 것(`seen`의 자리).
   * 걸음은 이 기기가 들은 것을 센 수다(`HeardSteps`)
   */
  readonly rewinds: number[] = [];

  /**
   * 다시 이어진 방장이 처음 보낸 화면에서 돌아간 것이 보이면 그대로 남은 화면 수. 마지막 화면보다 앞에서 본 것이면 그 화면까지,
   * 본 적 없는 화면이면 함께 고르는 때에 누가 고르기 전까지다(`firstChosen`)
   */
  private keptBy(text: string): number | null {
    const at = this.seen.lastIndexOf(text);
    if (at >= 0) return at < this.seen.length - 1 ? at + 1 : null;
    return firstChosen(this.seen, text);
  }

  /**
   * 방장이 앞으로 돌아간 적이 있으면 그 자리까지 받은 화면 수와 기록에 든 내 행동 수. `steps`는 그대로 남은 걸음 수
   * (`HeardSteps.kept`). 돌아간 적이 없으면 null
   */
  keptUpTo(steps: number | null): { screens: number; moves: number } | null {
    const shown = this.shownAgain;
    if (steps === null && shown === null)
      // 새로고침하기 전에 받은 화면은 모두 돌아가기 전의 것이라 하나도 세지 않는다.
      return this.restoredKept === null
        ? null
        : { screens: 0, moves: this.restoredKept };
    const changed =
      steps === null
        ? -1
        : this.steps.findIndex((step) => (step ?? 0) >= steps);
    const same = Math.min(
      changed < 0 ? this.seen.length : changed,
      shown ?? Number.POSITIVE_INFINITY,
    );
    return {
      screens: this.restoredKept === null ? same : 0,
      moves: Math.min(
        this.restoredKept ?? Number.POSITIVE_INFINITY,
        this.minesSeen[same - 1] ?? 0,
      ),
    };
  }

  /** 결과를 기다리는 행동. 기다리지 않으면 마지막으로 보낸 것 */
  get latest(): SentAction | undefined {
    return this.retry ?? this.outbox.at(-1);
  }

  /**
   * 받은 화면을 새로 적어야 하나. 돌아간 방장이 전과 글자까지 같은 화면을 같은 차례로 보내는 동안은 이미 적었다. 방장과
   * 이어진 채로만 받았으면(`oneLink`) 방장이 돌아갈 일이 없어 모두 적는다
   */
  private isNew(
    text: string,
    resync: boolean,
    oneLink: boolean,
    rewound: boolean,
  ): boolean {
    if (resync) {
      const at = this.seen.lastIndexOf(text);
      const fewer = !rewound && this.mine !== null && this.mine < this.mostMine;
      const back = oneLink && at < this.seen.length - 1;
      if (at < 0 ? fewer : back) this.strayed = true;
      this.repeated.clear();
      this.replayed = at < 0 || this.strayed ? null : at;
      return this.replayed === null;
    }
    const at = this.replayed;
    if (at === null) return true;
    if (this.seen[at + 1] === text) {
      this.replayed = at + 1;
      return false;
    }
    if (this.seen[at] === text) return false;
    if (at < this.seen.length - 1) this.strayed = true;
    this.replayed = null;
    return true;
  }

  /**
   * 같은 차례에 전과 다른 행동을 보낸 적이 있다. 이 게임이 끝날 때까지 풀리지 않고, 암호화방이면 게임 끝을 「문제없음」으로
   * 맺지 않는다(`FairVerifyInput.withdrew`)
   */
  withdrew = false;
  /** 마지막으로 다시 이어진 방장의 지난 걸음 가운데 전에 들은 것과 같은 수. 걸음을 세지 않는 일반방이면 null */
  private standing: number | null = null;
  /** 다시 이어진 방장이 걸음을 잃어 없을 수 있는 행동. 그 방장에게 보내면 뺀다 */
  private readonly beforeRelink = new WeakSet<SentAction>();

  /** 고른 화면이나 기록에 든 걸음이 다시 이어진 방장에게 남아 있으면 방장에게 없는 행동이 아니다 */
  private noteAbsent(entry: SentAction, standing: number): void {
    if ((entry.step ?? -1) >= standing || (entry.done ?? -1) >= standing)
      this.beforeRelink.add(entry);
  }

  /** 다시 이어진 방장에게 이 행동이 없다고 볼 수 있나. 남아 있는 걸음에서 이미 기록에 든 것을 봤으면 아니다 */
  private mayWithdraw(entry: SentAction): boolean {
    const { standing } = this;
    if (standing === null || !this.beforeRelink.has(entry)) return false;
    return entry.done === undefined || entry.done >= standing;
  }

  /** 돌아온 방장이 그 차례의 화면을 다시 보여 준 행동. 방장이 또 돌아오면 비운다 */
  private shownTurnOf: SentAction | null = null;

  /** 마지막 행동을 고른 차례가 다시 왔으면 적어 둔다 */
  private noteTurn(): void {
    const last = this.outbox.at(-1);
    if (last && this.last.decision !== null) {
      if (
        this.mayWithdraw(last) &&
        this.nths.get(last) === (this.mine ?? 0) + 1
      )
        this.shownTurnOf = last;
    } else if (this.lastSkipped && !this.back?.quit(this.last)) {
      // 그 차례가 지나갔다. 다르게 고른 것과 같다.
      this.outbox.pop();
      this.withdrew = true;
    }
  }

  /** 다시 보냈다가 거절됐지만 전에 기록에 든 적이 있어 목록에 남긴 행동 */
  private readonly refusedAgain = new WeakSet<SentAction>();

  /** 이 행동을 지금 방장에게 보냈으니, 이제 방장에게 없던 것으로 보지 않는다 */
  private noteHanded(entry: SentAction): void {
    this.beforeRelink.delete(entry);
    this.refusedAgain.delete(entry);
    this.shownTurnOf = null;
  }

  /**
   * 마지막 행동은 돌아온 방장에게 없었고, 그 차례가 다시 왔을 때 아무것도 고르지 않았다. 시간이 지나면 넘어가는 차례(나이롱뽕
   * 응답 창)에서 그렇다
   */
  get lastSkipped(): boolean {
    const last = this.outbox.at(-1);
    return (
      last !== undefined &&
      !this.inFlight &&
      this.shownTurnOf === last &&
      (this.nths.get(last) ?? 0) > (this.mine ?? 0)
    );
  }

  /** 이 화면(`step`)의 기록에 든 내 행동마다, 처음 본 걸음을 적어 둔다 */
  private noteDone(step: number | undefined): void {
    if (step === undefined) return;
    for (const entry of this.outbox) {
      const nth = this.nths.get(entry);
      if (nth !== undefined && nth <= (this.mine ?? 0)) entry.done ??= step;
    }
  }

  /** 돌아간 방장의 기록에서 내 다음 차례에 있던 행동 */
  private sentNext(): SentAction | undefined {
    const { mine } = this;
    if (mine === null || this.replayed === null) return undefined;
    return this.outbox.find(
      (s) => s.saw !== null && this.nths.get(s) === mine + 1,
    );
  }

  /**
   * 이 행동을 다시 보낼 화면이 왔나: 전에 이 행동이 기록에 들기 바로 앞에 본 화면. 보냈던 화면에서 바로 보내면, 여럿이 함께
   * 고르는 때에 다른 사람의 행동보다 먼저 닿아 차례가 달라진다
   */
  private placeOf(entry: SentAction): "before" | "here" | "past" {
    const { replayed } = this;
    if (replayed === null) return "past";
    const nth = this.nths.get(entry) ?? 0;
    const after = this.minesSeen.findIndex((mine) => mine >= nth);
    const place = (after < 0 ? this.seen.length : after) - 1;
    if (this.seen[place] === this.seen[replayed]) return "here";
    return replayed < place ? "before" : "past";
  }

  private repeat(): void {
    if (this.stopped !== null) return;
    const { held } = this;
    if (held) {
      // 전과 다른 화면이 왔으면 맡아 둔 것은 보낼 자리가 없다. 사람이 이 화면을 보고 다시 고른다.
      if (this.replayed === null) this.settle();
      else if (this.placeOf(held) !== "before") this.sendOnceMore(held, false);
      return;
    }
    if (this.inFlight) return;
    const entry = this.sentNext();
    if (!entry || this.placeOf(entry) !== "here" || this.repeated.has(entry))
      return;
    const action = JSON.parse(entry.action) as ActionT;
    if (!this.back?.mayRepeat(this.last, action, entry.context)) return;
    this.repeated.add(entry);
    this.sendOnceMore(entry, true);
  }

  private sendOnceMore(entry: SentAction, again: boolean): void {
    this.stopHolding?.();
    this.held = null;
    this.retry = entry;
    this.noteHanded(entry);
    const action = JSON.parse(entry.action) as ActionT;
    const sentAt = this.context?.(action).sentAt;
    if (entry.context && sentAt !== undefined)
      entry.context = { ...entry.context, sentAt };
    this.inFlight = true;
    this.expectMine = this.nths.get(entry) ?? null;
    this.undelivered = !this.sendAction(action, this.expectMine ?? undefined, {
      id: entry.id,
      again,
    });
  }

  /** 못 연 카드를 빼고 받은 화면(`seen`의 자리)과, 그 뒤에 카드가 다 열렸으면 다시 만드는 함수 */
  private readonly late = new Map<number, LateView<View>>();

  /** `seen`의 화면마다 그때 기록에 든 내 행동 수 */
  private readonly minesSeen: number[] = [];
  /** `seen`의 화면마다, 그때까지 보내 결과를 받은 내 행동 수 */
  private readonly sentSeen: number[] = [];
  /** `seen`의 화면마다 방장이 알린 몇 번째 걸음의 것인지. 걸음을 세지 않는 일반방이면 모른다 */
  private readonly steps: (number | undefined)[] = [];

  private see(text: string, late?: LateView<View>, step?: number): void {
    if (late) this.late.set(this.seen.length, late);
    this.seen.push(text);
    this.minesSeen.push(this.mine ?? 0);
    const { inFlight, latest, outbox } = this;
    const waiting = inFlight && latest ? outbox.indexOf(latest) : -1;
    this.sentSeen.push(waiting < 0 ? outbox.length : waiting);
    this.steps.push(step);
  }

  /** 암호화방 검증에 쓸 받은 화면: 가리고 받은 화면은 이제 열린 카드로 채운다(아직 못 열었으면 받은 그대로) */
  seenOpened(): string[] {
    return this.seen.map((view, i) => {
      const opened = this.late.get(i)?.() ?? null;
      return opened ? JSON.stringify(opened) : view;
    });
  }

  /** 화면에 보일 것. 도중에 끝난 게임이면 끝낸 화면이다 */
  current(): View {
    return this.stopped ?? this.last;
  }

  /** 방장이 마지막으로 보낸 화면(기록과 맞춰 볼 것) */
  received(): View {
    return this.last;
  }

  private stopped: View | null = null;

  /** 게임이 도중에 끝났다. 그 화면을 보이고 더 두지 못하게 한다 */
  stop(view: View): void {
    this.stopped = view;
    this.show({ view, events: [] });
  }

  private show(snapshot: Snapshot<View, Event>): void {
    if (this.listeners.size === 0) this.pending.push(snapshot);
    for (const l of this.listeners) l(snapshot);
  }

  drain(): Snapshot<View, Event>[] {
    return this.pending.splice(0);
  }

  /** 결과는 방장 엔진이 정한다. 거절되면 `rejected` 메시지로 알려 온다 */
  submit(action: ActionT): SubmitResult {
    if (this.stopped !== null) return { ok: false, error: QUIT_STATUS };
    if (this.last.decision === null && !this.offTurn?.(this.last, action))
      return { ok: false, error: "지금은 차례가 아니에요." };
    // 보낸 행동의 결과(다음 화면이나 거절)가 오기 전에는 다음 행동을 보내지 않는다.
    // 멘탈 포커에서는 낼 카드 열쇠를 공개하므로, 두 번 누르면 두 번째 카드까지 드러난다.
    if (this.inFlight)
      return { ok: false, error: "앞 행동을 처리하는 중이에요." };
    const outgoing = this.transform ? this.transform(action) : action;
    if (outgoing === null)
      return { ok: false, error: "지금은 할 수 없어요(섞고 나누는 중)." };
    const text = JSON.stringify(outgoing);
    const id = randomId();
    const context = this.context ? { context: this.context(outgoing) } : {};
    const saw = this.replayed === null ? this.seen.length : this.replayed + 1;
    const step = this.steps[saw - 1];
    const nth = this.mine === null ? null : this.mine + 1;
    const turn = this.outbox.findIndex((s) => this.nths.get(s) === nth);
    const same = this.outbox[turn];
    // 여럿이 함께 고르는 행동(하트에서 넘길 카드, 「다음 판」)은 한 판에 한 번 고른다. 같은 판에서 다시 고른 것은 늘 같은
    // 행동이다.
    const sameRound =
      same?.context !== undefined &&
      kindOf(outgoing) !== null &&
      same.context.deal === context.context?.deal;
    // 전과 다른 화면이면, 방장에게 없거나 거절된 것만 같은 행동으로 본다.
    const again =
      same !== undefined &&
      (this.replayed !== null ||
        sameRound ||
        this.mayWithdraw(same) ||
        this.refusedAgain.has(same));
    if (same && again && sameMove(same.action, text)) {
      // 자리는 처음 보낸 판의 것이라 판 번호도 그때 것을 둔다
      const deal = same.context?.deal ?? null;
      Object.assign(same, { id, ...context });
      if (same.context) same.context.deal = deal;
      this.pressed = action;
      if (this.replayed === null) {
        // 전과 다른 화면에서 골랐다. 거절되면 이 화면에서 보낸 것으로 본다.
        same.saw = saw;
        same.screen = this.seen[saw - 1] ?? null;
        if (step !== undefined) same.step = step;
        if (this.mayWithdraw(same)) delete same.done;
        this.sendOnceMore(same, false);
        return { ok: true };
      }
      this.held = same;
      this.retry = same;
      this.inFlight = true;
      this.expectMine = this.nths.get(same) ?? null;
      this.repeat();
      // 그사이 다른 사람이 한 것이 이번에는 다시 오지 않을 수 있다. 끝없이 기다리지 않는다.
      if (this.held === same)
        this.stopHolding =
          this.back?.later(() => {
            if (this.held === same && this.stopped === null)
              this.sendOnceMore(same, false);
          }) ?? null;
      return { ok: true };
    }
    if (same) {
      if (this.mayWithdraw(same)) this.outbox.splice(turn);
      this.withdrew = true;
    }
    const before = this.outbox.at(-1);
    if (before) {
      before.screen = null;
      delete before.picked;
    }
    const entry: SentAction = {
      action: text,
      ...(outgoing === action ? {} : { picked: JSON.stringify(action) }),
      id,
      screen: this.seen[saw - 1] ?? null,
      saw,
      ...(step === undefined ? {} : { step }),
      ...context,
    };
    this.outbox.push(entry);
    this.inFlight = true;
    this.expectMine = this.mine === null ? null : this.mine + 1;
    if (this.expectMine !== null) this.nths.set(entry, this.expectMine);
    this.undelivered = !this.sendAction(
      outgoing,
      this.expectMine ?? undefined,
      { id, again: false },
    );
    return { ok: true };
  }

  /** 내가 보낸 행동(JSON). 판 끝 기록 속 내 자리 행동과 맞춰 본다(방장의 바꿔치기) */
  get sent(): string[] {
    return this.outbox.map((s) => s.action);
  }

  /**
   * 새로고침 전에 보낸 행동을 되살린다. 기록에 든 것보다 하나 많으면 마지막 것은 결과를 못 받았다. 방장에게 닿지 않았을 수
   * 있으니 다시 보내고 결과를 기다린다(닿았으면 방장이 한 번만 처리한다). 기다리지 않으면 다른 행동을 골라 보낸 목록에 둘이
   * 남고, 판 끝에 기록과 어긋난다. 그 행동을 고른 화면이 방장에게 없으면 보내지 않고, 새 화면에서 다시 고른다. `before`는 다시
   * 보내기 전에 부른다(카드 열쇠를 다시 공개한다). false를 돌려주면 이제 보낼 수 없는 행동이라 목록에서 뺀다
   */
  restore(
    sent: readonly SentAction[],
    before?: (action: ActionT, context: SentContext | undefined) => boolean,
    {
      lost = 0,
      keptMoves,
      withdrew,
      uncounted,
      heard,
      resumed,
    }: RestoredMoves = {},
  ): void {
    this.resumed = resumed === true;
    this.outbox.push(...sent.map((s) => ({ ...s, saw: null })));
    this.withdrew = withdrew === true;
    this.standing = heard?.standing ?? null;
    for (const [i, entry] of this.outbox.entries()) {
      if (!uncounted) this.nths.set(entry, lost + i + 1);
      if (!heard || heard.fromOneLink) continue;
      // 걸음을 적지 않은 예전 것은, 전에 들은 걸음이 하나라도 방장에게 없으면 그 화면도 없을 수 있다.
      if (entry.step === undefined && heard.lost) this.beforeRelink.add(entry);
      this.noteAbsent(entry, heard.standing);
    }
    // 첫 화면의 기록에 이미 든 것
    this.noteDone(this.steps[0]);
    this.restoredKept = keptMoves ?? null;
    // 마지막 하나는 방장에게 닿지 않았을 수 있다. 둘 이상 많으면 방장이 앞으로 돌아갔다.
    if (this.mine !== null && lost + sent.length > this.mine + 1)
      this.restoredKept = Math.min(this.mine, keptMoves ?? this.mine);
    this.mostMine = Math.max(this.mostMine, lost + sent.length - 1);
    this.noteTurn();
    const last = this.outbox.at(-1);
    if (
      !last ||
      this.mine === null ||
      lost + this.outbox.length !== this.mine + 1
    )
      return;
    // 걸음을 적지 않은 예전 것은, 전에 들은 걸음이 하나라도 방장에게 없으면 그 화면도 없을 수 있다.
    if (
      heard &&
      (last.step === undefined ? heard.lost : last.step >= heard.standing)
    )
      return;
    if (before?.(JSON.parse(last.action) as ActionT, last.context) === false) {
      this.outbox.pop();
      return;
    }
    this.inFlight = true;
    this.expectMine = this.mine + 1;
    this.undelivered = !this.sendLast();
  }

  /** 결과를 기다리는 행동을 한 번 더 보낸다 */
  private sendLast(): boolean {
    const entry = this.latest as SentAction;
    this.noteHanded(entry);
    const { action, id } = entry;
    return this.sendAction(
      JSON.parse(action) as ActionT,
      this.expectMine ?? undefined,
      { id, again: true },
    );
  }

  subscribe(listener: (snapshot: Snapshot<View, Event>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** 보낸 행동의 결과를 기다리는 중 */
  private inFlight = false;

  /** 보낸 행동의 결과를 기다리는 중인가(화면이 "처리하는 중"을 보이거나 시험이 다시 낼지 정할 때) */
  awaiting(): boolean {
    return this.inFlight;
  }

  sending(): ActionT | null {
    // 기기가 스스로 다시 보낸 것은 사람이 고른 것처럼 보이지 않는다.
    if (this.retry) return this.pressed;
    const last = this.inFlight ? this.outbox.at(-1) : undefined;
    return last ? (JSON.parse(last.picked ?? last.action) as ActionT) : null;
  }
  /** 결과를 기다리는 행동을 방장 연결이 없어(방장 새로고침 중) 아예 보내지 못했다 */
  private undelivered = false;

  private readonly answered = new Set<() => void>();

  /** 보낸 행동의 결과가 오면 한 번 부른다. 돌려주는 함수를 부르면 그만둔다 */
  onceAnswered(listener: () => void): () => void {
    this.answered.add(listener);
    return () => this.answered.delete(listener);
  }

  private settle(): void {
    this.inFlight = false;
    this.expectMine = null;
    this.retry = null;
    this.held = null;
    this.pressed = null;
    this.stopHolding?.();
    this.stopHolding = null;
    const listeners = [...this.answered];
    this.answered.clear();
    for (const l of listeners) l();
  }

  /**
   * 보낸 행동이 거절됐다. 결과를 기다리는 행동의 거절이 아니면(같은 거절이 두 번 왔거나, 이미 기록에 들어간 행동의 거절)
   * 보낸 목록을 그대로 두고 false: 받아들이면 기록에 든 행동이 보낸 목록에서 빠진다. `mine`을 모르는 옛 방장이면 다른 사람의
   * 화면이 기다림을 먼저 풀 수 있어, 뺄 행동이 남아 있으면 받는다. `claim`은 방장이 실은 거절의 상황. 전에 받아들인 행동을
   * 다시 보낸 것이면 목록에서 빼지 않는다: 기록에 있어야 하는 행동이다. 다시 보냈어도 기록에 든 적이 없으면 뺀다
   */
  rejected(
    claim: Pick<Rejection, "at" | "why" | "refuted">,
    nth?: number,
    id?: string,
  ): boolean {
    if (this.mine !== null && !this.inFlight) return false;
    if (nth !== undefined && nth !== this.expectMine) return false;
    const refused = this.latest;
    if (!refused) return false;
    if (id !== undefined && id !== refused.id) return false;
    const before = this.outbox.lastIndexOf(refused);
    if (!this.retry) this.outbox.pop();
    else if ((this.nths.get(refused) ?? 0) > this.mostMine)
      this.outbox.splice(before);
    else {
      // 다시 보냈다가 거절됐으니 보내기 전과 같다
      this.refusedAgain.add(refused);
      this.beforeRelink.add(refused);
    }
    this.rejections.push({
      action: refused.action,
      before,
      saw: refused.saw,
      screen: refused.screen,
      ...claim,
    });
    this.settle();
    return true;
  }

  /**
   * 새로고침한 방장의 기록에 내 행동이 `mine`개뿐이다: 결과를 기다리던 행동을 받지 못했다.
   * 그 행동을 고른 화면이 방장에게 남아 있으면 그대로 다시 보낸다(카드 열쇠는 이미 공개했다). 없으면 보내지 않고, 새 화면에서
   * 다시 고르게 기다림을 푼다. `standing`은 방장의 지난 걸음 가운데 전에 들은 것과 같은 수(`HeardSteps.standing`)
   */
  resendLost(mine: number, standing?: number): void {
    this.mine = mine;
    this.standing = standing ?? null;
    if (standing !== undefined)
      for (const entry of this.outbox) this.noteAbsent(entry, standing);
    this.shownTurnOf = null;
    // 이 행동을 보낸 때보다 앞으로 돌아갔거나 기기가 스스로 다시 보낸 것이다. 그때 화면이 다시 오면 차례대로 보낸다
    // (`repeat`).
    const alone = this.retry !== null && this.pressed === null;
    if (
      this.inFlight &&
      this.expectMine !== null &&
      mine < this.expectMine - (alone ? 0 : 1)
    ) {
      this.undelivered = false;
      this.settle();
      return;
    }
    if (this.held || !this.inFlight) return;
    const step = this.latest?.step;
    if (step !== undefined && standing !== undefined && step >= standing) {
      this.undelivered = false;
      this.settle();
      return;
    }
    // 방장 연결이 없을 때 누른 행동은 어디에도 가지 않았다. 기록 수와 상관없이 다시 보낸다.
    if (this.undelivered) {
      this.undelivered = false;
      this.resent = true;
      this.sendLast();
      return;
    }
    // 보낼 때의 기록 수를 알면 그것으로 본다: 방장이 받아 준비하던 중에 새로고침하면 그 행동은 기록에 없다.
    // (보낸 행동 목록은 내가 새로고침한 뒤 것만 있을 수 있어 목록 길이로는 알 수 없다)
    if (this.expectMine !== null) {
      if (mine >= this.expectMine) return;
      this.resent = true;
      this.sendLast();
      return;
    }
    if (this.outbox.length !== mine + 1) return;
    this.resent = true;
    this.sendLast();
  }

  /** 다시 보낸 행동의 결과가 아직이다(바로 뒤에 오는 지금 화면은 그 결과가 아니다) */
  private resent = false;

  /**
   * 화면을 받는다. `mine`은 이 화면과 함께 온 기록 속 내 행동 수(방장이 알려 주지 않으면 없다), `resync`는 다시 이어진
   * 방장이 보낸 지금 화면, `step`은 방장이 알린 몇 번째 걸음인지, `relinked`는 이 기기가 방장과 다시 이어진 뒤 처음 받은 지금
   * 화면인지, `oneLink`는 지금까지 끊긴 적 없는 방장 연결 하나에서만 받았는지. 받은 목록에 새로 적었으면 true
   */
  receive(
    snapshot: Snapshot<View, Event>,
    mine?: number,
    late?: LateView<View>,
    resync = false,
    step?: number,
    relinked = false,
    oneLink = false,
  ): boolean {
    if (typeof mine === "number") this.mine = mine;
    if (this.resent) this.resent = false;
    else if (this.undelivered) {
      // 방장 연결이 없을 때 누른 행동은 방장에게 간 적이 없어 이 화면은 그 결과가 아니다.
      // 화면이 왔다는 것은 방장과 다시 이어졌다는 뜻이니 바로 다시 보내고 결과를 기다린다(두 번 들어갈 수 없다).
      // 방장이 아직 이어 가기를 마치지 않아 거절하면 `rejected`가 기다림을 풀어 다시 누를 수 있다.
      this.undelivered = false;
      this.sendLast();
    } else if (
      this.inFlight &&
      this.expectMine !== null &&
      typeof mine === "number" &&
      mine < this.expectMine
    ) {
      // 내 행동이 아직 기록에 없다: 방장이 준비하는 동안 다른 사람 차례로 온 화면이다. 결과를 계속 기다린다
      // (이 화면을 결과로 보면 지난 화면을 보고 한 번 더 누르게 된다).
    } else this.settle();
    this.last = snapshot.view;
    const text = JSON.stringify(snapshot.view);
    // 못 연 카드를 뺀 화면은 뒤에 채워 견주므로 늘 적는다.
    if (late) this.replayed = null;
    if (resync && relinked) {
      const kept = this.keptBy(text);
      if (kept !== null)
        this.shownAgain = Math.min(kept, this.shownAgain ?? kept);
      this.links.push(this.seen.length);
    }
    const rewound =
      this.resumed && resync && relinked && (step ?? 0) < (this.lastStep ?? 0);
    const fresh =
      late !== undefined || this.isNew(text, resync, oneLink, rewound);
    if (fresh) {
      if (rewound) this.rewinds.push(this.seen.length);
      this.see(text, late, step);
    }
    this.lastStep = step;
    this.noteDone(step);
    this.noteTurn();
    this.mostMine = Math.max(this.mostMine, this.mine ?? 0);
    this.repeat();
    if (this.stopped === null) this.show(snapshot);
    return fresh;
  }
}

export interface GuestRoomOptions<
  Rules = RuleSet,
  State = MatchState,
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> {
  /**
   * 어떤 게임의 방인가. 판 끝 검증도 이 게임 엔진으로 한다. 암호화방에 들어가려면 판을 만들 수 있어야 한다
   * (`withFairTable`로 `fairTable`을 채운 킷)
   */
  kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  transport: Transport;
  name: string;
  /** 재접속용. 같은 방에 다시 들어올 때 같은 자리를 받는다 */
  token: string | null;
  /** 재접속할 때 처음 약속한 비밀 값을 그대로 쓴다 */
  secret?: string;
  /**
   * 재접속할 때 새로고침 전에 남긴 `GuestRoom.startFacts`. 아직 시작을 듣지 않았으면 null, 남긴 것이 없으면(이것을 남기기
   * 전 화면) 뺀다
   */
  startFacts?: StartFacts | null;
  /** 재접속할 때 새로고침 전에 남긴 `GuestRoom.folds` */
  folds?: readonly FoldSeen[];
  /** 방장과 연결이 끊긴 뒤 다시 연결되기를 기다리는 시간. 지나면 방장이 나간 것으로 본다 */
  reconnectTimeoutMs?: number;
  /** 내 기기의 인터넷이 끊기는 것을 듣는다(끄는 함수를 돌려준다). 없으면 브라우저의 `offline` 신호 */
  watchOffline?: (onOffline: () => void) => () => void;
  /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
  clock?: Clock;
  /**
   * 시험 전용: 내 비밀 값(게임마다)과 멘탈 포커 섞기·열쇠를 씨앗으로 정한다(`@game/fair-play/test-random`,
   * `HostRoomOptions.testRandom`과 같이). 제품은 넘기지 않는다(Web Crypto)
   */
  testRandom?: SeededTestRandom;
  /**
   * 초대 링크의 방장 공개 열쇠 지문(`?k=`). 있으면 이 열쇠로 서명한 연결만 방장으로 믿는다(identity.ts).
   * 없으면(예전 링크·시험) 처음 "어서 와"라고 답한 연결을 방장으로 믿는다.
   */
  hostFingerprint?: string;
  /**
   * 보낸 행동과 멘탈 포커 열쇠를 브라우저에 남기고 되살린다(새로고침해도 같은 판을 이어 가게). 일반방은 보낸 행동만
   * 남긴다. 보낸 행동이 없으면 게임 끝에 기록 속 내 행동을 확인하지 못하고, 열쇠가 없으면 내 카드를 아무도 열 수 없다
   */
  fairStore?: {
    load(): FairSaved | null;
    save(saved: FairSaved): void;
    /** 한 판 더: 앞 게임 열쇠를 지운다(새 게임에 다시 쓰지 않는다. 지우지 않으면 새 게임이 앞 열쇠를 되살린다) */
    clear(): void;
  };
}

/** 방장 화면을 넘길 때까지 들고 있는, 그 화면과 함께 온 것 */
interface QueuedScreen {
  /** 기록 속 내 행동 수 */
  mine: number | undefined;
  /** 닿은 때의 사정 */
  arrival: ScreenArrival | undefined;
  /** 다시 이어진 방장이 보낸 지금 화면 */
  resync: boolean;
  /** 그 가운데 이 기기가 방장과 다시 이어진 뒤 처음 받은 것 */
  relinked: boolean;
  /** 환영을 확인할 때까지 모아 둔 화면이면 닿은 때 */
  heldAt?: Moment | undefined;
  /** 암호화방: 방장이 알린 몇 번째 걸음의 화면인가 */
  step?: number;
  /** 암호화방: 끊긴 적 없는 방장 연결 하나에서만 받아 왔나 */
  oneLink?: boolean;
}

/** 새로고침에 대비해 남기는 보낸 행동과 멘탈 포커 정보 */
export interface FairSaved {
  /** 몇 번째 게임의 것인가(예전 판이 남긴 것에는 없다) */
  gameNo?: number;
  snapshots: Record<number, PartySnapshot>;
  /** 보낸 행동. 예전 판은 행동(JSON)만 남겼다 */
  sent: (SentAction | string)[];
  /** 일반방: `sent` 앞에 있었지만 남기지 못한 행동의 수. 이 게임을 처음부터 빠짐없이 남겼으면 없다 */
  lost?: number;
  /** 방장이 앞으로 돌아간 적이 있으면, 가장 멀리 돌아간 자리까지 기록에 든 내 행동 수(`RemoteMatch.keptUpTo`) */
  keptMoves?: number;
  /** 돌아간 방장에게 전과 다른 행동을 고른 적이 있다(`RemoteMatch.withdrew`) */
  withdrew?: true;
  /** 개인 시간이 있는 게임: 마지막에 받은 화면이 언제부터의 상태인가(`ArrivalBook.lastSince`). 모르면 없다 */
  screenSince?: number;
  /** 게임이 끝난 뒤에 거절된 내 행동(`RemoteMatch.refusedAfterEnd`) */
  refusedAfterEnd?: string;
  /** 끊긴 줄 모르는 채로 끝 화면을 받았다(`GuestRoom.endedHere`) */
  endedHere?: true;
  /** 새로고침한 방장이 내가 본 것과 다른 판에서 외침을 판정했다(`GuestRoom.rejudged`) */
  rejudged?: true;
  /** 외침 발표의 순서를 맞춰 보지 못했다(`GuestRoom.unordered`) */
  unordered?: true;
  /** 방장이 거절한 내 행동(예전 판이 남긴 것에는 없다) */
  rejections?: Rejection[];
  /** 받을 기기마다 그 기기에게만 보낸 것(하트에서 넘긴 카드 열쇠, 예전 판이 남긴 것에는 없다) */
  direct?: [number, DirectSent[]][];
  /** 자리마다 마지막으로 이어져 있던 연결과 그 인증서 지문(지문이 없는 연결이거나 예전 판이 남긴 것에는 없다) */
  lastPeers?: [seat: number, peer: string, print?: string][];
  /** 이 게임에서 내 기기가 찾은 부정(없었거나 예전 판이 남긴 것에는 없다) */
  foundIncident?: Incident;
  /** 어느 게임에서 찾았는지 알 수 없게 된 부정이 있었다(`GuestRoom.doubtSavedIncident`) */
  foundBefore?: true;
  /** 이 게임에서 다 남기지 못한 것이 있다. 남은 것은 옛 것이거나 일부다 */
  unsaved?: true;
  /** 암호화방: 다 남기지 못한 마지막 판. 그 뒤의 판은 모두 남겼다. `unsaved`인데 없으면 어느 판까지인지 모른다 */
  lostUpTo?: number;
  /** 찾은 부정을 적는 칸까지 잃었다. 찾은 것이 있었는지 모른다(`fairStoreFor`) */
  noteLost?: true;
  /** 이 방에서 마지막으로 알린 결과(`GuestRoom.lastTold`) */
  lastTold?: ToldResult;
  /** 끝을 보지 못한 게임은 첫 화면도 받지 않은 것뿐이다(`GuestRoom.unplayed`) */
  unplayed?: true;
  /** 방장 화면을 믿고 낸 열쇠와 그때의 화면(없었거나 예전 판이 남긴 것에는 없다) */
  released?: readonly KeyRelease[];
  /** 마이티: 방장에게 답해 준 물음(없었거나 예전 판이 남긴 것에는 없다) */
  told?: readonly ToldQuery[];
  /** 암호화방: 방장에게 들은 것(예전 판이 남긴 것에는 없다) */
  heard?: KeptHeard;
}

/**
 * 한 기기에게만 보낸 것과 그때 받을 사람의 연결. 이 연결에만 다시 보낸다. 자리마다 어느 연결인지는 방장이 알려 주므로,
 * 바뀐 연결을 따라가 보내면 고친 방장이 자기 연결을 그 자리로 알려 주고 넘긴 카드의 열쇠를 받아 낸다
 */
export interface DirectSent {
  message: FairMessage;
  to: string | null;
}

/** `first`에게 처음 보낸 것을 지금 연결에 보내도 되는가. 방장 기기(0)의 연결은 내가 환영으로 확인해, 새로고침했어도 방장이다 */
function maySend(device: number, peer: string, first: string | null): boolean {
  return device === 0 || peer === first;
}

/** 방장과의 연결 상태 */
export type ConnectionState = "connected" | "reconnecting";

/** 참가자 방에서 받을 수 있는 알림 */
export interface GuestEvents<
  View extends { decision: unknown },
  ActionT,
  Event,
> {
  lobby: (lobby: LobbyState) => void;
  /** 탭에 남길 것이 바뀌었다. 새로고침한 뒤 아직 앉지 못했으면 자리는 null이다 */
  seat: (seat: number | null, token: string) => void;
  match: (match: RemoteMatch<View, ActionT, Event>) => void;
  rejected: (error: string) => void;
  /** `again`이면 이어져 있는 동안 방장이 다음 게임에 부른다 */
  full: (again: boolean) => void;
  kicked: () => void;
  chat: (message: ChatMessage) => void;
  report: (report: AuditReport) => void;
  hostLeft: (why: HostLeft) => void;
  connection: (state: ConnectionState) => void;
  /** 게임의 검증 결과. `checked`는 다시 계산해 문제가 없던 기록(실패했으면 null) */
  audit: (
    result: AuditResult,
    checked: ArchiveSource | null,
    about: AuditAbout,
    place: AuditPlace,
  ) => void;
  /** 부정 알림. `own`이면 내 기기가 찾은 것이다 */
  incident: (notice: {
    reporter: number;
    seat: number | null;
    reason: string;
    own: boolean;
    /** 내가 하던 판이 멈췄다. 내 기기나 방장이 멈춘 것이다 */
    halted: boolean;
    /** 앞 게임에서 찾은 것이다 */
    past?: boolean;
  }) => void;
  /** 멘탈 포커: 한 판을 진짜 카드로 다시 계산해 문제가 없었다 */
  roundVerified: (deal: number) => void;
  /** 복기용 기록이 늘었다(판 검증·게임 끝 검증을 통과했을 때). `gameNo`는 몇 번째 게임의 것인가 */
  archive: (source: ArchiveSource, gameNo: number, place: AuditPlace) => void;
  /**
   * 한 판 더: 앞 게임 검증을 마치고 상태를 지웠다. 다음 첫 화면이 `gameNo`번째 게임이다. `problem`은 앞 게임을 끝내지
   * 않고 넘어온 문제다(`audit`으로도 방금 알렸다)
   */
  rematch: (
    gameNo: number,
    problem: string | null,
    /** 앞 게임은 첫 판을 나누다 접었다. 나는 화면을 받지 못했다 */
    folded: FoldedNotice | null,
  ) => void;
}

/** 방장만 보내는 메시지. 방장이 돌아오는 사이 환영 확인 전에 오면 모아 둔다(`holdUntilWelcome`) */
const HELD_UNTIL_WELCOME: ReadonlySet<string> = new Set([
  "seed",
  "fpHistory",
  "fpRelay",
  "started",
  "snapshot",
  "chat",
  "rejected",
  "audit",
  "rematch",
]);

/** 방장이 정한 차례대로 처리해야 하는 멘탈 포커 메시지. 앞의 것이 빠진 채 처리하면 정직한 방장이 짚인다 */
const IN_ORDER: ReadonlySet<string> = new Set([
  "deck",
  "reshuffle",
  "all",
  "log",
  "query",
]);

/** 자리를 모르는 연결 하나에서 맡아 두는 멘탈 포커 메시지 수. 여섯 게임에서 새로고침한 참가자가 처음 보낸 것은 열한 개까지였다 */
const STRANGER_FAIR = 64;

/** 멘탈 포커 메시지를 맡아 두는, 자리를 모르는 연결 수. 한 방의 참가자보다 넉넉히 많다 */
const STRANGER_PEERS = 16;

/** 다른 참가자에게 보내지 못하고 사라진 것을 다시 보내기까지 기다리는 시간. 연결은 살아 있어 바로 또 막히기 쉽다 */
export const RESEND_MS = 5_000;

/** 다시 이어지기를 기다리는 시간(`reconnectTimeoutMs`)을 이만큼 나눠, 마지막 말고는 끝마다 다시 청한다 */
const REJOIN_ROUNDS = 6;

/**
 * 참가자 기기의 방. 방장을 찾아 들어가고, 대기실 정보와 대국 스냅숏을 받는다.
 * 게임이 끝나면 방장이 공개한 비밀 값과 기록으로 시드와 진행을 직접 다시 계산해 확인한다.
 */
export class GuestRoom<
  Rules = RuleSet,
  State = MatchState,
  View extends { decision: unknown } = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> {
  readonly transport: Transport;
  readonly kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  /** 이 게임 시드에 넣는 내 비밀 값(새 게임마다 새로 뽑는다) */
  secret: string;
  /** 이 방에서 몇 번째 게임인가(새 게임마다 1씩, 첫 판을 나누다 접어도 는다) */
  gameNo = 1;
  /** 한 판 더: 앞 게임 검증을 마치고 상태를 지우는 중. 그동안 온 새 게임의 메시지는 이것을 기다린 뒤 처리한다 */
  private rematching: Promise<void> | null = null;
  /** `rematching`이 넘어가려는 게임 번호 */
  private rematchingTo = 1;
  /** 판 끝 기록 검증(끝날 때 풀린다). 한 판 더는 이것을 기다린 뒤에 앞 게임 상태를 지운다 */
  private auditTask: Promise<void> | null = null;
  /**
   * 게임 끝 검증이 카드가 열리길 기다린 뒤에 본 게임 끝 기록. 그 뒤에야 열린 판은 이 기록으로 다시 계산한다. 마이티·하트의
   * 판 기록은 마지막 턴이 시작될 때 와서 그만두기가 들어 있지 않아, 그것만 보면 끝 화면을 견주지 못한다
   */
  private endLog: FairLogged[] | null = null;
  /** 내가 아직 시작하지 않은 다음 게임의 멘탈 포커 메시지(다른 참가자가 먼저 시작했다). 시작하면 넣는다 */
  private readonly futureFair = new HeldFairs(2_000);
  seat: number | null = null;
  /**
   * 마지막 환영이 알려 준 자리. 하던 게임의 자리(`seatInGame`)와 다르면 다음 게임부터 여기에 앉는다. 방장과 다른 참가자는 이미
   * 나를 이 자리로 안다
   */
  private nextSeat: number | null = null;
  /** 마지막 환영을 들을 때의 내 약속 */
  private welcomedWith: string | null = null;
  token: string | null;
  lobby: LobbyState | null = null;
  match: RemoteMatch<View, ActionT, Event> | null = null;
  private hostId: string | null = null;
  private readonly name: string;
  private commitHash: Promise<string>;
  /** 방장이 내보냈으면 그 뒤 메시지는 받지 않는다 */
  private kicked = false;
  /** 방장이 방을 닫는다고 알렸다 */
  private hostClosed = false;
  /**
   * 자리는 없지만 다음 게임에 부르겠다고 한 방장 연결. 환영을 받지 못해 `hostId`가 없어도, 방장이 나가면 나간 것을 알린다.
   * 없으면 null
   */
  private callerId: string | null = null;
  /** 방장이 나간 것으로 봤다(`hostLeft`). 그 뒤에 돌아와 환영하면 푼다 */
  private hostGone = false;
  /** 내가 방을 나갔다(내보내진 것도) */
  private left = false;
  /** 방장의 답을 기다리는 일(`whenAnswered`)의 시계와 듣기를 걷는 함수 */
  private readonly answerWaits = new Set<{
    stop(): void;
    removed(): void;
  }>();
  private readonly reconnectTimeoutMs: number;
  /** 시험 전용 난수원(`GuestRoomOptions.testRandom`). 제품은 null */
  private readonly testRandom: SeededTestRandom | null;
  private readonly hostFingerprint: string | null;
  private readonly fairStore: GuestRoomOptions["fairStore"] | null;
  /** 상대마다 보낸 입장 요청의 임의 값 */
  private readonly nonces = new Map<string, string>();
  /** 방장 확인(서명 검사)이 끝나기 전에 온 대기실 정보. 확인되면 그 연결의 것을 쓴다 */
  private readonly unverifiedLobby = new Map<string, LobbyState>();
  /** 방장이 나간 것으로 보는 타이머를 끄는 함수 */
  private reconnectTimer: (() => void) | null = null;
  private readonly clock: Clock;
  /** 받은 화면이 닿은 시각(`match.seen`과 같은 차례). 판 끝에 방장이 적은 시간을 내 시계로 맞춰 본다 */
  private arrivals: ArrivalBook;
  /** 화면 가려짐 듣기를 끈다 */
  private readonly unwatchVisibility: () => void;
  /** 내 화면이 가려져 있나 */
  private hidden = false;
  /** 내 기기의 인터넷이 끊긴 뒤로 아직 방장의 말을 듣지 못했다 */
  private wentOffline = false;
  private readonly unwatchOffline: () => void;
  /** 지금 보이는 상대들. 방장이 끊긴 사이 새로 보인 상대도 기억해 끊김을 안 뒤 들어가 본다 */
  private readonly peers = new Set<string>();
  /** 마지막으로 확인한 방장 연결. 다른 연결로 돌아오면 방장이 새로고침한 것이다 */
  private lastHostId: string | null = null;
  /** 앉아 있던 자리로 새로고침하고 돌아온 탭이다 */
  private readonly cameBack: boolean;
  /**
   * 방장이 끊겼다 (새 연결로) 돌아오는 사이, 환영을 확인하기 전에 그 연결이 먼저 보낸 방장 메시지.
   * 방장은 자리를 다시 잡자마자 화면·판 끝 검증을 보내는데, 환영의 서명 계산·확인은 비동기라 그보다 늦을 수 있다.
   * 버리면 판 끝 검증처럼 다시 오지 않는 것을 잃는다. 환영을 확인하면 그 연결의 것을 받은 차례대로 처리한다
   */
  private readonly heldFromHost = new Map<
    string,
    HostMessage<View, Event, ActionT>[]
  >();
  /** `heldFromHost`에 모은 말이 처음 닿은 때 */
  private readonly heldAt = new WeakMap<object, Moment>();
  /** `heldFromHost`에 모은 말을 한 기기(`SameDevice.deviceOf`) */
  private readonly heldBy = new Map<string, unknown>();
  /**
   * 환영의 서명을 확인하는 중인 연결(확인하는 환영 수). 방장은 환영 바로 뒤에 놓친 메시지와 지금 화면을 보내므로,
   * 처음 들어가거나 새로고침한 참가자도 확인이 끝날 때까지 모아 둔다
   */
  private readonly greeting = new Map<string, number>();
  /** 새로고침한 방장이 보낼 지금 화면에서 받지 못한 내 행동을 확인한다 */
  private checkLost = false;
  /** 내 기기가 보낸 멘탈 포커 메시지. 새로고침한 방장에게 다시 보낸다 */
  private readonly ownFair: { message: FairMessage; to: number | null }[] = [];
  private readonly ownFairSeen = new Set<string>();
  /** 모두에게 보낸 것 가운데 다른 참가자가 받지 못했을 수 있는 것 */
  private readonly missed: MissedFair;
  /** 참가자 자리 → 보내지 못한 것을 다시 보내기로 한 때를 그만두는 함수 */
  private readonly resends = new Map<number, () => void>();
  /**
   * 받을 기기 → 그 기기에게만 보낸 것. 방장을 거치지 않아 방장이 다시 보내 주지 못한다. 받을 사람이 같은 연결로
   * 돌아오면 다시 보낸다
   */
  private direct = new Map<number, DirectSent[]>();
  /**
   * 자리마다 마지막으로 이어져 있던 연결. 끊긴 사이 넘긴 카드의 열쇠는 이 연결이 돌아오면 보낸다. 받을 때도 대기실에
   * 연결이 빈 자리의 것인지 이 연결로 알아본다(`seatOfPeer`)
   */
  private readonly lastPeers = new Map<number, string>();
  /** 연결 아이디 → 확정한 인증서 지문(`sameDevice`). `lastPeers`와 함께 탭에 남긴다 */
  private readonly prints = new Map<string, string>();
  private readonly sameDevice: SameDevice;
  /**
   * 누구 것인지 모르는 연결이 보낸 멘탈 포커 메시지(카드 여는 값, 섞은 덱, 증명)와 부정 알림. 보낸 사람이 새로고침해 연결이 바뀌었는데,
   * 그 자리의 새 연결을 알리는 대기실 정보보다 먼저 온 것일 수 있다. 방장이 그 연결의 자리를 알려 준 뒤에만 쓴다
   */
  private readonly strangerFair = new Map<
    string,
    (FairMessage | IncidentReport)[]
  >();
  /** 서명이 맞지 않아 무시한 "방장" 응답 수(시험·화면 표시용) */
  impostors = 0;
  /** 시작할 때 방장이 내 약속을 빼거나 바꿨거나, 다시 알린 약속이 처음과 다르다 */
  private startProblem: string | null = null;
  /**
   * 방장이 시작을 알린 때의 규칙·방 종류·컴퓨터 단계·자리·약속. 그 뒤로 `lobby`는 이 값에 맞춘 것이다(`holdStart`).
   * 새로고침해도 이어 가게 `seat` 알림을 받는 쪽이 토큰·비밀 값과 함께 남긴다. 아직 시작하지 않았으면 null
   */
  startFacts: StartFacts | null = null;
  /**
   * 시작은 들었는데 대기실 소식을 아직 못 받았다. 그때 들은 약속. 지금 방장은 대기실 소식을 먼저 보내지만, 예전 화면의
   * 방장은 새로고침한 사람에게 시작부터 알린다
   */
  private startAwaitsLobby: Commitment[] | null = null;
  /**
   * 확인하지 못한 시작이 있다. 새로고침 전에 들은 값을 남겨 두지 못했거나, 비밀 값을 보낸 게임의 끝을 보지 못했다.
   * 검증 결과를 한 번 알릴 때까지 새 게임으로 넘어가도 남는다
   */
  private startUnheard = false;
  /** 새로고침하기 전에 찾은 부정이 어느 게임의 것인지 모른다. 결과를 한 번 알릴 때까지 새로고침해도 남는다 */
  private foundBefore = false;
  /** 다 남기지 못한 채 새로고침했다. 결과를 한 번 알리거나, 알릴 결과가 없는 게임을 떠날 때까지 남는다 */
  private unsaved = false;
  /** 새로고침하기 전에 찾은 부정이 있었는지도 모른다. 결과를 한 번 알릴 때까지 남는다 */
  private noteLost = false;
  /** 이 게임에서 다 남기지 못한 마지막 판(`FairSaved.lostUpTo`). 모르면 null */
  private lostUpTo: number | null = null;
  /**
   * 이 방에서 마지막으로 결과를 알린 게임과 그 결과. 새로고침해도 남고, 다음 게임의 첫 화면을 받으면 잊는다. 방에 들어가지
   * 못하면 같은 결과를 다시 보인다
   */
  lastTold: ToldResult | null = null;
  /** `startUnheard`인 까닭이 시작만 듣고 빠진 게임, 곧 따로 알릴 결과가 없는 게임뿐이다 */
  private unplayed = false;
  /** 새 자리에 앉으며 버린 약속. 새 게임의 시작을 듣기 전에 방장이 이것으로 시작하면 새 약속을 모르는 예전 화면이다 */
  private droppedCommit: string | null = null;

  /** 탭에 남길 「시작할 때 들은 값」. 무엇을 들었는지 모르면 없다 */
  get keptStart(): StartFacts | null | undefined {
    return this.startFacts ?? (this.startUnheard ? undefined : null);
  }

  /**
   * 시작할 때 들은 값을 기억하고 남긴다. 한 게임에 처음 들은 것 하나다. 방장은 돌아온 사람에게 시작을 다시 알리는데,
   * 그때 약속은 처음 것에서 값을 내지 못한 사람 것이 빠진 것이어야 한다
   */
  private keepStart(told: Commitment[]): void {
    const heard = this.heardCommitments();
    const changed = heard && changedCommitment(told, heard);
    if (typeof changed === "number") this.failStart(commitChanged(changed));
    if (this.startFacts) return;
    this.startAwaitsLobby ??= told;
    if (!this.lobby) return;
    this.checkFolded();
    this.startPeers = new Map(
      [0, ...this.otherGuests()].flatMap((device) => {
        const peer = this.peerOfDevice(device);
        return peer !== null && this.peers.has(peer) ? [[peer, device]] : [];
      }),
    );
    this.startWhole = this.startPeers.size > this.otherGuests().length;
    this.startDropped.clear();
    this.startCutOff = false;
    this.startFacts = startFactsOf(this.lobby, {
      gameNo: this.gameNo,
      commitments: this.startAwaitsLobby,
      unheard: this.startUnheard,
      problem: this.startProblem,
      mySeat: this.seat,
      // 새로고침하고 돌아와 이미 하던 게임의 시작을 들었으면 방장이 어느 연결로 시작했는지 모른다.
      hostLink: this.cameBack && this.lobby.started ? null : this.lastHostId,
    });
    this.startSeated = {
      seats: this.startFacts.seats,
      mySeat: this.seat ?? -1,
    };
    this.startAwaitsLobby = null;
    const stray = strayCommitment(this.startFacts);
    if (stray !== null) this.failStart(commitChanged(stray));
    this.tellSeat();
  }

  /** 시작을 알린 말에 문제가 있다. 들은 값과 함께 남긴다 */
  private failStart(problem: string): void {
    this.startProblem = problem;
    if (!this.startFacts) return;
    this.startFacts = { ...this.startFacts, problem };
    this.tellSeat();
  }

  /** 시작을 들은 게임의 시드나 화면이 왔다 */
  private noteBegun(shown = false): void {
    const facts = this.startFacts;
    if (!facts) return;
    if (shown) this.forgetTold(facts);
    if (facts.begun && (facts.shown || !shown)) return;
    this.startFacts = {
      ...facts,
      begun: true,
      ...(shown ? { shown: true as const } : {}),
    };
    this.tellSeat();
  }

  /**
   * 게임의 화면을 받았다. 앞 게임에서 알린 결과를 잊는다. 이 게임의 끝을 보지 못했다고 알렸던 것도, 다시 이어 보니 결과를
   * 이제부터 본 것으로 정한다
   */
  private forgetTold({ gameNo, over }: StartFacts): void {
    const told = this.toldOf(gameNo);
    const stays =
      told &&
      (over || (told.ok ? told.midway : !isHostLeftFailure(told.reason)));
    if (stays || (!this.lastTold && !this.unplayed)) return;
    this.lastTold = null;
    this.unplayed = false;
    this.keepTold();
  }

  /** 이 게임의 결과로 알린 것. 없으면 null */
  private toldOf(gameNo: number): AuditResult | null {
    return this.lastTold?.gameNo === gameNo ? this.lastTold.result : null;
  }

  /** 시작을 들은 때 이어져 있던 방장과 다른 참가자의 연결과 그 자리. 새로고침해 그때를 모르면 비어 있다 */
  private startPeers: ReadonlyMap<string, number> = new Map();
  /** 시작을 들은 때 방장과 다른 참가자가 모두 나와 이어져 있었다 */
  private startWhole = false;
  /** 그 뒤 나와 끊긴 자리 */
  private readonly startDropped = new Set<number>();
  /** 그 뒤 모두와 끊긴 적이 있다 */
  private startCutOff = false;
  /** 시작을 들은 때의 자리와 내 자리 */
  private startSeated: Pick<FoldWitness, "seats" | "mySeat"> = {
    seats: [],
    mySeat: -1,
  };
  /** 앞 게임을 접었다. 다음 게임의 시작을 들을 때 `startDropped`를 본다 */
  private foldedBefore = false;
  /** 접은 게임에서 빠진 사람. 이름은 시작할 때 듣던 대기실 소식에서 찾는다. 그때 없었으면 null */
  private missing: { seat: number; name: string } | null = null;
  /** 접은 게임에서 스스로 빠졌다고 방장이 알린 자리. 방장이 새로고침했으면 0이고, 누군지 모르면 null */
  private foldedBy: number | null = null;
  /** 마지막으로 끝난 게임 뒤로 접은 게임들. 새로고침해도 이어 세게 탭에 남긴다 */
  folds: readonly FoldSeen[] = [];

  /** 대기실에 보일 접은 까닭. 그 뒤 다른 자리가 빠져 또 접었으면 내가 아는 이름은 그 사람의 것이 아니다 */
  get foldedNotice(): FoldedNotice | null {
    const folded = this.lobby?.folded;
    if (!folded) return null;
    const { missing } = this;
    const name = missing?.seat === folded.seat ? (missing?.name ?? null) : null;
    return { ...folded, name };
  }

  /**
   * 정직한 방장이 접었을 수 있는 게임인가. 첫 판을 함께 나누는 암호화방에서 첫 화면이 나오기 전뿐이다. 화면을 받은 게임과
   * 일반방은 접을 까닭이 없다
   */
  private maybeFolded(): boolean {
    const facts = this.startFacts;
    return (
      this.match === null &&
      this.kit.fairTable?.seeded === true &&
      facts?.fair !== undefined &&
      !facts.shown
    );
  }

  /**
   * 접은 게임이 있었으면 그때 있던 사람이 정말 끊겼는지 본다. 한 명도 끊기지 않았으면, 나와만 이어져 있을 수도 있어 짚지는
   * 않고 확인하지 못한 게임으로 남긴다. 방장이 알린 사람이 나와도 끊겼을 때만 그 이름을 센다
   */
  private checkFolded(): void {
    if (!this.foldedBefore) return;
    this.foldedBefore = false;
    if (this.startWhole && this.startDropped.size === 0)
      this.startUnheard = true;
    const seen = foldSeen(this.foldedBy, {
      ...this.startSeated,
      dropped: this.startDropped,
      cutOff: this.startCutOff,
    });
    this.folds = [...this.folds.slice(0, -1), seen];
  }

  /**
   * 방장이 시작을 알렸다. 들은 값을 기억하고, 모든 약속이 내 것까지 맞는지 본 뒤에 비밀 값을 방장에게만 보낸다. 대기실
   * 소식을 아직 못 받았으면 받을 때까지 미룬다(`onLobby`). 보냈다는 것을 먼저 남긴다
   */
  private async hearStart(told: Commitment[], from: string): Promise<void> {
    this.seat = this.seatTold(told) ?? this.seat;
    const mine = told.find((c) => c.seat === this.seat);
    // 앞 게임에 쓴 비밀 값으로는 하지 않는다. 새 약속을 모르는 예전 화면의 방장일 수 있어 짚지 않고 나간다.
    if (
      mine &&
      mine.hash === this.droppedCommit &&
      !this.startFacts &&
      !this.match
    ) {
      this.leave();
      for (const l of this.listeners.full) l(false);
      return;
    }
    this.keepStart(told);
    // 방장이 내 약속을 빼거나 바꿔 알리면 시드를 혼자 정하려는 것이다(모의 침투 A1).
    const now = this.gameNo;
    const myHash = await this.commitHash;
    // 기다리는 사이 한 판 더로 새 게임이 시작했다. 앞 게임의 약속을 새 게임 것으로 읽지 않는다.
    if (now !== this.gameNo) return;
    if (mine?.hash !== myHash)
      this.failStart("방장이 시작할 때 내 약속을 빼거나 바꿨어요.");
    // 그사이 끊겼으면 방장이 돌아온 나에게 시작을 다시 알린다.
    if (!this.startFacts || this.hostId !== from) return;
    if (!this.startFacts.revealed) {
      this.startFacts = { ...this.startFacts, revealed: true };
      this.tellSeat();
    }
    this.send({ t: "reveal", secret: this.secret }, from);
  }

  /** 새 자리를 받았다. 다음 게임이면 시작을 새로 듣고, 이미 보낸 비밀 값은 새로 뽑아 약속부터 다시 낸다 */
  private takeNewSeat(): void {
    if (this.match) return;
    this.startAwaitsLobby = null;
    const facts = this.startFacts;
    if (!facts) this.doubtSavedIncident();
    if (!facts || this.gameNo <= facts.gameNo) return;
    // 결과를 알렸으면(끝을 보지 못했다고 알린 것도) 떠난다. 아니면 다음 시작이나 한 판 더에서 본다.
    const last = this.toldOf(facts.gameNo);
    const told = facts.over === true || last !== null;
    if (!told && (facts.begun || facts.problem)) return;
    // 알린 뒤에 찾은 문제가 있거나 게임이 도중에 끝났으면 실패로 알리고 떠난다
    const problem = last?.ok
      ? (this.startProblem ??
        this.foundProblem ??
        (last.midway ? LEFT_MIDWAY : null))
      : null;
    if (problem)
      this.tellAudit({ ok: false, reason: problem }, null, { refused: true });
    this.startFacts = null;
    this.startProblem = null;
    this.forgetEnd();
    this.reloaded = false;
    this.settleDoubts(told, true);
    if (facts.revealed && !this.startUnheard) this.unplayed = true;
    this.clearFairStore();
    // 아무에게도 보내지 않은 비밀 값은 그대로 쓴다.
    if (!facts.revealed) return;
    this.startUnheard = true;
    const old = this.commitHash;
    this.newSecretFor(this.gameNo);
    void this.sendRecommit(this.gameNo);
    void old.then((hash) => {
      this.droppedCommit = hash;
    });
  }

  /**
   * 앞 게임을 떠난다. 결과를 알렸으면(`told`) 확인하지 못한 표시를 다음 게임으로 넘기지 않는다. 알릴 결과가 없는
   * 게임(`noResult`)이면 찾은 부정을 잊었을 수 있을 때만 넘긴다
   */
  private settleDoubts(told: boolean, noResult: boolean): void {
    if (told) this.foundBefore = false;
    if (!told && (!noResult || this.noteLost)) return;
    this.unsaved = false;
    this.noteLost = false;
  }

  /** 새 게임을 시작한다: 앞 게임의 끝을 잊는다 */
  private forgetEnd(): void {
    this.stopScreenWait?.();
    this.earlyEnd = null;
    this.endHeard = false;
    this.audited = false;
    this.endedMidway = false;
    this.midwayTold = false;
    this.removed = false;
    this.sawLive = false;
    this.endedHere = false;
    this.rejudged = false;
    this.unordered = false;
  }

  /**
   * 끝 화면 없이 끝 기록이 왔다: 게임이 도중에 끝났다. 뒤에 올 화면이 없으니 참가자 화면을 여기서 끝낸다. 받은 화면이
   * 카드를 여느라 늦을 수 있어 방장이 보낸 원본 화면으로 본다
   */
  private stopScreen(): void {
    const { match } = this;
    if (!match || !this.endHeard) return;
    if (this.lastHostView && this.kit.isOver(this.lastHostView as View)) return;
    match.stop(stoppedView(this.kit, match.received()));
  }

  private newSecretFor(gameNo: number): void {
    this.secret = this.newGameSecret(gameNo);
    this.commitHash = commit(this.secret);
  }

  /** 이 게임에 쓸 새 약속을 낸다 */
  private async sendRecommit(gameNo: number): Promise<void> {
    const hash = await this.commitHash;
    if (this.hostId)
      this.send({ t: "recommit", gameNo, commit: hash }, this.hostId);
  }

  /** 이 게임에서 처음 들은 약속 */
  private heardCommitments(): Commitment[] | null {
    return this.startFacts?.commitments ?? this.startAwaitsLobby;
  }

  /**
   * 시작을 들은 게임에 돌아왔으면 시작할 때 앉은 자리. 끝난 게임도 새로고침하면 그 자리로 다시 확인한다. 자리를 남기기 전
   * 화면에서 들었으면 내 약속(`myHash`)으로 찾는다. 다음 게임(`gameNo`)이면 null이고, 그때는 환영이 알려 준 자리에 앉는다
   */
  private seatInGame(
    gameNo: number | undefined,
    myHash: string,
  ): number | null {
    const facts = this.startFacts;
    if (!facts || (gameNo ?? 0) > facts.gameNo) return null;
    const { mySeat, commitments } = facts;
    return mySeat ?? guestSeatOf(myHash, commitments);
  }

  /** 방장과 다른 참가자가 지금 나를 아는 자리 */
  private get seatNow(): number | null {
    return this.nextSeat ?? this.seat;
  }

  /**
   * 시작을 들은 것을 탭에 남기지 못한 채 돌아와 앞 게임의 시작을 다시 들으면, 환영이 알려 준 자리는 다음 게임의 자리일 수
   * 있다. 이때는 내 약속이 적힌 자리를 준다
   */
  private seatTold(told: readonly Commitment[]): number | null {
    if (!this.startUnheard || this.startFacts || this.match) return null;
    if (this.welcomedWith === null) return null;
    const seat = guestSeatOf(this.welcomedWith, told);
    // 대기실 소식이 아직 없으면 소식을 받을 때 자리와 약속을 견준다(`keepStart`)
    const sat = this.lobby?.seats.find((s) => s.seat === seat);
    return !this.lobby || sat?.kind === "guest" ? seat : null;
  }

  /**
   * 방장이 시드에 썼다고 적은 약속이 맞으면 그것을, 아니면 까닭을 준다. 처음 들은 것 가운데 것만 받고, 내 것과 방장 것은
   * 반드시 있어야 한다. 적지 않았으면 처음 들은 것으로 센다
   */
  private usedCommitments(
    told: readonly Commitment[] | undefined,
  ):
    | { ok: true; commitments: readonly Commitment[] }
    | { ok: false; reason: string } {
    if (this.startProblem) return { ok: false, reason: this.startProblem };
    const heard = this.heardCommitments() ?? [];
    const commitments = told ?? heard;
    const changed = changedCommitment(commitments, heard);
    if (changed !== null) return { ok: false, reason: commitChanged(changed) };
    const counted = new Set(commitments.map((c) => c.seat));
    if (this.seat === null || !counted.has(this.seat))
      return { ok: false, reason: "방장이 내 값을 시드에서 뺐어요." };
    if (!counted.has(0)) return { ok: false, reason: "방장 약속이 없어요." };
    return { ok: true, commitments };
  }

  /** 새로고침에 대비해 남길 것(토큰, 비밀 값, 시작할 때 들은 값, 알린 결과)이 정해졌거나 바뀌었다 */
  private tellSeat(): void {
    if (this.token === null) return;
    for (const l of this.listeners.seat) l(this.seat, this.token);
  }
  /** 방장과 한 번이라도 끊겼다(그동안 컴퓨터가 대신 둘 수 있다) */
  private everDisconnected = false;
  /** 이 게임을 하다가 새로고침했다(남긴 것이 없어 모를 때도). 첫 화면을 받기 전이었으면 "early": 아직 보낸 행동이 없다 */
  private reloaded: boolean | "early";
  /**
   * 일반방: 새로고침하기 전에 보냈지만 탭에 남지 않은 행동의 수. 이 게임을 처음부터 빠짐없이 남겼으면 null이고, 그때는
   * 방장이 말하는 행동 수로 늘리지 않는다
   */
  private lostMoves: number | null = null;
  /** 방장에게서 들은 발표(들은 차례) */
  private readonly resolvedClaims: ClaimsResolved[] = [];
  /**
   * 받지 못한 발표가 끼어 있을 수 있는 자리(`VerifyContext.gaps`): 방장과 끊길 때(새로고침이면 0)까지 받은 발표 수.
   * 다시 이어진 뒤 받은 첫 발표가 그 구간을 닫는다(발표는 차례대로 온다)
   */
  private readonly claimGaps: number[] = [];
  /** 발표마다 들을 때 방장이 보인 자리까지의 화면 수. 이어진 뒤 첫 화면을 기다리는 동안이면 알 수 없다(무한대) */
  private readonly claimPlaces: number[] = [];
  /** 새로고침한 방장과 이어졌을 때까지 들은 발표 수. 그 방장의 첫 화면을 받으면 null */
  private claimsAtRestart: number | null = null;
  /** 새로고침한 방장의 첫 화면이 내가 마지막에 본 것과 다를 때마다 */
  private readonly returns: (Returned | Unplaced)[] = [];
  /** 이 게임에서 내 기기가 방장의 이름으로 알린 것이 있다 */
  private hostBlamed = false;

  /**
   * 새로고침한 방장에게서 처음 받은 화면으로, 그 방장에게 없을 수 있는 것을 적는다. 앞서 본 적 없는 화면이면 내가 이어지기
   * 전에 다른 사람이 둔 것이라, 어디서 갈라졌는지는 끝 기록에서 찾는다(`placeReturns`)
   */
  private noteReturn(view: View): void {
    const to = this.claimsAtRestart;
    this.claimsAtRestart = null;
    const { match } = this;
    if (to === null || !match || match.isLastSeen(view)) return;
    const back = match.returnTo(view);
    if (back) {
      this.returns.push({ ...back, claims: this.claimsAfter(back.kept, to) });
      this.arrivals.forget(back.kept);
    } else
      this.returns.push({
        kept: null,
        seen: match.seen.length,
        sent: [...match.outbox],
        to,
      });
  }

  /** `to`번째 앞까지 들은 발표 가운데 `kept`번째 화면부터 들은 것 */
  private claimsAfter(kept: number, to: number): Returned["claims"] {
    let from = to;
    while (from > 0 && (this.claimPlaces[from - 1] as number) >= kept) from--;
    return { from, to };
  }

  /** 돌아온 방장마다 그대로 남은 화면. 첫 화면으로 알 수 없었으면 끝 기록(`replayed`)과 맞는 데까지다 */
  private placeReturns(
    match: RemoteMatch<View, ActionT, Event>,
    replayed: () => readonly string[],
  ): Returned[] {
    const placed: Returned[] = [];
    for (const r of this.returns) {
      if (r.kept !== null) {
        placed.push(r);
        continue;
      }
      const { seen } = r;
      const kept =
        firstUnmatched(match.seen.slice(0, seen), replayed(), placed) ?? seen;
      // 시작 화면은 방장이 돌아와도 그대로다.
      if (kept === 0) continue;
      placed.push({
        kept,
        seen,
        lost: match.sentAfter(kept, r.sent),
        claims: this.claimsAfter(kept, r.to),
      });
    }
    return placed;
  }

  /** 방장과 끊겼다(또는 방장이 바뀌었다): 지금까지 받은 발표 뒤에 받지 못한 발표가 낄 수 있다 */
  private markClaimGap(): void {
    const at = this.resolvedClaims.length;
    if (this.claimGaps.at(-1) !== at) this.claimGaps.push(at);
  }

  /** 판 끝 다시 계산에 주는 것(`kit.verifyUnsigned`). `complete`: 기록이 끝까지인가(게임 끝 검증) */
  private verifyContext(complete: boolean): VerifyContext {
    return {
      claimsResolved: [...this.resolvedClaims],
      botSeats: new Set(
        (this.lobby?.seats ?? [])
          .filter((s) => s.kind === "bot")
          .map((s) => s.seat),
      ),
      partial: this.everDisconnected || this.resumedClaims,
      gaps: [...this.claimGaps],
      complete,
    };
  }
  /** 새로고침 뒤 다시 들어온 기기(그 전에 받은 발표는 모른다) */
  private resumedClaims = false;
  /** 방장과 다시 이어진 뒤 아직 화면을 하나도 받지 못했다(끊긴 사이의 화면을 놓쳤을 수 있다) */
  private screenLost = false;
  /**
   * 화면을 놓쳤을 수 있어, 이만큼 더 받아야 마지막에 받은 화면이 방장의 지금 화면이다. 방장과 끊긴 것을 안 때부터 세고,
   * 환영을 받으면 그 앞에 모아 둔 화면들과 뒤에 오는 첫 화면까지로 다시 센다. 끊긴 것을 안 뒤 환영까지는 방장의 말을 모두
   * 모아 둔다(heldFromHost)
   */
  private screensBehind = 0;
  /** 받았지만 아직 확인을 시작하지 않은 끝 기록 */
  private earlyEnd: Extract<
    HostMessage<View, Event, ActionT>,
    { t: "audit" }
  > | null = null;
  /** 이 게임의 끝 기록을 받았다. 확인하는 동안에도 뒤에 온 화면과 두 번째 기록은 받지 않는다 */
  private endHeard = false;
  /** 이 게임의 결과를 알렸다 */
  private audited = false;
  /** 받은 끝 기록에서 게임이 끝나지 않았다(`AuditResult.midway`) */
  private endedMidway = false;
  /** 방장이 그 끝나지 않은 게임을 두고 넘어갔다고 알렸다. 한 번만 알린다 */
  private midwayTold = false;
  /** 방장이 나간 것으로 봐서 기록 없이 끝냈다(`emitHostLeft`). 돌아오면 푼다 */
  private auditMissing = false;
  private readonly listeners: {
    [K in keyof GuestEvents<View, ActionT, Event>]: Set<
      GuestEvents<View, ActionT, Event>[K]
    >;
  } = {
    lobby: new Set(),
    seat: new Set(),
    match: new Set(),
    rejected: new Set(),
    full: new Set(),
    kicked: new Set(),
    chat: new Set(),
    report: new Set(),
    hostLeft: new Set(),
    connection: new Set(),
    audit: new Set(),
    incident: new Set(),
    roundVerified: new Set(),
    archive: new Set(),
    rematch: new Set(),
  };
  /** 멘탈 포커 진행(이 방이 멘탈 포커일 때, 첫 화면을 받으면 만든다) */
  fair: KitFairSeat | null = null;
  /** 판을 시드로 정하는 판: 시드를 확인하기 전에 온 화면·걸음별 사건(멘탈 포커 진행은 시드가 있어야 만든다) */
  private seedEarly: {
    snapshots: { snapshot: Snapshot<View, Event>; queued: QueuedScreen }[];
    history: unknown[] | null;
  } = { snapshots: [], history: null };
  /** 멘탈 포커 판: 시작하자마자 공개된 시드 */
  private fairSeed: number | null = null;
  /**
   * 첫 판을 함께 섞는 참가자 자리: 시드를 받은 때의 사람 자리와 그 시드에 값을 낸 자리. 섞는 동안 나가 대기실에서 빠진
   * 자리도 들어 있다
   */
  private seedSeats: number[] = [];
  /**
   * 받은 시드를 확인하는 중(해시 계산이 비동기다). 메시지는 서로 기다리지 않고 처리되므로, 마이티·하트처럼 첫
   * 화면 뒤에 시드가 오는 판에서 방장이 곧바로 그만두면 판 끝 기록 검증이 시드 확인보다 먼저 돌 수 있다. 검증은
   * 이것을 먼저 기다린다
   */
  private seedCheck: Promise<void> | null = null;
  /** 진행 중인 판에 내가 보낸 섞기 증명 약속 */
  private ownCommits: Extract<FairMessage, { k: "sproof" }>[] = [];
  /** 일반 판: 게임 끝 검증 중인 복기용 기록 */
  private pendingArchive: ArchiveSource | null = null;
  /** 멘탈 포커 판: 게임 끝 검증에서 다시 계산한 기록(`finishAudit`이 결과와 함께 알린다) */
  private fairChecked: ArchiveSource | null = null;

  /** 복기용 기록에 남길 방장 컴퓨터의 계획 판 번호(컴퓨터가 있는 방만) */
  private archiveBotPlan(): { botPlan?: number } {
    const lobby = this.lobby;
    return lobby?.botLevel !== undefined
      ? { botPlan: lobbyBotPlan(lobby) }
      : {};
  }

  /** 멘탈 포커 판: 검증을 통과한 기록과 판별 실제 패를 복기용으로 알린다 */
  private emitArchive(
    rules: unknown,
    seed: number,
    log: readonly FairLogged[],
    place: AuditPlace,
  ): ArchiveSource | null {
    if (!this.fair) return null;
    const source: ArchiveSource = {
      rules,
      seed,
      log: [...log] as KitLoggedAction<unknown>[],
      ...this.archiveBotPlan(),
      deals: serializeDeals(
        this.fair.deals as ReadonlyMap<
          number,
          { cards: ReadonlyMap<number, string> }
        >,
      ),
    };
    for (const l of this.listeners.archive) l(source, this.playing(), place);
    return source;
  }

  /** 지금 내 자리와 함께 앉은 사람 */
  private place(): AuditPlace {
    return { seat: this.seat, lobby: this.lobby };
  }
  /** 진행을 만들기 전에 온 멘탈 포커 메시지 */
  private readonly fairEarly = new HeldFairs();
  /**
   * 실시간 청구 통로(`kit.claims`가 있는 게임). 청구를 모두에게 직접 보내고, 방장 발표를
   * 내가 받은 청구와 내 화면의 판으로 다시 계산해 맞춰 본다. 다르면 부정 알림을 낸다
   */
  readonly claims: ClaimHub<View> | null;

  constructor(
    options: GuestRoomOptions<Rules, State, View, ActionT, Event, Extra>,
  ) {
    this.kit = options.kit;
    this.sameDevice = sameDevice(options.transport, {
      known: this.prints,
      onKnown: (peerId) => {
        if ([...this.lastPeers.values()].includes(peerId)) this.persistFair();
      },
    });
    this.transport = this.sameDevice.transport;
    this.name = options.name;
    this.token = options.token;
    this.cameBack = options.token !== null;
    this.testRandom = options.testRandom ?? null;
    this.secret = options.secret ?? this.newGameSecret(1);
    this.startFacts = options.startFacts ?? null;
    this.folds = options.folds ?? [];
    this.reloaded = this.startFacts
      ? this.startFacts.begun === true || "early"
      : options.token !== null && options.startFacts === undefined;
    this.startUnheard =
      options.token !== null &&
      (options.startFacts === undefined ||
        options.startFacts?.unheard === true);
    this.startProblem = options.startFacts?.problem ?? null;
    this.commitHash = commit(this.secret);
    this.reconnectTimeoutMs = options.reconnectTimeoutMs ?? 60_000;
    this.clock = options.clock ?? realClock;
    this.missed = new MissedFair(this.clock);
    this.arrivals = new ArrivalBook(this.clock);
    this.unwatchVisibility = watchVisibility((hidden) => {
      this.hidden = hidden;
      this.arrivals.setHidden(hidden);
    });
    this.unwatchOffline = (options.watchOffline ?? watchOffline)(() => {
      this.wentOffline = true;
    });
    this.hostFingerprint = options.hostFingerprint ?? null;
    this.fairStore = options.fairStore ?? null;
    const saved = this.fairStore?.load();
    for (const [, peer, print] of saved?.lastPeers ?? [])
      if (print) this.prints.set(peer, print);
    this.foundBefore = this.startUnheard && saved?.foundBefore === true;
    this.unsaved = saved?.unsaved === true;
    this.noteLost = saved?.noteLost === true;
    this.lastTold = saved?.lastTold ?? null;
    this.unplayed = this.startUnheard && saved?.unplayed === true;
    this.rejudged = this.loadSaved()?.rejudged === true;
    this.unordered = this.loadSaved()?.unordered === true;
    this.claims = this.kit.claims
      ? new ClaimHub<View>({
          transport: this.transport,
          game: this.kit.id,
          spec: this.kit.claims,
          role: "guest",
          clock: this.clock,
          mySeat: () => this.seat,
          seatOfPeer: (peerId) => this.seatOfPeer(peerId),
          gameNo: () => this.gameNo,
          object: (seat, reason) => this.raiseIncident({ seat, reason }),
          unsure: () => this.noteUnsure(SHOUT_TIME_UNSURE),
          unannounced: () => this.noteUnsure(SHOUT_ANNOUNCE_UNSURE),
          rejudged: () => {
            this.rejudged = true;
            this.persistFair();
          },
          unordered: () => {
            this.unordered = true;
            this.persistFair();
          },
          hostPeer: () => this.hostId,
          hidden: () => this.hidden,
          // 멘탈 포커 방은 카드를 열 때까지 화면을 미룰 수 있어 판 번호가 방장보다 늦을 수 있다.
          strictAt: () => !this.lobby?.fair,
          // 토큰이 있으면 새로고침 뒤 다시 들어온 것이다(그 전에 낸 내 청구 아이디는 모른다).
          resumed: options.token !== null,
        })
      : null;
    this.resumedClaims = options.token !== null;
    // 새로고침 전에 받은 발표는 모른다: 처음부터 다시 받은 첫 발표까지가 끊긴 구간이다.
    if (this.resumedClaims) this.claimGaps.push(0);
    // 들은 발표를 남긴다(판 끝 다시 계산에서 `kit.verifyUnsigned`가 기록 속 청구 묶음과 맞춰 본다).
    this.claims?.onHeard((resolved) => {
      this.resolvedClaims.push(resolved);
      this.claimPlaces.push(
        this.screenLost ? Number.POSITIVE_INFINITY : (this.match?.place ?? 0),
      );
    });

    this.transport.onPeerJoin((peerId) => {
      const thoughtLinked = this.peers.has(peerId);
      this.peers.add(peerId);
      // 맡아 둔 말은 그 말을 한 연결의 것으로만 쓴다.
      if (this.heldBy.get(peerId) !== this.sameDevice.deviceOf(peerId))
        this.heldFromHost.delete(peerId);
      // 방장은 모르고 우리 둘 사이만 끊겼다 이어졌으면 대기실 정보가 바뀌지 않는다.
      const device = this.seatOfPeer(peerId);
      // 이어져 있다고 알던 참가자가 다시 보인다: 그 사람만 끊김을 알아챘다. 그사이 보낸 것은 닿지 않았을 수 있다.
      if (device && thoughtLinked) this.missed.unlinked(device);
      if (device !== null) this.resendDirect(device);
      if (device) {
        this.sendMissed(device, peerId);
        this.tellStopped();
      }
      // 이어져 있다고 알던 방장이 다시 보인다: 방장만 끊김을 알아챘다. 그사이 보낸 것은 방장이 버렸다.
      if (this.hostId === peerId) this.waitForHost();
      // 누가 방장인지 모르므로 새로 보이는 상대에게 들어가겠다고 알린다. 방장만 답한다.
      // 방장과 끊긴 뒤라면 다시 보이는 상대에게 토큰으로 들어가 같은 자리를 받는다.
      if (this.seat === null || this.hostId === null || this.hostId === peerId)
        void this.sendJoin(peerId);
    });
    this.transport.onPeerLeave((peerId) => {
      // 내가 방을 나가며 닫은 연결이다. 방장을 기다리지 않는다.
      if (this.left) return;
      this.peers.delete(peerId);
      const dropped = this.startPeers.get(peerId);
      if (dropped !== undefined) this.startDropped.add(dropped);
      if (this.peers.size === 0) this.startCutOff = true;
      this.strangerFair.delete(peerId);
      // 참가자가 보낸 것은 다시 이어지면 그 참가자와 방장이 다시 보낸다.
      if (peerId !== this.lastHostId) this.heldFromHost.delete(peerId);
      // 끊긴 것을 알아채기 전에 보낸 것도 닿지 않았을 수 있다.
      const seat = this.seatOfPeer(peerId);
      if (seat) this.missed.unlinked(seat);
      if (peerId !== this.hostId && peerId !== this.callerId) return;
      this.callerId = null;
      this.hostId = null;
      this.hostPlaying = false;
      this.sentHere = false;
      // 새로고침한 방장이 끊김을 알기 전에 먼저 보였을 수 있다. 보이는 상대 모두에게 들어가 본다.
      if (!this.hostClosed && this.seat !== null)
        for (const peer of this.peers) void this.sendJoin(peer);
      if (this.hostClosed) {
        this.emitHostLeft();
        return;
      }
      this.waitForHost();
    });
    // 방장에게 보낸 것이 빠졌으면 연결을 닫고 다시 들어가, 빠진 행동과 멘탈 포커 메시지를 다시 보낸다. 다른 참가자에게는
    // 연결을 두고 빠진 것만 다시 보낸다.
    this.transport.onSendFailed?.((peerId, message) => {
      if (peerId === this.hostId) this.transport.cut?.(peerId);
      else this.resendLater(peerId, message);
    });
    this.transport.onMessage((message, from) => {
      if (
        isHostMessage<View, Event, ActionT>(message) &&
        isWellFormed(message) &&
        (message.t !== "snapshot" || this.fitsView(message.view))
      )
        void this.onMessage(message, from);
    });
  }

  private fitsView(view: View): boolean {
    const told =
      this.startFacts && this.kit.decodeRules(this.startFacts.ruleCode);
    const most = maxViewChars(this.kit.id, told?.ok ? told.rules : null);
    return JSON.stringify(view).length <= most;
  }

  on<K extends keyof GuestEvents<View, ActionT, Event>>(
    event: K,
    listener: GuestEvents<View, ActionT, Event>[K],
  ): () => void {
    const set = this.listeners[event] as Set<typeof listener>;
    set.add(listener);
    return () => set.delete(listener);
  }

  /** 말한다. 방장이 이름을 붙여 모두에게 다시 보낸다 */
  chat(text: string): void {
    if (this.hostId) this.send({ t: "chat", text }, this.hostId);
  }

  /** 끝내기 투표에 표를 낸다(`LobbyState.endVote`) */
  vote(end: boolean): void {
    if (this.hostId) this.send({ t: "vote", end }, this.hostId);
  }

  /** 이 방장에게 낼 내 자리 토큰의 증명. 나가는 순간에는 만들 틈이 없어 자리를 받을 때 만들어 둔다 */
  private seatProof: { host: string; proof: string } | null = null;

  leave(): void {
    this.reconnectTimer?.();
    this.reconnectTimer = null;
    if (this.hostId) {
      const mine = this.seatProof;
      const proven =
        mine?.host === this.hostId ? { tokenProof: mine.proof } : {};
      this.send({ t: "leave", ...proven }, this.hostId);
    }
    this.claims?.close();
    this.unwatchVisibility();
    this.unwatchOffline();
    this.leaveTransport();
  }

  private leaveTransport(): void {
    this.left = true;
    this.stopWaiting();
    this.dealAsk?.stop();
    this.stopScreenWait?.();
    this.stopOrderWait?.();
    for (const { stop } of [...this.answerWaits]) stop();
    for (const cancel of this.resends.values()) cancel();
    this.transport.leave();
  }

  /** 방장과 끊겼다. 잠깐 끊겼을 수 있으니 바로 끝내지 않고, 방장이 다시 맞아 주기(`welcome`)를 기다린다 */
  private waitForHost(): void {
    this.everDisconnected = true;
    this.sawLive = false;
    this.markClaimGap();
    this.claims?.hostLost();
    this.arrivals.breakSegment();
    for (const l of this.listeners.connection) l("reconnecting");
    // 끊긴 것을 모르던 연결이면 여기부터 환영을 확인할 때까지 온 것을 모아 둔다(holdUntilWelcome).
    if (this.hostId !== null && !this.heldFromHost.has(this.hostId))
      this.heldFromHost.set(this.hostId, []);
    // 환영을 확인하지 못한 채 모은 것을 처리할 수도 있어 여기서도 센다.
    this.missScreens(this.heldFromHost.get(this.hostId ?? "") ?? []);
    this.reconnectTimer?.();
    this.askAgain(1);
  }

  /**
   * 환영이 사라졌거나 확인하지 못했으면(연결 지문을 못 읽음) 다시 청한다. 시계로만 청해, 가짜 방장이 틀린 환영을 많이
   * 보내도 요청이 늘지 않는다. 마지막까지 이어지지 않으면 방장이 나간 것으로 본다
   */
  private askAgain(nth: number): void {
    this.reconnectTimer = this.clock.after(
      this.reconnectTimeoutMs / REJOIN_ROUNDS,
      () => {
        if (nth === REJOIN_ROUNDS) {
          this.emitHostLeft();
          return;
        }
        const peers = this.hostId === null ? this.peers : [this.hostId];
        for (const peer of peers) void this.sendJoin(peer, true);
        this.askAgain(nth + 1);
      },
    );
  }

  private emitHostLeft(): void {
    this.hostGone = true;
    this.reconnectTimer?.();
    this.reconnectTimer = null;
    this.hearEnd();
    const why = this.wentOffline ? "offline" : "left";
    // 게임을 했는데 방장이 판 끝 기록을 공개하지 않고 나갔다(모의 침투 A2). 받은 기록을 확인하는 중이면 그 결과를 기다린다.
    if (this.match && !this.audited && !this.endHeard) {
      this.audited = true;
      this.auditMissing = true;
      // 잠깐 끊긴 방장이 돌아오면 다시 확인한다. 그래서 내 화면에만 알린다.
      this.tellAudit({
        ok: false,
        reason: why === "offline" ? OWN_OFFLINE_UNREAD : HOST_LEFT_UNREAD,
      });
    }
    for (const l of this.listeners.hostLeft) l(why);
  }

  /**
   * 들어가겠다고 청한다. `again`이면 앞서 보낸 값을 그대로 써서, 늦게 온 앞 환영도 받는다. `have`는 다시 받지 않아도 되는
   * 섞기 번호
   */
  private async sendJoin(
    peerId: string,
    again = false,
    have: number[] = [],
  ): Promise<void> {
    const nonce = (again && this.nonces.get(peerId)) || newSecret();
    this.nonces.set(peerId, nonce);
    this.send(
      {
        t: "join",
        name: this.name,
        // 토큰은 받는 사람 연결 아이디에 묶은 증명으로만 보낸다(엿들어도 다른 데서 못 쓴다).
        tokenProof: this.token ? await tokenProof(this.token, peerId) : null,
        commit: await this.commitHash,
        ...(this.startFacts?.revealed ? { used: true } : {}),
        nonce,
        folds: true,
        returns: true,
        bankruptBack: true,
        ...(have.length > 0 ? { have } : {}),
      },
      peerId,
    );
  }

  /** 이 연결이 초대 링크의 방장인가. 서명을 확인한다 */
  private async isGenuineHost(
    from: string,
    message: {
      seat: number;
      token: string;
      proof?: { key: string; sig: string };
    },
  ): Promise<boolean> {
    if (this.hostFingerprint === null) return true;
    const { seat, token } = message;
    return this.isSigned(from, message.proof, (request) =>
      welcomeStatement({ ...request, seat, token }),
    );
  }

  /**
   * 초대 링크의 방장이 한 거절인가. 아직 앉지 않았거나, 앉아 있다 끊긴 사람 가운데 확인할 기록이 없는 사람만
   * 듣는다(`nothingToCheck`, 이어져 있으면 `fromHost`가 가른다). 서명이 없으면(예전 화면의 방장, 다른 참가자) 듣지 않는다
   */
  private async isGenuineRefusal(
    from: string,
    message: { t: Refusal; proof?: { key: string; sig: string } },
  ): Promise<boolean> {
    const signed = await this.isSigned(from, message.proof, (request) =>
      refusalStatement({ ...request, kind: message.t }),
    );
    // 받은 끝 기록을 확인하는 중이면 그 결과부터 알린다
    if (signed) await this.endChecked();
    // 확인하는 사이 앉았을 수 있어 확인한 뒤에 본다
    if (!signed || this.hostId !== null) return false;
    return this.lastHostId === null || this.nothingToCheck;
  }

  /**
   * 방장에게 더 받아 확인할 기록이 없다: 대기실에 있었거나, 시작만 들었거나(첫 화면 전), 끝난 게임의 확인을 마쳤다. 화면을
   * 받은 게임이나 확인하지 못한 앞 게임이 있으면 아니다
   */
  private get nothingToCheck(): boolean {
    if (this.match) return this.audited && !this.auditMissing;
    if (this.startUnheard) return false;
    const { shown, over, problem } = this.startFacts ?? {};
    return !shown && !over && !problem;
  }

  /** 앉지 못한 것이 정해졌다: 방장을 더 기다리지 않는다 */
  private stopWaiting(): void {
    this.reconnectTimer?.();
    this.reconnectTimer = null;
  }

  /** 초대 링크의 방장이 이 연결에서 보낸 내 입장 요청에 대고 서명한 문장인가 */
  private async isSigned(
    from: string,
    proof: { key: string; sig: string } | undefined,
    statement: (request: {
      game: string;
      nonce: string;
      peerId: string;
      dtls: { host: string; guest: string } | null;
    }) => string,
  ): Promise<boolean> {
    const nonce = this.nonces.get(from);
    if (this.hostFingerprint === null || !nonce || !proof) return false;
    // WebRTC 연결이면 내가 본 이 연결의 인증서가 방장이 서명한 것과 같아야 한다(신호 릴레이 중간자).
    // 지문을 못 얻는 WebRTC 연결은 확인하지 못하므로 믿지 않는다(지문을 빼서 피해 가지 못하게).
    const dtls = await connectionFingerprints(this.transport, from);
    if (this.transport.fingerprints && !dtls) return false;
    return verifyHostProof(
      this.hostFingerprint,
      proof,
      statement({
        game: this.kit.id,
        nonce,
        peerId: this.transport.selfId,
        dtls: dtls ? { host: dtls.remote, guest: dtls.local } : null,
      }),
    );
  }

  /** 방장으로 확인한 연결에서 온 메시지인가(확인 전이면 서명이 없는 옛 방식만 받는다) */
  private fromHost(from: string): boolean {
    return this.hostId === null
      ? this.hostFingerprint === null
      : from === this.hostId;
  }

  private send(message: GuestMessage<ActionT>, to: string): void {
    this.transport.send(message, to);
  }

  /**
   * 연결 아이디 → 자리(대기실에 적힌 연결). 모르면 null. 새로고침한 방장에게 아직 다시 들어가지 않은 사람은 대기실에 연결이
   * 없다. 나와는 그대로 이어져 있으니, 비어 있는 자리는 마지막으로 이어져 있던 연결로 본다. 대기실에 적힌 연결을 먼저
   * 찾는다: 방장이 지금 알려 준 것이 옛 기억보다 맞다
   */
  private seatOfPeer(peerId: string): number | null {
    if (peerId === this.hostId) return 0;
    const guests = this.lobby?.seats.filter((s) => s.kind === "guest") ?? [];
    const seat =
      guests.find((s) => s.peerId === peerId) ??
      guests.find((s) => !s.peerId && this.lastPeers.get(s.seat) === peerId);
    return seat ? seat.seat : null;
  }

  /** `relayed`면 다시 연결하며 방장이 다시 보낸 지난 메시지 */
  private onFair(tagged: FairMessage, from: number, relayed = false): void {
    // 한 판 더: 앞 게임 메시지는 버리고, 내가 아직 시작하지 않은 다음 게임 것은 시작할 때까지 둔다.
    const g = fairGameOf(tagged);
    if (g < this.gameNo) return;
    if (g > this.gameNo) {
      this.futureFair.add({ message: tagged, from, relayed });
      return;
    }
    const message = untagFair(tagged);
    if (!this.fair) {
      this.fairEarly.add({ message, from, relayed });
      return;
    }
    this.fair.receive(message, from, relayed, this.screensBehind > 0);
  }

  /** 화면을 놓쳤을 수 있다. `held`는 그 전에 받아 아직 처리하지 않은 방장 메시지다 */
  private missScreens(
    held: readonly HostMessage<View, Event, ActionT>[],
  ): void {
    if (!this.fair) return;
    const screens = held.filter(
      (m) =>
        !isFairMessage(m) &&
        this.isCurrentScreen(m) &&
        (gameOf(m) ?? this.gameNo) >= this.gameNo,
    );
    this.screensBehind = screens.length + 1;
  }

  /**
   * 이 화면이 방장의 지금 화면인가. 예전 화면의 방장은 끊긴 사이 보낸 화면이 환영 뒤에 섞여 올 수 있어, 다시 맞춘 화면만
   * 그렇게 본다
   */
  private isCurrentScreen(message: HostMessage<View, Event, ActionT>): boolean {
    return (
      message.t === "snapshot" &&
      (message.resync === true || !hostIsOutdated(this.lobby))
    );
  }

  /** 첫 화면을 받으면 멘탈 포커 진행을 만든다 */
  /** 기기 번호(자리)로 연결 아이디. 방장 기기는 0 */
  private peerOfDevice(device: number): string | null {
    if (device === 0) return this.hostId;
    return (
      this.lobby?.seats.find((s) => s.seat === device && s.kind === "guest")
        ?.peerId ?? null
    );
  }

  private ensureFair(): typeof this.fair {
    if (this.fair) return this.fair;
    const lobby = this.lobby;
    if (!lobby?.fair || this.seat === null) return null;
    const rules = this.kit.decodeRules(lobby.ruleCode);
    if (!rules.ok) return null;
    const seat = this.seat;
    const fairTable = this.kit.fairTable;
    if (!fairTable) throw new Error(FAIR_TABLE_MISSING);
    // 판을 시드로 정하는 판(화투 셋·원카드)은 시드로 판마다의 선(나이롱뽕 손패 장수)을 계산하므로 시드를 확인한 뒤에 만든다.
    if (fairTable.seeded && this.fairSeed === null) return null;
    this.foundIncident ??= this.savedIncident();
    // 새로고침하지 않은 게임이면 이어받을 것이 없다. 작은 칸만 사라져도 남긴 것이 있는 것처럼 읽힌다.
    const saved = this.reloaded === false ? null : this.loadSaved();
    this.resumedFair = saved !== null;
    this.lostUpTo = saved?.lostUpTo ?? null;
    // 만든 때의 게임 번호. 한 판 더 뒤 앞 게임 진행이 늦게 보내거나 알리는 것은 버린다.
    const gen = this.gameNo;
    const live = () => gen === this.gameNo;
    /** 새로고침하기 전에 이미 멈췄다. 까닭은 그때 정해졌으니 그 뒤에 찾은 것은 알리지 않는다 */
    const sealed = sealsDevice(this.foundIncident?.reason);
    const common = {
      seat,
      sealed,
      guestSeats: fairTable.seeded
        ? this.seedSeats
        : lobby.seats.filter((s) => s.kind === "guest").map((s) => s.seat),
      group: lobby.fair.group,
      broadcast: (message: FairMessage) => {
        if (!live()) return;
        const tagged = tagFair(message, gen);
        this.rememberOwn(tagged, null);
        this.noteBroadcast(tagged);
        this.transport.send(tagged);
      },
      onIncident: (incident: Incident) => {
        if (!live() || sealed) return;
        // 누가 했는지 확인하는 중이던 것은 확인을 마친 것으로 바꾼다
        if (!this.foundIncident || this.foundIncident.pending)
          this.foundIncident = incident;
        this.persistFair();
        this.raiseIncident(incident, true);
      },
      clock: this.clock,
      ...(saved ? { restore: saved.snapshots } : {}),
      lostUpTo:
        this.unsaved || this.noteLost
          ? (this.lostUpTo ?? Number.POSITIVE_INFINITY)
          : 0,
      ...(saved?.released ? { released: saved.released } : {}),
      ...(saved?.told ? { told: saved.told } : {}),
      ...(saved?.heard ? { heard: saved.heard } : {}),
      onRelease: () => {
        if (live()) this.persistFair();
      },
      sentByMe: (action: unknown) => this.sentByMe(action),
      hostPromises: () => !hostIsOutdated(this.lobby),
      hostLink: () => this.lastHostId,
      // 방장은 앉아 있는 사람이 다시 들어오겠다고 해도 그 사람이 놓친 것을 모두 다시 보낸다.
      onKeysMissing: () => {
        if (live() && this.hostId !== null) void this.sendJoin(this.hostId);
      },
      ...(this.testRandom
        ? { testRandom: this.testRandom.child(`g${gen}`) }
        : {}),
    };
    const deliver = (view: View, events: Event[], late?: LateView<View>) => {
      if (live()) this.deliver({ view, events }, late);
    };
    const verify = (deal: number, log: unknown) => {
      if (live()) void this.verifyRound(deal, log as FairLogged[]);
    };
    const fair = fairTable.guest({
      ...common,
      rules: rules.rules,
      ...(fairTable.seeded ? { seed: this.fairSeed as number } : {}),
      // 넘긴 카드 열쇠(하트)는 받는 기기에게만 직접 보낸다(방장을 거치지 않는다).
      sendTo: (message, device) => {
        if (!live()) return;
        const tagged = tagFair(message, gen);
        if (device === 0) this.rememberOwn(tagged, 0);
        this.sendDirect(tagged, device);
      },
      onSnapshot: deliver,
      onVerify: verify,
    });
    this.fair = fair;
    // 아무 말 없이 멈춰 있지 않게 까닭을 다시 알린다.
    if (sealed && this.foundIncident)
      this.raiseIncident(this.foundIncident, true);
    // 다시 들어가겠다는 요청이다. 방장은 이어진 채 온 요청에도 다시 이어진 사람에게처럼 놓친 것을 보낸다. 끝난 판의 덱까지
    // 되풀이해 받지 않게 다 가진 섞기를 알린다. 새로고침한 적이 있으면 모두 다시 받는다.
    const asking = new AskWhileDealing(this.clock, () => {
      if (this.hostId === null || this.foundIncident || this.hostStopped)
        return;
      const have = this.reloaded === false ? fair.device.wholeDeals() : [];
      void this.sendJoin(this.hostId, true, have);
    });
    this.dealAsk = asking;
    fair.coordinator.onBusy((busy) => {
      if (live() && !this.left) asking.dealing(busy !== null);
    });
    if (this.reloaded === false) fair.device.neverReloaded();
    this.restoreMoves(saved);
    // 새로고침하기 전에 보낸 것이 닿았는지 모르니 지금 보이는 사람에게 다시 보낸다.
    this.direct = new Map(saved?.direct ?? []);
    for (const [seat, peer] of saved?.lastPeers ?? []) {
      const now = this.lobby?.seats.find((s) => s.seat === seat);
      if (now && now.kind !== "guest") continue;
      if (!this.lastPeers.has(seat)) this.lastPeers.set(seat, peer);
    }
    for (const device of this.direct.keys()) this.resendDirect(device);
    fair.device.on("persist", () => this.persistFair());
    watchFairDevice(fair.device);
    const lastSent = this.restoredSent.at(-1);
    if (lastSent) fair.restoreSent?.(cardsOf(lastSent));
    // 화면보다 먼저 푼다.
    for (const { message, from, relayed } of this.fairEarly.take())
      fair.receive(message, from, relayed, true);
    if (fairTable.seeded) {
      // 시드가 공개됐으니 첫 판 섞기에 끼고, 시드를 확인하기 전에 온 걸음별 사건·화면을 넘긴다.
      fair.start?.();
      const history = this.seedEarly.history;
      this.seedEarly.history = null;
      if (history) fair.history(history);
      for (const { snapshot, queued } of this.seedEarly.snapshots.splice(0))
        this.passScreen(fair, snapshot, queued);
    }
    return fair;
  }

  /**
   * 내가 이 행동을 보내고 결과를 기다리나. 새로고침한 뒤에는 되살린 목록이 방장 기록 속 내 행동보다 하나 많은지로 본다
   * (`RemoteMatch.restore`와 같다). 방장 시계가 넣는 행동은 내가 보내지 않으므로 늘 참이다
   */
  private sentByMe(action: unknown): boolean {
    if (isUnsigned(this.kit, action as ActionT)) return true;
    const { match, restoredSent } = this;
    if (this.mayWaitForgotten()) return true;
    const waiting = match
      ? match.awaiting()
      : restoredSent.length === (this.screenQueue.at(-1)?.mine ?? -1) + 1;
    const last = match ? match.latest : restoredSent.at(-1);
    if (!waiting || !last) return false;
    // 방장은 연 카드의 자리와 쓴 시간을 덧붙인다.
    const bare = (sent: unknown) => {
      const { timing } = this.kit;
      const own = timing ? timing.strip(sent as ActionT) : sent;
      const { fairSlots: _, ...rest } = own as { fairSlots?: unknown };
      return JSON.stringify(rest);
    };
    return bare(JSON.parse(last.action)) === bare(action);
  }

  /**
   * 새로고침 직전에 보내고 남기지 못한 행동의 결과를 방장이 아직 내지 않았을 수 있나. 새로고침한 뒤 보낸 행동이 하나라도
   * 기록에 들었으면 그 앞의 결과는 모두 나왔다
   */
  private mayWaitForgotten(): boolean {
    const sent = this.match?.outbox.length ?? 0;
    const answered = this.match?.awaiting() ? sent - 1 : sent;
    return this.mayForget && answered <= this.restoredSent.length;
  }

  /** 이 게임에서 보낸 행동을 새로고침하며 잊었을 수 있나. 앞 게임에서 넘어온 표시만으로는 아니다 */
  private get mayForget(): boolean {
    return this.unsaved && this.reloaded !== false;
  }

  /** 나를 뺀 다른 참가자의 자리 */
  private otherGuests(): number[] {
    return (this.lobby?.seats ?? [])
      .filter((s) => s.kind === "guest" && s.seat !== this.seat)
      .map((s) => s.seat);
  }

  private isLinked(peer: string | null): peer is string {
    return peer !== null && this.peers.has(peer);
  }

  /** 모두에게 보내는 메시지를, 지금 나와 이어져 있지 않은 참가자에게는 이어진 뒤에 보내게 남긴다 */
  private noteBroadcast(message: FairMessage): void {
    this.missed.sent(
      message,
      this.otherGuests().filter((s) => !this.isLinked(this.peerOfDevice(s))),
    );
  }

  /** 이어져 있는 참가자에게 보내던 것이 사라졌다. 조금 뒤 다시 보낸다. 그사이 끊기면 다시 이어졌을 때 보낸다 */
  private resendLater(peerId: string, message: unknown): void {
    const seat = this.seatOfPeer(peerId);
    if (!seat || !isFairMessage(message) || fairGameOf(message) !== this.gameNo)
      return;
    // 넘긴 카드의 열쇠는 `direct`에 있다.
    if (message.k !== "handover") this.missed.add(seat, [message]);
    if (this.resends.has(seat)) return;
    this.resends.set(
      seat,
      this.clock.after(RESEND_MS, () => {
        this.resends.delete(seat);
        this.resendDirect(seat);
        this.sendMissed(seat, this.peerOfDevice(seat));
      }),
    );
  }

  /** 이 자리와 이어졌으면 그 사람만 받지 못한 것을 보낸다(받는 쪽은 같은 것을 여러 번 받아도 된다) */
  private sendMissed(seat: number, peer: string | null): void {
    if (!this.isLinked(peer)) return;
    for (const message of this.missed.take(seat))
      this.transport.send(message, peer);
  }

  /** 내가 보낸 멘탈 포커 메시지를 기억한다(묻는 말에 한 답은 그때뿐이라 뺀다) */
  private rememberOwn(message: FairMessage, to: number | null): void {
    if (message.k === "answer") return;
    // 섞기 증명 약속은 커서 진행 중인 판 것만 메모리에 둔다(새로고침한 방장이 nonce를 공개하는 데 필요하다).
    if (message.k === "sproof" && message.commit) {
      this.ownCommits = [
        ...this.ownCommits.filter((m) => m.deal >= message.deal),
        message,
      ];
      return;
    }
    const key = JSON.stringify(message);
    if (this.ownFairSeen.has(key)) return;
    this.ownFairSeen.add(key);
    this.ownFair.push({ message, to });
  }

  /** 새로고침한 방장에게 내가 보냈던 멘탈 포커 메시지를 다시 보낸다(새로고침하는 사이에 닿지 못했을 수 있다) */
  private resendOwnFair(hostId: string): void {
    for (const { message } of this.ownFair)
      this.transport.send(message, hostId);
    for (const message of this.ownCommits) this.transport.send(message, hostId);
  }

  /** 앞 게임을 검증하는 사이 받은 새 게임의 대기실. 누가 이어져 있는지만 본다. 자리가 바뀌었을 수 있어 검증에는 쓰지 않는다 */
  private nextLobby: LobbyState | null = null;
  private readonly nextLobbyWaits = new Set<() => void>();

  private seeNextLobby(lobby: LobbyState): void {
    this.nextLobby = lobby;
    for (const probe of [...this.nextLobbyWaits]) probe();
  }

  /** 이 게임의 참가자가 지금 방장과 이어져 있나. 새 게임에서 자리를 비웠으면 아니다 */
  private isHere(seat: number): boolean {
    const lobby = this.nextLobby ?? this.lobby;
    const now = lobby?.seats.find((s) => s.seat === seat);
    return now?.kind === "guest" && now.connected;
  }

  /**
   * 게임이 시작된 뒤에는 사람 자리가 컴퓨터 자리로 바뀌지 않는다. 시드를 받기 전에 비는 자리만 컴퓨터가 맡는다. 뺀
   * 자리는 `holdStart`가 시작할 때 들은 것으로 채운다
   */
  private keepPeople(lobby: LobbyState): LobbyState {
    const { startFacts } = this;
    if (!startFacts?.begun) return lobby;
    const people = new Set(
      startFacts.seats.filter((s) => s.kind === "guest").map((s) => s.seat),
    );
    const seats = lobby.seats.filter(
      (s) => s.kind !== "bot" || !(people.has(s.seat) || s.seat === this.seat),
    );
    return seats.length === lobby.seats.length ? lobby : { ...lobby, seats };
  }

  private onLobby(heard: LobbyState): void {
    // 새 게임으로 넘어왔으니 넘어오는 사이에 미리 본 소식은 쓰지 않는다.
    this.nextLobby = null;
    this.sameDevice.seated(heard.seats);
    const told = this.keepPeople(heard);
    // 시작한 뒤에는 규칙·방 종류·자리를 바꿔 알려도 시작할 때 들은 값으로 본다.
    if (this.startFacts) this.startFacts = vacatedIn(this.startFacts, told);
    const lobby = this.startFacts ? holdStart(told, this.startFacts) : told;
    const before = new Map(
      [...this.direct.keys()].map((d) => [d, this.peerOfDevice(d)]),
    );
    const linked = new Map(
      this.otherGuests().map((seat) => [seat, this.peerOfDevice(seat)]),
    );
    this.lobby = lobby;
    if (this.startAwaitsLobby && this.hostId !== null)
      void this.hearStart(this.startAwaitsLobby, this.hostId);
    const known = [...this.lastPeers].join();
    for (const s of lobby.seats)
      if (s.kind !== "guest") this.lastPeers.delete(s.seat);
      else if (s.peerId) this.lastPeers.set(s.seat, s.peerId);
    if ([...this.lastPeers].join() !== known) this.persistFair();
    for (const l of this.listeners.lobby) l(lobby);
    // 받을 사람이 돌아왔다.
    for (const [device, peer] of before)
      if (this.peerOfDevice(device) !== peer) this.resendDirect(device);
    for (const [from, messages] of [...this.strangerFair]) {
      const seat = this.seatOfPeer(from);
      if (seat === null) continue;
      this.strangerFair.delete(from);
      for (const message of messages)
        if (isFairMessage(message)) this.onFair(message, seat);
        else this.hearIncident(message, seat);
    }
    for (const seat of this.otherGuests()) {
      const peer = this.peerOfDevice(seat);
      // 연결이 바뀌었다. 옛 연결이 끊긴 것을 내가 알아채기 전일 수 있고, 나중에 알아채도 어느 자리였는지 모른다.
      if (linked.get(seat) && linked.get(seat) !== peer)
        this.missed.unlinked(seat);
      this.sendMissed(seat, peer);
    }
    this.tellStopped();
  }

  /**
   * 한 기기에게만 보내고, 놓치면 다시 보내게 남긴다. 받을 연결은 그 판에서 처음 보낼 때 정한 것으로 둔다. 증명을 붙여
   * 다시 보내는 사이에도 바뀐 연결을 따라가지 않는다
   */
  private sendDirect(message: FairMessage, device: number): void {
    const before = this.direct.get(device) ?? [];
    const dealOf = (m: FairMessage) => (m as { deal?: number }).deal;
    const first = before.find(
      (sent) =>
        fairGameOf(sent.message) === fairGameOf(message) &&
        dealOf(sent.message) === dealOf(message),
    );
    const to = first
      ? first.to
      : (this.peerOfDevice(device) ?? this.lastPeers.get(device) ?? null);
    this.direct.set(
      device,
      keepDirect(
        before.map((sent) => sent.message),
        message,
      ).map(
        (m) => before.find((sent) => sent.message === m) ?? { message: m, to },
      ),
    );
    this.persistFair();
    const peer = this.peerOfDevice(device);
    if (peer && maySend(device, peer, to)) this.transport.send(message, peer);
  }

  /** 그 기기에게만 보냈던 것을 같은 연결에 다시 보낸다(받는 쪽은 같은 것을 여러 번 받아도 된다) */
  private resendDirect(device: number): void {
    const peer = this.peerOfDevice(device);
    if (!peer) return;
    for (const { message, to } of this.direct.get(device) ?? [])
      if (maySend(device, peer, to)) this.transport.send(message, peer);
  }

  /** 새로고침 전에 보낸 행동(되살린 대국의 `sent` 앞에 붙인다) */
  private restoredSent: SentAction[] = [];
  /** 새로고침 전에 방장이 앞으로 돌아갔을 때 그대로 남은 내 행동 수(`FairSaved.keptMoves`) */
  private restoredKeptMoves: number | undefined;
  /** 새로고침 전에 전과 다른 행동을 고른 적이 있다(`FairSaved.withdrew`) */
  private restoredWithdrew: true | undefined;
  /** 새로고침 전에 거절된 행동 */
  private restoredRejections: Rejection[] = [];
  /** 새로고침 전에, 게임이 끝난 뒤 거절된 행동 */
  private restoredRefusal: string | null = null;
  /** 마지막으로 이어진 뒤에 방장이 화면을 보냈다(방장이 대국을 가지고 있다) */
  private hostPlaying = false;
  /** 마지막으로 이어진 뒤에 끝나지 않은 화면을 받았다 */
  private sawLive = false;
  /** 그렇게 이어진 채로 끝 화면을 받았다: 끝나는 동안 끊긴 줄 몰랐다 */
  private endedHere = false;
  /** 새로고침한 방장이 내가 본 것과 다른 판에서 외침을 판정했다. 이 게임은 끝까지 맞아도 확인하지 못한 게임이다 */
  private rejudged = false;
  /** 외침 발표의 순서를 맞춰 보지 못했다. 이 게임은 끝까지 맞아도 확인하지 못한 게임이다 */
  private unordered = false;
  /** 마지막으로 이어진 뒤에 내가 행동을 보냈다 */
  private sentHere = false;
  /** 방장이 부정을 찾아 판을 멈췄다고 알렸다 */
  private hostStopped = false;
  /** 이 게임의 판을 멈췄다고 알린 다른 자리. 방장은 새로고침하고 돌아와 이어 갈 수 없을 때만 스스로 멈춘다 */
  private readonly stoppedSeats = new Set<number>();
  /** 자리 → 내가 판을 멈췄다고 다시 알린 그 자리의 연결 */
  private readonly stopTold = new Map<number, string>();

  /** 내 기기가 판을 멈췄으면, 그 뒤에 새로 이어진 참가자에게도 알린다. 듣지 못하면 내가 까닭 없이 답하지 않는 것으로 보인다 */
  private tellStopped(): void {
    if (!sealsDevice(this.foundIncident?.reason)) return;
    const stop = this.notices.find(
      (n) => n.t === "incident" && sealsDevice(n.reason),
    );
    if (!stop) return;
    for (const seat of this.otherGuests()) {
      const peer = this.peerOfDevice(seat);
      if (!this.isLinked(peer) || this.stopTold.get(seat) === peer) continue;
      this.stopTold.set(seat, peer);
      this.transport.send(stop, peer);
    }
  }

  /** 섞고 나누는 일이 끝나지 않으면 놓친 것을 방장에게 다시 청한다 */
  private dealAsk: AskWhileDealing | null = null;

  /** 자리를 모르는 연결의 것을 맡아 둔다. 하나가 쏟아 내도 끝없이 쌓이지 않고 다른 연결의 것을 막지 않게 연결마다 센다 */
  private holdStranger(
    message: FairMessage | IncidentReport,
    from: string,
  ): void {
    const kept = this.strangerFair.get(from) ?? [];
    if (kept.length < STRANGER_FAIR) kept.push(message);
    this.strangerFair.set(from, kept);
    // 연결이 너무 많으면 가장 먼저 맡은 연결의 것부터 버린다. 정직한 참가자는 곧 자리를 알게 되어 오래 머물지 않는다.
    for (const oldest of this.strangerFair.keys()) {
      if (this.strangerFair.size <= STRANGER_PEERS) break;
      this.strangerFair.delete(oldest);
    }
  }

  /** 이 자리의 연결에서 온 부정 알림. 남의 자리 이름으로 알린 것은 듣지 않는다 */
  private hearIncident(message: IncidentReport, seat: number): void {
    if (seat !== this.seat && seat === message.reporter)
      this.noteIncident(message, seat);
  }

  /** 방장이 이 게임을 시작한 뒤 새로고침하고 돌아왔거나, 시작한 연결을 몰라 그랬는지 알 수 없다 */
  private hostMayBeBack(): boolean {
    return this.startFacts?.hostLink !== this.lastHostId;
  }

  /** 다른 기기가 부정을 알렸다(방장이면 판도 멈췄다). `quiet`면 적기만 하고 화면에 알리지 않는다 */
  private noteIncident(
    message: IncidentReport,
    seat: number,
    quiet = false,
  ): void {
    if (typeof message.reason !== "string") return;
    const past = ofOtherGame(message, this.playing());
    if (seat === 0 && !past) {
      this.hostStopped = true;
      if (message.reason === UNDONE_DIFFERS && this.hostMayBeBack())
        this.stoppedSeats.add(0);
    } else if (!past && sealsDevice(message.reason)) {
      // 다시 이어지면 또 온다.
      if (this.stoppedSeats.has(seat)) return;
      this.stoppedSeats.add(seat);
    }
    if (quiet) return;
    for (const l of this.listeners.incident)
      l({
        reporter: seat,
        ...(past ? { past } : {}),
        ...(message.pending === true ? { pending: true } : {}),
        seat: accusedSeat(message, this.playing()),
        reason: message.reason.slice(0, 200),
        own: false,
        halted: seat === 0 && !past,
      });
  }

  /** 이 게임 시드에 넣을 내 비밀 값. 제품은 Web Crypto, 시험 난수원이 있으면 게임 번호로 정한다 */
  private newGameSecret(gameNo: number): string {
    return this.testRandom?.secret(`guest/g${gameNo}`) ?? newSecret();
  }

  /**
   * 지금 하는 게임의 번호. 시작할 때 들은 값이 있으면 그 게임이다(돌아온 나에게 방장이 다른 번호를 말해도 바뀌지 않는다).
   * 화면은 복기·내 기록·검증 기록을 모두 이 번호로 남긴다
   */
  playing(): number {
    return this.startFacts?.gameNo ?? this.gameNo;
  }

  /** 이 게임에서 새로고침하기 전에 남긴 것 */
  private loadSaved(): FairSaved | null {
    const saved = this.fairStore?.load() ?? null;
    return saved && (saved.gameNo ?? this.playing()) === this.playing()
      ? saved
      : null;
  }

  /**
   * 내 기기가 찾아 남긴 부정. 시작할 때 들은 값이 탭에 없었으면 몇 번째 게임이었는지 방장의 말밖에 없어, 번호가 달라도 이어 간다
   */
  private savedIncident(): Incident | null {
    const saved = this.startUnheard ? this.fairStore?.load() : this.loadSaved();
    return saved?.foundIncident ?? null;
  }

  /**
   * 일반방: 새로고침하기 전에 보낸 행동을 되살리고, 남지 않은 것이 몇인지 정한다. `mine`은 방장이 말한 기록 속 내 행동
   * 수다. 남겨 둔 수는 방장의 말로 줄이지 않는다
   */
  private resumeMoves(mine = 0): void {
    const saved = this.loadSaved();
    this.restoreMoves(saved);
    const whole = saved ? saved.lost === undefined : this.reloaded === "early";
    if (whole && !this.unsaved) return;
    this.lostMoves = Math.max(
      saved?.lost ?? 0,
      mine - this.restoredSent.length,
    );
  }

  private restoreMoves(saved: FairSaved | null): void {
    this.restoredKeptMoves = saved?.keptMoves;
    this.restoredWithdrew = saved?.withdrew;
    this.restoredRefusal = saved?.refusedAfterEnd ?? null;
    if (saved?.endedHere) this.endedHere = true;
    this.restoredSent = (saved?.sent ?? []).map((s) =>
      typeof s === "string"
        ? { action: s, id: randomId(), screen: null, saw: null }
        : s,
    );
    this.restoredRejections = (saved?.rejections ?? []).map((r) => ({
      ...r,
      saw: null,
    }));
  }

  /** 거절된 행동은 게임 끝까지 쌓인다. 그때 본 화면은 지문으로 바꿔 짧게 남긴다 */
  private shortenScreen(rejection: Rejection | undefined): void {
    const screen = rejection?.screen;
    if (!screen) return;
    void screenPrint(screen).then((print) => {
      rejection.screen = print;
      if (this.match?.rejections.includes(rejection)) this.persistFair();
    });
  }

  /** 새로고침에 대비해 남긴다. 일반방은 대국이 생긴 뒤 보낸 행동만 남긴다 */
  private persistFair(): void {
    if (!this.fairStore) return;
    if (!this.playable) return;
    const keptMoves = this.match
      ? this.match.keptUpTo(this.fair?.hostSteps.kept ?? null)?.moves
      : this.restoredKeptMoves;
    const since =
      this.kit.timing && !this.fair ? this.arrivals.lastSince : null;
    this.fairStore.save({
      ...(keptMoves === undefined ? {} : { keptMoves }),
      ...(since === null ? {} : { screenSince: since }),
      ...((this.match?.withdrew ?? this.restoredWithdrew)
        ? { withdrew: true as const }
        : {}),
      gameNo: this.playing(),
      snapshots: this.fair?.device.snapshotAll() ?? {},
      sent: this.match ? [...this.match.outbox] : this.restoredSent,
      ...(this.lostMoves === null ? {} : { lost: this.lostMoves }),
      ...(this.match?.refusedAfterEnd
        ? { refusedAfterEnd: this.match.refusedAfterEnd }
        : {}),
      ...(this.endedHere ? { endedHere: true as const } : {}),
      ...(this.rejudged ? { rejudged: true as const } : {}),
      ...(this.unordered ? { unordered: true as const } : {}),
      rejections: this.match
        ? [...this.match.rejections]
        : this.restoredRejections,
      ...(this.direct.size > 0 ? { direct: [...this.direct] } : {}),
      lastPeers: [...this.lastPeers].map(([seat, peer]) => {
        const print = this.prints.get(peer);
        return print ? [seat, peer, print] : [seat, peer];
      }),
      ...(this.foundIncident ? { foundIncident: this.foundIncident } : {}),
      ...this.acrossGames(),
      ...this.lostDeals(),
      ...(this.fair && this.fair.releases.items.length > 0
        ? { released: this.fair.releases.items }
        : {}),
      ...(this.fair?.toldQueries?.length
        ? { told: this.fair.toldQueries }
        : {}),
      ...(this.fair ? { heard: this.fair.keptHeard } : {}),
    });
  }

  /**
   * 시작할 때 들은 값이 탭에 없는 채 새 자리를 받았다. 탭에 남긴 부정이 새 게임의 것인지 알 수 없어, 결과로 알리지 않고
   * 찾은 것이 있었다는 사실만 남긴다(`foundBefore`). 그때 모두에게 알린 것은 그대로다
   */
  private doubtSavedIncident(): void {
    const saved = this.startUnheard ? this.fairStore?.load() : null;
    if (!saved?.foundIncident) return;
    this.foundBefore = true;
    const { foundIncident: _, ...rest } = saved;
    this.fairStore?.save({ ...rest, foundBefore: true });
  }

  /** 대국이나 멘탈 포커 진행이 있어 지금 게임의 것을 남길 수 있다 */
  private get playable(): boolean {
    return this.fair !== null || (this.match !== null && !this.lobby?.fair);
  }

  /** 새로고침하기 전에 남기지 못한 것이 어느 판까지인지. 새 판을 섞기 전에는 모른다 */
  private lostDeals(): Pick<FairSaved, "lostUpTo"> {
    if (!this.unsaved && !this.noteLost) return {};
    this.lostUpTo ??= this.fair?.device.lastLostDeal ?? null;
    return this.lostUpTo === null ? {} : { lostUpTo: this.lostUpTo };
  }

  /** 게임 하나의 것이 아니라 다음 게임으로 넘어가도 남는 것 */
  private acrossGames() {
    return {
      ...(this.foundBefore ? { foundBefore: true as const } : {}),
      ...(this.unsaved ? { unsaved: true as const } : {}),
      ...(this.noteLost ? { noteLost: true as const } : {}),
      ...(this.lastTold ? { lastTold: this.lastTold } : {}),
      ...(this.unplayed ? { unplayed: true as const } : {}),
    };
  }

  /** 탭에 남긴 이 게임의 것을 지운다. 다음 게임으로 넘어가도 남는 것은 어느 게임의 것도 아니게(0번) 남긴다 */
  private clearFairStore(): void {
    this.fairStore?.clear();
    const kept = this.acrossGames();
    if (Object.keys(kept).length > 0)
      this.fairStore?.save({ gameNo: 0, snapshots: {}, sent: [], ...kept });
  }

  /** 알린 결과가 바뀌었다. 게임의 것은 남긴 그대로 두고 고쳐 남긴다 */
  private keepTold(): void {
    if (this.playable) {
      this.persistFair();
      return;
    }
    const {
      lastTold: _told,
      unplayed: _unplayed,
      ...saved
    } = this.fairStore?.load() ?? { gameNo: 0, snapshots: {}, sent: [] };
    this.fairStore?.save({ ...saved, ...this.acrossGames() });
  }

  /** 이 게임에서 내가 알린 부정과 검증 결과. 끊기며 방장에게 가지 못했을 수 있어 다시 이어지면 또 보낸다 */
  private readonly notices: (IncidentReport | AuditReport)[] = [];

  /**
   * 이 게임에서 내 기기의 멘탈 포커 진행이 찾은 마지막 부정(열쇠·카드·기록을 맞춰 본 것). 청구 통로의 이의(발표하지 않은
   * 외침, 다른 판정, 중복, 차례, 반응 시간)는 정직한 방장에게도 나올 수 있어 알리기만 하고 넣지 않는다(docs/42 16-4)
   */
  private foundIncident: Incident | null = null;

  /**
   * 이 게임에서 내 기기가 찾은 부정의 까닭. 새로고침한 뒤 아직 이어 하지 않았으면 탭에 남긴 것을 본다. 다른 번호의 게임에서
   * 남긴 것은 이 게임의 결과로 알리지 않는다
   */
  private get foundProblem(): string | null {
    const found = this.foundIncident ?? this.loadSaved()?.foundIncident;
    return found?.reason ?? null;
  }

  /** 끝 기록을 받고 아직 그 결과를 알리지 않았다 */
  private get checkingEnd(): boolean {
    return !this.audited && (this.endHeard || this.earlyEnd !== null);
  }

  /**
   * 내 기기가 부정을 찾았다: 모두에게 알리고 화면에 표시한다. `halted`는 멘탈 포커 진행이 판을 멈춘 때에만 싣는다. 외침
   * 이의와 판 끝의 시드 미공개는 알리기만 하고 판은 이어진다. 시작할 때 시드를 확인하지 못하면 멈출 판이 아직 없다
   */
  private raiseIncident(incident: Incident, halted = false): void {
    if (this.seat === null) return;
    if (incident.seat === 0) this.hostBlamed = true;
    const report: IncidentReport = {
      t: "incident",
      gameNo: this.playing(),
      reporter: this.seatNow ?? this.seat,
      seat: incident.seat,
      reason: incident.reason,
      ...(incident.pending ? { pending: true } : {}),
    };
    this.notices.push(report);
    this.transport.send(report);
    for (const l of this.listeners.incident)
      l({
        reporter: this.seat,
        seat: incident.seat,
        reason: incident.reason,
        own: true,
        halted,
        ...(incident.pending ? { pending: true } : {}),
      });
  }

  /** 외침을 확인하지 못했다(`SHOUT_UNSURE`). 이 기기에만 보이고 다른 사람에게 보내지 않는다 */
  private noteUnsure(reason: string): void {
    if (this.seat === null) return;
    for (const l of this.listeners.incident)
      l({
        reporter: this.seat,
        seat: null,
        reason,
        own: true,
        halted: false,
      });
  }

  /** 방장 화면과 함께 온 기록 속 내 행동 수와 닿은 때의 사정(받은 차례). 화면을 넘길 때 하나씩 꺼낸다 */
  private readonly screenQueue: QueuedScreen[] = [];

  /** 멘탈 포커 자리에 화면을 넘긴다 */
  private passScreen(
    fair: KitFairSeat,
    { view, events }: Snapshot<View, Event>,
    queued: QueuedScreen,
  ): void {
    queued.step = fair.hostSteps.shownAt(queued.resync);
    queued.oneLink = fair.hostSteps.fromOneLink;
    fair.snapshot(view, events, queued.resync);
  }

  /** 화면을 대국에 넘긴다(첫 화면이면 대국을 만든다) */
  private deliver(
    snapshot: Snapshot<View, Event>,
    late?: LateView<View>,
  ): void {
    if (this.seat === null) return;
    const { mine, arrival, resync, step, relinked, oneLink, heldAt } =
      this.screenQueue.shift() ?? {};
    this.claims?.observe(
      snapshot.view,
      arrival,
      this.fair?.othersWaitedUntil?.() ?? null,
    );
    if (this.match) {
      // 이미 본 화면이면 처음 닿은 때를 그대로 둔다(`match.seen`과 같은 차례로 적는다).
      const { withdrew } = this.match;
      if (resync && relinked) this.noteReturn(snapshot.view);
      this.match.receive(snapshot, mine, late, resync, step, relinked, oneLink);
      if (this.match.withdrew !== withdrew) this.persistFair();
      this.arrivals.record(this.match.place - 1, relinked, heldAt);
      if (this.kit.timing && !this.fair) this.persistFair();
      return;
    }
    if (this.reloaded && !this.fair) {
      // 새로고침하는 사이 컴퓨터가 대신 뒀을 수 있다.
      this.everDisconnected = true;
      this.resumeMoves(mine);
      const { screenSince } = this.loadSaved() ?? {};
      if (screenSince !== undefined) this.arrivals.resume(screenSince);
    }
    this.arrivals.record(0, relinked || this.reloaded !== false, heldAt);
    this.match = new RemoteMatch<View, ActionT, Event>(
      this.seat,
      snapshot,
      (action, nth, { id, again }) => {
        const delivered = this.hostId !== null;
        this.sentHere = delivered;
        this.fair?.sending?.(action);
        if (this.hostId) {
          this.claims?.beforeAct(this.hostId, nth);
          this.send(
            {
              t: "action",
              action,
              id,
              ...(nth === undefined ? {} : { nth }),
              ...(again ? { again } : {}),
            },
            this.hostId,
          );
        }
        this.persistFair();
        return delivered;
      },
      this.fair
        ? (action) => (this.fair?.outgoing(action) as ActionT | null) ?? null
        : undefined,
      this.kit.offTurn
        ? (view, action) => this.kit.offTurn?.(view, action) ?? false
        : undefined,
      mine,
      late,
      (action) => ({
        deal: this.fair?.keyDeal() ?? null,
        sentAt: this.clock.now(),
        cards: this.fair?.playedBy?.(action) ?? [],
      }),
      {
        mayRepeat: (view, action, context) => {
          const { fair } = this;
          if (this.kit.timedChoice?.(view, action)) return false;
          return (
            !fair || (fair.hostSteps.same && context?.deal === fair.keyDeal())
          );
        },
        later: (run) => {
          const { match } = this;
          return this.clock.after(HOLD_MS, () => {
            // 그사이 새 게임으로 넘어갔으면 앞 게임의 행동을 보내지 않는다.
            if (!this.left && this.match === match) run();
          });
        },
        quit: (view) =>
          this.kit.isOver(view) && !this.kit.endsAfterPassedTurn?.(view),
      },
      step,
    );
    this.match.rejections.push(...this.restoredRejections);
    this.match.refusedAfterEnd = this.restoredRefusal;
    // 행동에는 카드의 자리 번호만 있다. 다른 판에서 보낸 행동의 열쇠를 다시 공개하면 이 판에서 아직 내지 않은 내 카드가
    // 열린다(방장이 `mine`을 줄여 말하면 그렇게 시킬 수 있다). 판이 넘어갔으면 그 행동은 쓸 곳이 없어 보내지도 않는다.
    // 예전 판이 남긴 행동은 어느 판 것인지 몰라 열쇠를 공개하지 않고 보내기만 한다.
    const { fair } = this;
    this.match.restore(
      this.restoredSent,
      (action, context) => {
        if (!fair || !context) return true;
        if (context.deal !== fair.keyDeal()) return false;
        fair.revealAgain(action);
        return true;
      },
      {
        lost: this.lostMoves ?? 0,
        keptMoves: this.restoredKeptMoves,
        withdrew: this.restoredWithdrew,
        uncounted: this.mayForget,
        heard: fair?.hostSteps,
        resumed: this.resumedFair,
      },
    );
    // 결과를 기다리는 행동이 없으면, 앞서 낸 카드는 막 낸 카드가 아니다.
    if (!this.match.awaiting()) fair?.sending?.(null);
    this.persistFair();
    const round = (snapshot.view as { roundNumber?: unknown }).roundNumber;
    this.firstRound = typeof round === "number" ? round : null;
    for (const l of this.listeners.match) l(this.match);
    if (this.otherRules(snapshot.view)) this.failNow(OTHER_RULES);
    this.stopScreen();
  }

  /** 시작할 때 들은 것과 다른 게임이다. 뒤에 올 기록이 어떻든 통과할 수 없어 게임 끝까지 기다리지 않고 알린다 */
  private failNow(reason: string): void {
    if (this.audited) return;
    this.audited = true;
    this.report({ ok: false, reason });
  }

  /** 첫 화면의 규칙이 시작할 때 들은 것과 다른가. 글자가 아니라 읽은 규칙으로 견준다(같은 규칙의 옛 표기) */
  private otherRules(view: View): boolean {
    const played = (view as { rules?: Rules }).rules;
    if (!played || !this.startFacts) return false;
    const told = this.kit.decodeRules(this.startFacts.ruleCode);
    return (
      told.ok &&
      this.kit.encodeRules(played) !== this.kit.encodeRules(told.rules)
    );
  }

  /** 이 기기가 받은 첫 화면의 판 번호(판 번호가 있는 게임). 그보다 앞 판은 이 기기에서 검증할 수 없다 */
  private firstRound: number | null = null;
  /** 새로고침 전에 남긴 멘탈 포커 진행에서 되살렸다(판 중간에 다시 들어왔다) */
  private resumedFair = false;

  /**
   * 방장이 보낸 원본 화면에서 본 판(`HostRounds`, 게임 끝 검증이 끝난 판을 가린다). 게임마다 새로 둔다
   * (한 판 더 `beginRematch`: 앞 게임의 끝낸 판 번호가 남으면 새 게임의 같은 번호 판을 끝낸 판으로 본다)
   */
  private hostRounds = GuestRoom.freshHostRounds();

  private static freshHostRounds(): {
    last: number | null;
    finished: Set<number>;
  } {
    return { last: null, finished: new Set() };
  }

  /** 방장이 보낸 마지막 원본 화면(그만둔 게임이면 끝 화면, `standingProblem`) */
  private lastHostView: unknown = undefined;

  /** 받은 원본 화면(자리 표 그대로)의 판 번호와 판 끝을 센다. 카드가 다 열리길 기다리지 않는다 */
  private noteHostRound(view: unknown): void {
    this.lastHostView = view;
    const round = (view as { roundNumber?: unknown } | null)?.roundNumber;
    if (
      typeof round === "number" &&
      (this.hostRounds.last === null || round > this.hostRounds.last)
    )
      this.hostRounds.last = round;
    // 멘탈 포커 판이 없는 게임(판 게임 등)은 세지 않는다(멘탈 포커 판 끝 검증에만 쓴다).
    const finished = this.kit.fairTable?.finishedRound(view) ?? null;
    if (finished !== null) this.hostRounds.finished.add(finished);
  }

  private fairInput(log: readonly FairLogged[], complete = true) {
    const lobby = this.lobby;
    if (!lobby || this.seat === null || !this.match || !this.fair) return null;
    if (this.fairSeed === null) return null;
    const rules = this.kit.decodeRules(lobby.ruleCode);
    if (!rules.ok) return null;
    const botSeats = new Set(
      lobby.seats.filter((s) => s.kind === "bot").map((s) => s.seat),
    );
    const { bot, unchecked } = botCheckFor(
      this.kit,
      lobby,
      log.some((e) => e.bot === true || botSeats.has(e.seat)),
    );
    const fairTable = this.kit.fairTable;
    if (!fairTable) return null;
    const { kit, fair } = this;
    const kept = this.match.keptUpTo(fair.hostSteps.kept);
    const context = this.verifyContext(complete);
    // 게임은 `context`를 열쇠로 어디까지 봤는지 든다(`GameKit.verifyUnsigned`). 다시 볼 때는 새것이어야 처음부터 센다.
    const newGame = () =>
      fairTable.replay({ kit, seat: fair, verifyContext: { ...context } });
    return {
      game: newGame(),
      newGame,
      rules: rules.rules,
      seed: this.fairSeed,
      seat: this.seat,
      log,
      deals: this.fair.deals,
      botSeats,
      bot: bot as never,
      unchecked,
      sent: this.match.sent,
      withdrew: this.match.withdrew,
      lastSkipped: this.match.lastSkipped,
      ...(this.mayForget ? { unsavedAfter: this.restoredSent.length } : {}),
      rejections: this.match.rejections,
      seen: this.match.seenOpened(),
      ...(kept ? { kept } : {}),
      relinked: !fair.hostSteps.fromOneLink,
      links: this.match.links,
      rewinds: this.match.rewinds,
      // 새로고침해 판 중간에 다시 들어왔으면 그 판은 처음부터 지켜보지 않았다.
      watchedFrom:
        this.firstRound === null
          ? 1
          : this.resumedFair
            ? this.firstRound + 1
            : this.firstRound,
      hostRounds: this.hostRounds,
      released: {
        releases: fair.releases.items,
        decks: fair.releases.deckOpenings,
        oneRound: fair.oneRound === true,
        openView: (view: unknown) => fair.openView(view),
        owing: (round: number) => fair.owing(round),
        shuffling: (round: number) => fair.shuffling(round),
        away: lobby.seats
          .filter((s) => s.kind === "guest" && !this.isHere(s.seat))
          .map((s) => s.seat),
        stopped: [...this.stoppedSeats],
        nameOf: (seat: number) =>
          lobby.seats.find((s) => s.seat === seat)?.name ?? `${seat}번 자리`,
      },
      ...(this.lastHostView !== undefined
        ? { finalView: this.lastHostView }
        : {}),
    };
  }

  /**
   * 기록을 검증한다. 보낸 행동의 결과를 기다리던 중에 내 행동이 다르다고 나오면, 방장의 답이 온 뒤에 다시 본다. 끊긴 사이
   * 그만둔 게임에 돌아오면 다시 보낸 행동의 거절보다 판 기록이 먼저 올 수 있다. 답이 끝내 없으면 다르다고 한다(삼킨 행동)
   */
  private async verdictOf(
    input: FairVerifyInput & { newGame: () => FairVerifyInput["game"] },
    onProgress?: (progress: Progress) => void,
  ): Promise<FairVerdict> {
    const { match } = this;
    const waiting = match?.awaiting() ?? false;
    const verdict = await verifyFairLog(input, onProgress);
    if (verdict.ok || verdict.reason !== SENT_MISMATCH || !match || !waiting)
      return verdict;
    await this.whenAnswered();
    // 거절된 행동은 이제 보낸 목록에서 빠져 있다.
    return verifyFairLog(
      { ...input, game: input.newGame(), sent: match.sent },
      onProgress,
    );
  }

  /**
   * 보낸 행동의 결과가 올 때까지. 방장과 이어진 채로 `ms`가 지나도 없거나(`silent`) 방장이 나갔거나 나를 게임에서 뺐으면
   * (`gone`) 그만 기다린다. 내가 나가면 끝내 풀리지 않는다(답을 받을 수 없게 된 것이 내 탓이라 판정하지 않는다)
   */
  private whenAnswered(ms = 30_000): Promise<Answer> {
    const { match } = this;
    if (!match?.awaiting()) return Promise.resolve("answered");
    if (this.hostGone || this.removed) return Promise.resolve("gone");
    return new Promise((resolve) => {
      if (this.left) return;
      let cancel = () => {};
      const offs: (() => void)[] = [];
      const stop = () => {
        cancel();
        for (const off of offs) off();
      };
      const done = (answer: Answer) => {
        stop();
        resolve(answer);
      };
      const arm = () => {
        cancel();
        cancel = this.clock.after(ms, () => {
          // 한 판 더가 이 기다림을 기다리는 동안에는 방장의 환영도 밀려 있어, 끊겼다 이어진 것을 알 수 없다.
          if (this.hostId !== null || this.rematching !== null) done("silent");
        });
      };
      const wait = { stop, removed: () => done("gone") };
      this.answerWaits.add(wait);
      offs.push(
        () => this.answerWaits.delete(wait),
        match.onceAnswered(() => done("answered")),
        // 끊긴 동안은 답을 받을 수 없다. 다시 이어지면 처음부터 잰다.
        this.on("connection", (state) => {
          if (state === "connected") arm();
        }),
        this.on("hostLeft", () => done("gone")),
      );
      arm();
    });
  }

  /** 방장이 이 게임에서 나를 뺐다(내보냄, 나를 두고 새 게임, 다른 게임) */
  private removed = false;

  /**
   * 방장이 나를 게임에서 뺐다. 하던 게임이 있으면 떠나기 전에 결과를 알린다: 끝 기록을 받았으면 그것으로 판정하고, 받지
   * 못했거나 그 기록에서 게임이 끝나지 않았으면 까닭과 함께 실패다. 정직한 방장은 앞 게임의 끝을 먼저 보낸 뒤에 빼고, 끝나지
   * 않은 기록은 방을 닫을 때만 보낸다
   */
  private async removedByHost(
    why: (typeof REMOVED)[keyof typeof REMOVED],
  ): Promise<void> {
    const { match } = this;
    if (match) {
      this.removed = true;
      for (const wait of [...this.answerWaits]) wait.removed();
    }
    await this.endChecked();
    // 확인하는 사이 한 판 더가 앞 게임을 치웠으면 그쪽이 결과를 알렸다.
    if (this.left || this.match !== match) return;
    if (this.endedMidway) {
      if (!this.midwayTold)
        this.report({ ok: false, reason: why.midway }, null, { refused: true });
      this.midwayTold = true;
      return;
    }
    if (!match || this.startFacts?.over) return this.tellRefused(why.midway);
    if (this.audited || this.endHeard) return;
    this.audited = true;
    this.report({ ok: false, reason: why.hidden }, null, { refused: true });
    match.stop(stoppedView(this.kit, match.received()));
  }

  /** 이 연결에서 마지막으로 알린 결과. 거절을 거듭 들어도 같은 말을 되풀이하지 않는다 */
  private toldHere: string | null = null;

  /**
   * 새로고침한 뒤 방에 들어가지 못하게 됐다. 하던 게임의 결과를 보인다. 새로고침하거나 다시 시도할 때마다 보인다. 다시
   * 앉으면 그 게임을 이어 보므로 확인을 마친 것으로 두지 않는다
   */
  private tellRefused(midway: string): void {
    if (this.audited || this.endHeard) return;
    const told = this.refusedResult(midway);
    if (!told || (told.result.ok && !told.result.unchecked)) return;
    if (JSON.stringify(told) === this.toldHere) return;
    this.report(told.result, null, { gameNo: told.gameNo, refused: true });
  }

  /**
   * 들어가지 못한 화면에 보일 결과. 없으면 null. 고르는 차례는 이렇다. 마지막으로 결과를 알린 게임 뒤로 받은 화면이 있으면
   * 그 결과는 이미 잊었다(`forgetTold`). 시작할 때 들은 값이 사라졌고 다른 게임에서 찾은 문제가 남아 있으면 그것이
   * 먼저다(`foundAfterTold`)
   *
   * 1. 하던 게임에서 알린 실패
   * 2. 그 게임에서 찾은 문제
   * 3. 그 게임에서 알린 다른 결과. 도중에 끝났다고 알렸으면 두고 떠났으니 실패다
   * 4. 결과를 알리지 못한 채 화면을 본 게임이면 확인하지 못했다
   * 5. 그 앞 게임에서 알린 결과
   * 6. 시작할 때 들은 값이 사라져 어느 게임을 했는지 모른다
   */
  private refusedResult(
    midway: string,
  ): { gameNo: number | null; result: AuditResult } | null {
    const { startFacts: facts, lastTold } = this;
    const later = facts ? null : this.foundAfterTold();
    if (later) return later;
    const gameNo = facts?.gameNo ?? lastTold?.gameNo ?? null;
    const told = gameNo === null ? null : this.toldOf(gameNo);
    if (told && !told.ok) return { gameNo, result: told };
    // 결과를 남기기 전 화면에서 끝까지 본 게임이다. 그때 이미 알렸다
    if (facts?.over && !told) return null;
    const saved = told ? null : this.savedIncident();
    const problem =
      this.startProblem ??
      (told ? this.foundProblem : (this.foundIncident ?? saved)?.reason);
    if (problem)
      return {
        gameNo: gameNo ?? this.savedGameNo(),
        result: { ok: false, reason: problem },
      };
    if (told)
      return {
        gameNo,
        result: told.midway ? { ok: false, reason: midway } : told,
      };
    const doubt = this.startDoubt();
    if (facts?.shown)
      return { gameNo, result: { ok: true, unchecked: doubt ?? UNSEEN } };
    if (lastTold) return lastTold;
    if (!doubt || this.unplayed) return null;
    return { gameNo: null, result: { ok: true, unchecked: doubt } };
  }

  /**
   * 마지막으로 결과를 알린 게임이 아닌 게임에서 찾아 남긴 문제. 어느 게임의 것인지 모르면, 알린 실패가 있을 때는 그 실패를
   * 그대로 둔다
   */
  private foundAfterTold(): {
    gameNo: number | null;
    result: AuditResult;
  } | null {
    const { lastTold } = this;
    const found = this.savedIncident();
    if (!lastTold || !found) return null;
    const gameNo = this.savedGameNo();
    if (gameNo === lastTold.gameNo) return null;
    if (gameNo === null && !lastTold.result.ok) return null;
    return { gameNo, result: { ok: false, reason: found.reason } };
  }

  /** 탭에 남긴 것이 몇 번째 게임의 것인가. 0번(`clearFairStore`)이거나 적혀 있지 않으면 모른다 */
  private savedGameNo(): number | null {
    return this.fairStore?.load()?.gameNo || null;
  }

  /** 시작할 때 들은 값이 없어 확인하지 못한 까닭. 들었으면 null */
  private startDoubt(): string | null {
    if (!this.startUnheard) return null;
    const found = this.foundBefore ? FOUND_BEFORE : null;
    return joinUnchecked(START_UNHEARD, found) ?? START_UNHEARD;
  }

  /** 마지막 턴에 판 전체를 진짜 카드로 다시 계산한다 */
  private async verifyRound(deal: number, log: FairLogged[]): Promise<void> {
    // 새로고침한 참가자는 손패 카드를 다 알기 전까지 화면 전달을 미룬다. 그 사이 끝난 판, 첫 화면보다 앞 판,
    // 그리고 되살아난 판(새로고침 전 더미 요청은 방장이 다시 보내 주는데, 판 끝 기록이 그보다 먼저 닿을 수 있다)은
    // 이 기기에서 지금 검증할 수 없으니 건너뛴다(시드가 없다거나 화면·더미가 다르다고 거짓으로 알리지 않는다).
    // 게임 끝 검증이 그때까지 받은 것으로 기록 전체를 다시 본다
    const gen = this.gameNo;
    const place = this.place();
    await this.seedCheck;
    if (gen !== this.gameNo || !this.match) return;
    if (
      this.kit.fairTable?.seeded &&
      this.firstRound !== null &&
      (deal < this.firstRound || (this.resumedFair && deal === this.firstRound))
    )
      return;
    const input = this.fairInput(this.endLog ?? log, false);
    if (!input) {
      this.raiseIncident({
        seat: 0,
        reason: "방장이 시드를 공개하지 않아 검증하지 못했어요.",
      });
      return;
    }
    let progress: Progress = { opened: 0, complete: 0 };
    const verdict = await this.verdictOf(
      { ...input, inFlight: true, restored: this.resumedFair },
      (p) => {
        progress = p;
      },
    );
    // 계산하는 사이 한 판 더로 새 게임이 시작했으면 앞 게임 결과로 새 게임을 건드리지 않는다.
    if (gen !== this.gameNo) return;
    if (verdict.ok) {
      // 앞 판이 아직 열리지 않았으면(새로고침한 뒤 열쇠가 덜 왔다) 이 판은 보지 못했다. 게임 끝 검증이 다시 본다.
      if (progress.opened < deal) return;
      this.fair?.releases.settle(progress.complete);
      if (!verdict.unchecked)
        for (const l of this.listeners.roundVerified) l(deal);
      this.emitArchive(input.rules, input.seed, log, place);
      return;
    }
    this.fair?.coordinator.incident({
      seat: verdict.seat,
      reason: verdict.reason,
    });
  }

  /**
   * 방장과 끊긴 뒤(방장만 끊김을 알아챈 것 포함, waitForHost) 아직 환영을 확인하지 않은 연결이 보낸 방장 메시지면
   * 모아 두고 true(heldFromHost 설명).
   * 환영을 확인하는 중인 연결이 보낸 것은 모두 모은다(greeting 설명).
   * 그 밖에 처음 들어갈 때(방장을 한 번도 정하지 않음)와 다른 참가자가 보낸 것(부정 알림, 검증 결과, 자리를 아는
   * 사람의 멘탈 포커 메시지)은 모으지 않는다
   */
  private holdUntilWelcome(
    message: HostMessage<View, Event, ActionT>,
    from: string,
  ): boolean {
    if (this.greeting.has(from)) {
      if (!isFairMessage(message) && message.t === "welcome") return false;
    } else {
      const waiting =
        this.hostId === null
          ? this.lastHostId !== null
          : this.hostId === from && this.heldFromHost.has(from);
      if (!waiting) return false;
      const hostOnly = isFairMessage(message)
        ? from === this.hostId || this.seatOfPeer(from) === null
        : HELD_UNTIL_WELCOME.has(message.t);
      if (!hostOnly) return false;
    }
    const held = this.heldFromHost.get(from) ?? [];
    // 방장이 아닌 연결이 쏟아 내도 끝없이 쌓이지 않게 한 연결에 일정 수까지만
    if (held.length < 500) held.push(message);
    // 환영을 또 확인하는 중이면 풀어 준 것이 다시 모인다.
    if (!this.heldAt.has(message))
      this.heldAt.set(message, this.arrivals.moment());
    this.heldFromHost.set(from, held);
    this.heldBy.set(from, this.sameDevice.deviceOf(from));
    return true;
  }

  /**
   * 모아 둔 방장 메시지를 받은 차례대로 처리한다. 다른 연결의 것은 버리되, 멘탈 포커 메시지는 그사이 새로고침한 다른
   * 참가자의 것일 수 있어 자리를 알 때까지 맡아 둔다(`strangerFair`)
   */
  private releaseHeld(from: string): void {
    const all = [...this.heldFromHost];
    this.heldFromHost.clear();
    for (const [peer, messages] of all)
      if (peer !== from && this.peers.has(peer))
        for (const m of messages)
          if (isFairMessage(m) || m.t === "incident")
            void this.onMessage(m, peer);
    for (const [peer, messages] of all)
      if (peer === from) for (const m of messages) void this.onMessage(m, peer);
  }

  private async onMessage(
    message: HostMessage<View, Event, ActionT>,
    from: string,
  ): Promise<void> {
    if (this.kicked) return;
    if (from === this.hostId) this.wentOffline = false;
    if (this.holdUntilWelcome(message, from)) return;
    // 다시 보낸 것이 어느 게임의 것인지는 여기서만 정한다. 한 판 더로 이미 떠난 게임의 것은 버린다.
    const game = gameOf(message);
    if (game !== null && game < this.gameNo) return;
    if (this.rematching) {
      // 앞 게임을 아직 검증하고 있다. 그 게임의 것(늦은 열쇠, 다시 청해 받은 앞 게임의 끝)과 검증이 기다리는 거절은 바로
      // 받는다. 미루면 다 왔는데도 검증이 시간이 다 될 때까지 기다린다.
      const awaited =
        (game !== null && game < this.rematchingTo) ||
        (this.answerWaits.size > 0 &&
          !isFairMessage(message) &&
          message.t === "rejected");
      if (!awaited) {
        if (
          !isFairMessage(message) &&
          message.t === "lobby" &&
          this.fromHost(from)
        )
          this.seeNextLobby(message.lobby);
        // 나머지는 앞 게임 상태를 다 지운 뒤에 받은 차례대로 처리한다.
        const said = this.sameDevice.deviceOf(from);
        const stranger = this.seatOfPeer(from) === null;
        await this.rematching;
        // 맡아 둔 말은 그 말을 한 연결의 것으로만 쓴다.
        const now = this.sameDevice.deviceOf(from);
        if (now === undefined ? said !== undefined && stranger : now !== said)
          return;
      }
    }
    if (isFairMessage(message)) {
      const seat = this.seatOfPeer(from);
      if (seat !== null) this.onFair(message, seat);
      else this.holdStranger(message, from);
      return;
    }
    switch (message.t) {
      case "incident": {
        const seat = this.seatOfPeer(from);
        if (seat !== null) this.hearIncident(message, seat);
        else this.holdStranger(message, from);
        break;
      }
      case "seed": {
        if (from !== this.hostId) return;
        this.noteBegun();
        const task = this.acceptSeed(message, this.seedCheck);
        this.seedCheck = task;
        await task;
        break;
      }
      case "fpHistory": {
        if (from !== this.hostId || !Array.isArray(message.items)) return;
        const fair = this.ensureFair();
        if (fair) fair.history(message.items);
        else if (this.kit.fairTable?.seeded) {
          this.seedEarly.history = message.items;
          // 지난 걸음은 처음부터 다시 오고 지금 화면이 뒤따른다. 그 앞에 받은 화면은 이 걸음들에 이미 들어 있다.
          for (const { queued } of this.seedEarly.snapshots.splice(0))
            this.screenQueue.splice(this.screenQueue.indexOf(queued), 1);
        }
        break;
      }
      case "fpRelay": {
        if (from !== this.hostId || !Array.isArray(message.items)) return;
        // 내가 새로고침했으면 내가 보냈던 것도 여기서 다시 안다. 내가 보냈다는 것은 방장의 말뿐이라 방장에게만 다시
        // 보내고(`resendOwnFair`), 다른 참가자에게는 내 기기가 남긴 열쇠로 만든 것만 보낸다.
        for (const item of message.items)
          if (isFairMessage(item.message) && typeof item.from === "number") {
            if (item.from === this.seat) this.rememberOwn(item.message, null);
            this.onFair(item.message, item.from, true);
          }
        break;
      }
      case "welcome": {
        // 이미 방장을 정했으면 다른 연결의 "어서 와"는 무시한다(방장 사칭).
        if (this.hostId !== null && from !== this.hostId) return;
        this.greeting.set(from, (this.greeting.get(from) ?? 0) + 1);
        const held = this.heldFromHost.get(from);
        const before = held?.length ?? 0;
        const asked = this.nonces.get(from);
        const genuine = await this.isGenuineHost(from, message).catch(
          () => false,
        );
        const myHash = await this.commitHash;
        const greetings = (this.greeting.get(from) ?? 1) - 1;
        if (greetings > 0) this.greeting.set(from, greetings);
        else this.greeting.delete(from);
        if (!genuine) {
          this.impostors++;
          // 이미 방장으로 확인한 연결이면 그사이 모은 것은 방장의 말이다. 다시 맞아 주기를 기다리는 중이면 지금 화면이
          // 환영보다 먼저 처리되지 않게 그대로 모아 둔다(다시 청한다, askAgain).
          if (from === this.hostId && this.reconnectTimer === null)
            this.releaseHeld(from);
          return;
        }
        // 확인하는 사이 그 연결이 끊겼거나 다시 이어졌다: 새로 청한 것의 환영을 기다린다.
        if (!this.peers.has(from) || this.nonces.get(from) !== asked) return;
        const reconnected = this.reconnectTimer !== null || this.hostGone;
        if (this.auditMissing) {
          // 나간 것으로 봤던 방장이 돌아왔다: 판 끝 기록을 받아 확인한다.
          this.auditMissing = false;
          this.audited = false;
        }
        this.reconnectTimer?.();
        this.reconnectTimer = null;
        const entering = this.lastHostId === null;
        const restarted = !entering && this.lastHostId !== from;
        this.hostId = from;
        this.wentOffline = false;
        this.hostGone = false;
        this.lastHostId = from;
        this.callerId = null;
        // 방은 한 판 더로 뒤 게임을 하고 있다(기록 열쇠·멘탈 포커 꼬리표가 그 게임 것).
        if (
          typeof message.gameNo === "number" &&
          message.gameNo > this.gameNo &&
          this.match === null &&
          this.rematching === null &&
          // 받은 끝 기록을 확인하는 중이면 번호를 그대로 두어, 결과를 그 게임의 것으로 알린다. 방장은 아직 앞 게임에 있는
          // 사람을 앞 게임의 번호로 맞이하므로(`HostRoom.sendEnding`) 보통은 이때 번호가 뛰지 않는다. 뛰었으면 새 약속을
          // 내지 않아, 방장이 기다리다 자리를 비운다.
          !this.checkingEnd
        ) {
          // 지우기 전에, 떠나는 게임에서 찾은 문제부터 그 게임의 결과로 알린다. 시작을 들은 값(`startFacts`)은 지우지 않아,
          // 끝을 보지 못한 게임은 전처럼 다음 시작이나 한 판 더에서 본다.
          const problem = entering ? null : this.foundProblem;
          if (problem && !this.audited)
            this.report({ ok: false, reason: problem });
          this.gameNo = message.gameNo;
          // 새로고침해 처음 들어왔으면 탭에 남긴 것이 이 게임의 것일 수 있다. 그 앞에 다른 참가자에게 받은 것만 버린다.
          if (entering) this.fairEarly.take();
          // 자리를 잃은 채 이어져 있었으면 내가 빠진 게임에서 들은 것이 남아 있다.
          else {
            this.settleDoubts(problem !== null || this.audited, false);
            this.clearGame();
          }
        }
        if (restarted) {
          this.fairEarly.forget(0);
          this.futureFair.forget(0);
        }
        if (restarted || reconnected) {
          // 방장이 새로고침했거나 잠깐 끊겼다: 끊긴 동안 보낸 것은 방장에게 가지 못했다(새로고침이면 그 전 것도 없다).
          // 내가 보낸 멘탈 포커 메시지를 다시 보내고(방장은 같은 것을 한 번만 받는다),
          // 받지 못한 행동이 있는지 지금 화면에서 확인한다.
          this.checkLost = true;
          this.screenLost = true;
          this.fair?.hostSteps.relinked();
          this.resendOwnFair(from);
          for (const notice of this.notices) this.transport.send(notice, from);
          // 끊김을 알기 전에 새로고침한 방장이 먼저 보였을 수 있다: 받지 못한 발표는 지금까지 받은 것 뒤에 낀다.
          this.markClaimGap();
          if (restarted) this.claimsAtRestart = this.resolvedClaims.length;
          this.arrivals.breakSegment();
        }
        this.claims?.hostBack(restarted);
        this.welcomedWith = myHash;
        this.seat = this.seatInGame(message.gameNo, myHash) ?? message.seat;
        this.nextSeat = message.seat;
        if (message.token !== this.token) this.takeNewSeat();
        this.token = message.token;
        this.tellSeat();
        void tokenProof(message.token, from).then((proof) => {
          if (this.token === message.token)
            this.seatProof = { host: from, proof };
        });
        const early = this.unverifiedLobby.get(from);
        this.unverifiedLobby.clear();
        if (early) void this.onMessage({ t: "lobby", lobby: early }, from);
        // 환영보다 먼저 온 진행 메시지는 놓친 것이 빠져 있을 수 있다. 환영 뒤에 놓친 것까지 차례대로 다시 오니 버린다.
        // 예전 화면의 방장은 다시 보내지 않을 수 있어 그대로 처리하고, 아직 넘어가지 않은 다음 게임의 것도 남긴다.
        let kept = held?.slice(0, before) ?? [];
        if (
          held &&
          this.heldFromHost.get(from) === held &&
          this.lobby &&
          !hostIsOutdated(this.lobby)
        ) {
          const { fair } = this.lobby;
          // 암호화방의 화면은 지난 사건(`fpHistory`)과 지금 화면으로 다시 온다.
          const screen = (m: HostMessage<View, Event, ActionT>) =>
            fair && m.t === "snapshot" && !m.resync;
          const again = (m: unknown) =>
            isFairMessage(m) &&
            IN_ORDER.has(m.k) &&
            fairGameOf(m) <= this.gameNo;
          kept = kept.filter((m) => !(again(m) || screen(m)));
          this.heldFromHost.set(from, [...kept, ...held.slice(before)]);
        }
        // 이어진 채 청했고 버린 것도 없으면 놓친 화면이 없다.
        if (restarted || reconnected || kept.length < before)
          this.missScreens(kept);
        // 환영보다 먼저 온 이 방장의 메시지를 받은 차례대로(다른 연결의 것은 버린다)
        this.releaseHeld(from);
        if (reconnected)
          for (const l of this.listeners.connection) l("connected");
        break;
      }
      case "closed":
        if (from !== this.hostId && from !== this.callerId) return;
        this.hostClosed = true;
        break;
      case "full": {
        if (
          !this.fromHost(from) &&
          !(await this.isGenuineRefusal(from, message))
        )
          return;
        this.stopWaiting();
        const asked = this.nonces.get(from);
        // 앉아 있던 방이면 나를 두고 새 게임을 시작했다는 말이다. 앞서 받은 앞 게임 기록의 검증부터 마친다.
        await this.removedByHost(REMOVED.leftBehind);
        // 그사이 방장이 불러 다시 청했으면(`comeBack`) 그 답을 따른다.
        if (this.nonces.get(from) !== asked) return;
        const again = message.again === true && this.token !== null;
        // 확인하는 사이 이미 끊겼으면 부를 방장이 없다. 다시 이어지면 새로 청해 또 듣는다.
        this.callerId = again && this.peers.has(from) ? from : null;
        for (const l of this.listeners.full) l(this.callerId !== null);
        break;
      }
      case "comeBack":
        // 앉은 적 없는 사람은 부르지 않는다. 자리를 잃은 것을 아직 듣지 못했거나 앞 게임을 확인하는 중이어도 바로 다시
        // 청한다. 다시 청하는 것은 처음 들어올 때처럼 누구에게 보내도 된다.
        if (this.token === null) return;
        if (this.hostId === null || from === this.hostId)
          await this.sendJoin(from);
        break;
      case "kicked":
        if (
          !this.fromHost(from) &&
          !(await this.isGenuineRefusal(from, message))
        )
          return;
        this.stopWaiting();
        await this.removedByHost(REMOVED.kicked);
        if (this.kicked) return;
        this.kicked = true;
        this.leaveTransport();
        for (const l of this.listeners.kicked) l();
        break;
      case "lobby":
        if (!this.fromHost(from)) {
          if (this.hostId === null)
            this.unverifiedLobby.set(from, message.lobby);
          return;
        }
        // 다른 게임(마이티 방에 하트로 들어오는 등)의 방이면 나간다.
        if (message.lobby.game && message.lobby.game !== this.kit.id) {
          // 하던 게임이 없으면 바로 나간다. 기다리면 함께 온 화면을 이 게임의 것으로 받는다.
          if (this.match) await this.removedByHost(REMOVED.otherGame);
          else this.tellRefused(REMOVED.otherGame.midway);
          if (this.kicked) return;
          this.kicked = true;
          this.leaveTransport();
          for (const l of this.listeners.rejected) l(OTHER_GAME_ROOM);
          return;
        }
        this.onLobby(message.lobby);
        break;
      case "started": {
        if (from !== this.hostId) return;
        await this.hearStart(message.commitments, from);
        break;
      }
      case "snapshot": {
        if (from !== this.hostId || this.seat === null) return;
        this.hostPlaying = true;
        this.noteBegun(true);
        // 내가 끊긴 사이에 방장이 판을 멈췄다. 이미 멈춘 줄 알면 까닭만 적고 다시 알리지 않는다.
        if (message.stopped)
          this.noteIncident(message.stopped, 0, this.hostStopped);
        // 다시 맞춘 화면은 끊김 뒤에 온다: 그 앞뒤로 사이를 재지 않는다.
        if (message.resync) this.arrivals.breakSegment();
        if (this.screensBehind > 0 && this.isCurrentScreen(message))
          this.screensBehind--;
        const relinked = message.resync === true && this.checkLost;
        if (relinked) {
          this.checkLost = false;
          if (typeof message.mine === "number")
            this.match?.resendLost(message.mine, this.fair?.hostSteps.standing);
        }
        // 끝 기록이 게임의 끝이다. 그 뒤에 온 화면은 기록으로 확인할 수 없어 받지 않는다.
        if (this.endHeard) {
          this.fair?.heardHost?.();
          return;
        }
        if (!this.kit.isOver(message.view)) this.sawLive = true;
        else if (this.sawLive) {
          this.endedHere = true;
          this.persistFair();
        }
        const snapshot = { view: message.view, events: message.events };
        this.noteHostRound(message.view);
        // 화면마다 온 기록 속 내 행동 수. 수가 아니면 빼고 보낸 것과 같다
        const mine =
          typeof message.mine === "number" ? message.mine : undefined;
        this.claims?.acted(mine);
        // 멘탈 포커 자리는 화면을 받은 차례대로 하나씩 넘기므로 같은 차례로 짝짓는다
        const queued: QueuedScreen = {
          mine,
          arrival: this.claims?.arrive(message.view),
          resync: message.resync === true,
          relinked,
          heldAt: this.heldAt.get(message),
        };
        this.screenQueue.push(queued);
        // 암호화방의 방장은 언제나 시드를 먼저 공개한다. 시드 없이 화면이 왔으면 방장 기기가 섞은 일반방이다.
        if (this.lobby?.fair && !this.seedCheck) {
          this.deliver(snapshot);
          this.failNow(NOT_FAIR);
          break;
        }
        const fair = this.ensureFair();
        if (!fair && this.kit.fairTable?.seeded && this.lobby?.fair) {
          this.seedEarly.snapshots.push({ snapshot, queued });
          break;
        }
        // 멘탈 포커: 자리 표를 내가 연 카드로 바꿔 넘긴다(못 열었으면 열 때까지 미룬다).
        if (fair) this.passScreen(fair, snapshot, queued);
        else this.deliver(snapshot);
        break;
      }
      case "chat":
        if (from !== this.hostId) return;
        // 자리 번호가 음수인 줄(검증 결과 같은 시스템 줄)은 내 기기에서만 만든다.
        if (
          typeof message.message?.seat !== "number" ||
          message.message.seat < 0
        )
          return;
        for (const l of this.listeners.chat) l(message.message);
        break;
      case "rejected": {
        if (!this.fromHost(from)) return;
        // 거절된 행동은 기록에 없으므로 보낸 목록에서 뺀다. 보낼 때 남긴 목록에도 그 행동이 들어 있으니 다시 남긴다
        // (그대로 두면 새로고침 뒤 되살린 목록에 거절된 행동이 남아 판 끝 검증이 "내가 보낸 것과 다르다"고 한다).
        const { match } = this;
        const refused = match?.rejected(
          typeof message.at === "number"
            ? {
                at: message.at,
                ...(message.why ? { why: message.why } : {}),
                refuted: refutes(message.why, {
                  waitedMs:
                    this.clock.now() -
                    (match?.latest?.context?.sentAt ??
                      Number.NEGATIVE_INFINITY),
                  hostPlaying: this.hostPlaying,
                  sentHere: this.sentHere,
                  hostStopped: this.hostStopped,
                  mayWaitForgotten: this.mayWaitForgotten(),
                }),
              }
            : { at: null, refuted: tellsRejectAt(this.startFacts) },
          message.nth,
          message.id,
        );
        if (refused) this.fair?.sending?.(null);
        if (refused) this.shortenScreen(match?.rejections.at(-1));
        const over =
          this.endHeard ||
          this.earlyEnd !== null ||
          (match !== null && this.kit.isOver(match.received()));
        if (match && refused && over)
          match.refusedAfterEnd ??= match.rejections.at(-1)?.action ?? null;
        this.persistFair();
        for (const l of this.listeners.rejected) l(message.error);
        break;
      }
      case "audit": {
        if (from !== this.hostId) return;
        this.earlyEnd = message;
        // 다시 이어진 방장은 놓친 화면을 곧 보낸다. 모두에게 보낸 끝 기록이 그보다 먼저 닿았으면 그 화면까지 받고 확인한다.
        if (!this.screenLost) this.hearEnd();
        // 이어진 채로도 화면을 주지 않으면 받은 데까지로 확인한다.
        else this.awaitLostScreen();
        break;
      }
      case "rematch": {
        if (from !== this.hostId || typeof message.gameNo !== "number") return;
        if (message.gameNo <= this.gameNo) {
          // 다시 청한 사이 새 게임으로 넘어왔다. 방장은 앞 게임의 약속으로 들었으니 새 약속을 다시 낸다.
          if (message.gameNo === this.gameNo && !this.startFacts && !this.match)
            await this.sendRecommit(this.gameNo);
          return;
        }
        this.rematchingTo = message.gameNo;
        const task = this.beginRematch(message.gameNo, message.folded ?? null);
        this.rematching = task;
        try {
          await task;
        } finally {
          if (this.rematching === task) this.rematching = null;
        }
        break;
      }
      case "auditReport": {
        if (message.seat === this.seatNow) return;
        // 보낸 연결이 그 자리의 연결인지 맞춰 본다(다른 자리 사칭).
        if (this.seatOfPeer(from) !== message.seat) return;
        for (const l of this.listeners.report) l(message);
        break;
      }
    }
    // 놓친 화면까지 받았다: 그보다 먼저 닿은 끝 기록을 확인한다.
    if (message.t === "snapshot") {
      this.screenLost = false;
      this.hearEnd();
    }
  }

  /** 놓친 화면을 기다리는 일(`awaitLostScreen`)을 걷는 함수 */
  private stopScreenWait: (() => void) | null = null;

  /**
   * 놓친 화면을 `LOST_SCREEN_WAIT_MS`까지만 기다렸다가 받은 끝 기록을 확인한다. 끝 기록이 다시 와도 새로 재지 않는다.
   * 끊긴 동안은 화면을 받을 수 없어 세지 않고, 다시 이어지면 남은 시간만 기다린다
   */
  private awaitLostScreen(): void {
    if (this.stopScreenWait) return;
    let left = LOST_SCREEN_WAIT_MS;
    let since = 0;
    let cancel: (() => void) | null = null;
    const run = () => {
      if (cancel) return;
      since = this.clock.now();
      cancel = this.clock.after(left, () => this.hearEnd());
    };
    const pause = () => {
      if (!cancel) return;
      cancel();
      cancel = null;
      left = Math.max(0, left - (this.clock.now() - since));
    };
    const off = this.on("connection", (state) =>
      state === "connected" ? run() : pause(),
    );
    this.stopScreenWait = () => {
      pause();
      off();
      this.stopScreenWait = null;
    };
    run();
  }

  /** 받은 끝 기록(`earlyEnd`)이 있으면 확인을 시작한다 */
  private hearEnd(): void {
    this.stopScreenWait?.();
    const message = this.earlyEnd;
    this.earlyEnd = null;
    if (!message || this.endHeard || this.audited) return;
    this.endHeard = true;
    // 판이 끝났다: 청구 통로를 닫는다. 방장도 기록을 공개하기 전에 닫아 발표 전 묶음을 버렸으므로, 그 묶음의 청구로
    // 빠뜨림 이의를 내지 않고 뒤늦은 발표도 받지 않는다(모두 같은 결론, docs/42 16-3).
    this.claims?.close();
    // 한 판 더는 이 검증(복기 기록 알림까지)이 끝난 뒤에 앞 게임 상태를 지운다.
    this.auditTask = this.finishAudit(message);
    // 받은 화면이 이상해 멈추지 못해도 결과는 나오게 확인을 먼저 시작한다.
    this.stopScreen();
  }

  /**
   * 방장이 공개한 비밀 값으로 시드를 확인해 둔다. 이미 확인한 시드가 있으면 그것을 끝까지 쓴다. 다시 보낸 것에는 그사이
   * 나간 사람의 값이 빠져 있을 수 있다(예전 화면의 방장)
   */
  private async acceptSeed(
    message: Extract<HostMessage<View, Event, ActionT>, { t: "seed" }>,
    before: Promise<void> | null,
  ): Promise<void> {
    // 바로 앞의 "started"가 먼저 처리되게 같은 값을 기다린다(메시지 처리가 비동기다).
    const game = this.gameNo;
    // 확인하는 사이 나가는 사람도 함께 섞는 사람이다. 방장은 이 시드를 보낼 때의 사람으로 정했다.
    const people = this.otherGuests();
    await before;
    await this.commitHash;
    if (game !== this.gameNo || this.fairSeed !== null) return;
    const checked = await this.checkSeed(message.reveals, message.commitments);
    if (game !== this.gameNo) return;
    if (!checked.ok) {
      this.raiseIncident({ seat: 0, reason: checked.reason });
      return;
    }
    this.fairSeed = checked.seed;
    const counted = message.commitments ?? this.heardCommitments() ?? [];
    const seats = new Set([
      ...people,
      ...this.otherGuests(),
      ...counted.map((c) => c.seat),
    ]);
    seats.delete(0);
    this.seedSeats = [...seats].sort((a, b) => a - b);
    // 판을 시드로 정하는 판(화투 셋·원카드): 시드가 정해지면 첫 판 섞기에 낀다(방장은 모두가 나눠 받은 뒤에 대국을 만든다).
    if (this.kit.fairTable?.seeded) this.ensureFair();
  }

  /** 판 끝 기록을 검증하고 결과를 알린다(통과하면 복기용 기록도) */
  private async finishAudit(
    message: Extract<HostMessage<View, Event, ActionT>, { t: "audit" }>,
  ): Promise<void> {
    const gameNo = this.playing();
    const place = this.place();
    const { rejudged, unordered } = this;
    const ordered = this.claims?.ordered();
    const checked = await this.checkEnd(message, place).catch(
      // 모양이 틀린 기록으로 다시 계산이 멈춰도 결과 없이 끝나지 않는다.
      (error: unknown): AuditResult => {
        console.error("끝 기록을 다시 계산하지 못했다", error);
        return { ok: false, reason: UNREADABLE_END };
      },
    );
    const order =
      rejudged || !ordered ? null : await this.orderChecked(ordered);
    // 게임 중에 내 기기가 부정을 찾았으면, 그 뒤에 끝낸 기록이 맞아떨어져도 통과가 아니다. 끝 기록까지 어긋나도 게임
    // 중에 알린 까닭 그대로 말한다.
    const found = this.foundIncident;
    const verdict: AuditResult = found
      ? { ok: false, reason: found.reason }
      : checked;
    const doubt = joinUnchecked(
      this.startDoubt(),
      // 일반방에서 빠진 것은 내 행동뿐이라 그 까닭(`MOVES_LOST`)으로 말한다
      this.unsaved && this.lostMoves === null ? NOT_SAVED : null,
      // 끝 기록을 본 결과가 같은 까닭을 이미 말했으면 한 번만 쓴다
      verdict.ok && verdict.unchecked?.includes(SCREENS_DIFFER)
        ? null
        : this.match?.strayed || rejudged || order === "rejudged"
          ? SCREENS_DIFFER
          : unordered || order === "unordered"
            ? SHOUTS_UNORDERED
            : this.fair?.keptHeard.retimed
              ? TIMES_DIFFER
              : null,
    );
    const result: AuditResult =
      verdict.ok && doubt
        ? {
            ...verdict,
            unchecked: joinUnchecked(doubt, verdict.unchecked) ?? doubt,
          }
        : verdict;
    // 복기 기록부터 알린다. 검증 결과를 들은 화면이 그 기록에 확인하지 못한 게임이라고 표시한다.
    if (result.ok && this.pendingArchive)
      for (const l of this.listeners.archive)
        l(this.pendingArchive, gameNo, place);
    const source = result.ok ? (this.pendingArchive ?? this.fairChecked) : null;
    // 확인하는 사이 새 자리에 앉았으면(`takeNewSeat`) 결과만 알리고, 새 게임의 끝으로 적지 않는다.
    if (!this.endHeard) return this.report(result, source, { gameNo }, place);
    this.audited = true;
    this.endedMidway = result.ok && result.midway === true;
    this.report(result, source, { gameNo }, place);
    // 결과를 알린 뒤에 남긴다: 확인하는 동안 새로고침하면 끝 기록을 다시 받아 처음부터 확인한다. 도중에 끝난 게임은 끝난
    // 것으로 남기지 않는다(`beginRematch`).
    if (this.startFacts && !this.startFacts.over && !this.endedMidway) {
      this.startFacts = { ...this.startFacts, over: true };
      this.tellSeat();
    }
  }

  /** 받은 외침 발표를 모두 맞춰 본 결과(`ClaimHub.ordered`). `ORDER_WAIT_MS`까지 나오지 않으면 맞춰 보지 못한 것이다 */
  private orderChecked(
    ordered: Promise<OrderDoubt | null>,
  ): Promise<OrderDoubt | null> {
    const late: OrderDoubt = "unordered";
    // 확인하는 사이 나갔으면 지금까지 나온 결과만 본다
    if (this.left) return Promise.race([ordered, Promise.resolve(late)]);
    return new Promise((resolve) => {
      const cancel = this.clock.after(ORDER_WAIT_MS, () => resolve(late));
      this.stopOrderWait = () => {
        cancel();
        resolve(late);
      };
      void ordered.then((found) => {
        cancel();
        resolve(found);
      });
    });
  }

  /** 발표 순서를 기다리는 일(`orderChecked`)을 그때까지 모른 채로 끝내는 함수. 방을 나가면 더 기다리지 않는다 */
  private stopOrderWait: (() => void) | null = null;

  /** 끝 기록을 다시 계산한다 */
  private async checkEnd(
    message: Extract<HostMessage<View, Event, ActionT>, { t: "audit" }>,
    place: AuditPlace,
  ): Promise<AuditResult> {
    // 새로고침하자마자 게임이 끝나면 시드를 확인하기 전이라 암호화방 진행이 아직 없다. 일반방처럼 검증하지 않게 기다린다.
    if (this.lobby?.fair) await this.seedCheck;
    return this.fair
      ? this.verifyFairEnd(message.log as unknown as FairLogged[], place)
      : this.verifyOpen(message);
  }

  /**
   * 어떤 기록이 게임의 끝인가: 다시 계산한 마지막 상태(`last`)가 끝난 게임이다. 끝까지 다시 계산하지 못했으면 끝내기로
   * 끝난 기록만 끝난 것으로 본다(끝내기는 카드를 몰라도 언제나 게임을 끝낸다). 그 밖에는 끝났는지도 도중인지도 모른다
   */
  private endOf(
    log: readonly { action: unknown }[],
    last: View | undefined,
  ): "over" | "midway" | "unknown" {
    if (last === undefined) return endsWithRetire(log) ? "over" : "unknown";
    return this.kit.isOver(last) ? "over" : "midway";
  }

  /** 기록에 문제가 없는 게임의 결과 */
  private passed(
    end: "over" | "midway" | "unknown",
    unchecked: string | null | undefined,
  ): AuditResult {
    const why = unchecked ?? (end === "unknown" ? END_UNKNOWN : undefined);
    return {
      ok: true,
      ...(why ? { unchecked: why } : {}),
      ...(end === "midway" ? { midway: true as const } : {}),
    };
  }

  /**
   * 게임의 검증 결과를 내 화면에 알리고, 새로고침해도 같은 말을 하게 남긴다. 이미 알린 실패는 뒤에 나온 결과로 바꾸지
   * 않는다(방장이 나간 것으로 본 것만 돌아오면 다시 정한다). 끝까지 확인한 게임을 새로고침해 다시 확인했으면 문제가 새로
   * 나올 때만 바꾼다. 알린 결과를 준다
   */
  private tellAudit(
    found: AuditResult,
    checked: ArchiveSource | null = null,
    about: Partial<AuditAbout> = {},
    place: AuditPlace = this.place(),
  ): AuditResult {
    const { gameNo = this.playing(), refused = false } = about;
    const facts = this.startFacts;
    const told = gameNo === null ? null : this.toldOf(gameNo);
    const over = facts?.gameNo === gameNo && facts?.over === true;
    const settled =
      told && (told.ok ? over && found.ok : !isHostLeftFailure(told.reason));
    const result = settled ? told : found;
    this.toldHere = JSON.stringify({ gameNo, result });
    if (gameNo !== null) {
      this.lastTold = { gameNo, result };
      this.keepTold();
    }
    const folds = foldTally(this.folds);
    const shown = folds ? { ...result, folds } : result;
    for (const l of this.listeners.audit)
      l(shown, result.ok ? checked : null, { gameNo, refused }, place);
    return result;
  }

  /** 게임의 검증 결과를 화면에 알리고, 방장을 거치지 않고 모두에게도 알린다 */
  private report(
    found: AuditResult,
    checked: ArchiveSource | null = null,
    about: Partial<AuditAbout> = {},
    place?: AuditPlace,
  ): void {
    const result = this.tellAudit(found, checked, about, place);
    if (this.seat === null) return;
    const report: AuditReport = {
      t: "auditReport",
      seat: this.seatNow ?? this.seat,
      name: this.name,
      ok: result.ok,
      ...(result.ok
        ? {
            ...(result.unchecked ? { unchecked: result.unchecked } : {}),
            ...(result.midway ? { midway: true as const } : {}),
          }
        : { reason: result.reason }),
    };
    this.notices.push(report);
    this.transport.send(report);
  }

  /** 받은 끝 기록의 확인이 끝날 때까지. 기다리는 사이 시작된 확인(다시 청해 받은 앞 게임의 끝)도 기다린다 */
  private async endChecked(): Promise<void> {
    this.hearEnd();
    let task: Promise<void> | null = null;
    while (task !== this.auditTask) {
      task = this.auditTask;
      await task;
    }
  }

  /**
   * 한 판 더(방장 `HostRoom.rematch`). 앞 게임 판 끝 기록의 검증과 복기 기록 알림이 끝난 뒤에 앞 게임 상태를
   * 모두 지운다: 시드 약속·비밀 값, 멘탈 포커 열쇠(탭에 남긴 것까지)·보낸 메시지, 받은 화면·보낸 행동, 청구 기억.
   * 새 비밀 값을 뽑아 그 약속만 방장에게 보낸다. 새 게임도 처음 시작과 같은 길로 확인한다
   */
  private async beginRematch(
    gameNo: number,
    told: Folded | null,
  ): Promise<void> {
    // 다음 대기실 소식에는 그 사람이 없을 수 있다.
    const gone = this.lobby?.seats.find(
      (s) => s.kind === "guest" && s.seat === told?.seat,
    );
    // 내가 없던 게임이 사이에 있었으면 그 자리에 누가 있었는지 모른다.
    this.missing =
      gone && gameNo === this.gameNo + 1
        ? { seat: gone.seat, name: gone.name }
        : null;
    const notice = told && { ...told, name: this.missing?.name ?? null };
    const next = gameNo === this.gameNo + 1;
    await this.endChecked();
    const folded = this.maybeFolded() ? notice : null;
    if (folded) {
      this.foldedBefore = true;
      // 방장이 내보낸 사람은 스스로 빠진 것이 아니라 세지 않는다.
      this.foldedBy =
        !next || folded.why === "kicked"
          ? null
          : folded.why === "reloaded"
            ? 0
            : (folded.seat ?? null);
    }
    // 게임을 했는데 방장이 판 끝 기록을 공개하지 않고 다음 게임으로 넘어가려 한다(나간 것과 같다, 모의 침투 A2).
    // 화면을 받지 못했어도 비밀 값을 보낸 게임이면 같다. 정직한 방장은 끝난 게임과 첫 판을 나누다 접은 게임에서만 넘어간다.
    // 끝나지 않은 기록을 공개한 것도 마찬가지다(새로고침하기 전에 받았어도).
    const last = this.toldOf(this.playing());
    if (last?.ok && last.midway) this.endedMidway = true;
    const unfinished =
      !folded &&
      (this.endedMidway ||
        (this.startFacts?.revealed && !this.startFacts.over) ||
        (this.match !== null && !this.audited));
    // 앞 게임의 끝을 보았고 그 결과를 알렸을 때만 지운다.
    // 결과를 알리고 새로고침했으면 `audited`는 모르지만 끝난 것은 남아 있다.
    const reported = this.audited || this.startFacts?.over === true;
    this.startUnheard = unfinished || (this.startUnheard && !reported);
    const problem = this.endedMidway
      ? this.midwayTold
        ? null
        : LEFT_MIDWAY
      : unfinished && !this.audited
        ? "방장이 판 끝 기록을 공개하지 않고 새 게임을 시작했어요."
        : folded
          ? (this.startProblem ?? this.foundProblem)
          : null;
    if (problem) this.report({ ok: false, reason: problem });
    this.settleDoubts(problem !== null || reported, folded !== null);
    // 내가 없던 게임이면 앞서 센 것을 그대로 둔다.
    if (folded) this.folds = [...this.folds, {}];
    else if (this.startFacts || this.match) this.folds = [];
    this.gameNo = gameNo;
    this.nextLobby = null;
    this.newSecretFor(gameNo);
    this.startProblem = null;
    this.startFacts = null;
    this.startAwaitsLobby = null;
    this.droppedCommit = null;
    this.clearGame();
    // 새로고침에 대비해 남긴 비밀 값도 새 것으로(자리 토큰은 그대로).
    this.tellSeat();
    for (const l of this.listeners.rematch) l(gameNo, problem, folded);
    await this.sendRecommit(gameNo);
    // 먼저 새 게임을 시작한 다른 참가자의 멘탈 포커 메시지
    for (const { message, from, relayed } of this.futureFair.take())
      this.onFair(message, from, relayed);
  }

  /**
   * 앞 게임에서 받고 보낸 것을 모두 잊는다: 멘탈 포커 열쇠(탭에 남긴 것까지)와 보낸 메시지, 받은 화면과 보낸 행동, 외침
   * 발표, 부정 알림, 끝과 그 결과. 게임 하나 동안만 맞는 값을 새로 두면 여기에 더한다. 새 게임의 시작에 쓰는 것(비밀 값,
   * 들은 약속, `startFacts`)은 부르는 쪽이 정한다
   */
  private clearGame(): void {
    this.seat = this.nextSeat;
    this.everDisconnected = false;
    this.reloaded = false;
    this.lostMoves = null;
    this.resolvedClaims.length = 0;
    this.claimGaps.length = 0;
    this.claimPlaces.length = 0;
    this.claimsAtRestart = null;
    this.returns.length = 0;
    this.hostBlamed = false;
    this.resumedClaims = false;
    this.forgetEnd();
    this.auditMissing = false;
    this.auditTask = null;
    this.endLog = null;
    this.fair = null;
    this.dealAsk?.stop();
    this.dealAsk = null;
    this.seedEarly = { snapshots: [], history: null };
    this.fairSeed = null;
    this.seedCheck = null;
    this.ownCommits = [];
    this.pendingArchive = null;
    this.fairChecked = null;
    this.fairEarly.take();
    this.match = null;
    this.screenQueue.length = 0;
    this.firstRound = null;
    this.resumedFair = false;
    // 판 번호·판 끝·끝 화면도 게임 단위다. 바꿔 넣으므로 앞 게임 검증이 받은 값은 앞 게임 것 그대로다. 부르는 쪽은 그
    // 검증(`auditTask`)이 끝난 뒤에 지운다.
    this.hostRounds = GuestRoom.freshHostRounds();
    this.lastHostView = undefined;
    this.restoredSent = [];
    this.restoredKeptMoves = undefined;
    this.restoredWithdrew = undefined;
    this.restoredRejections = [];
    this.restoredRefusal = null;
    this.hostStopped = false;
    this.stoppedSeats.clear();
    this.stopTold.clear();
    this.ownFair.length = 0;
    this.ownFairSeen.clear();
    this.missed.clear();
    this.notices.length = 0;
    this.foundIncident = null;
    this.direct.clear();
    this.checkLost = false;
    this.screenLost = false;
    this.screensBehind = 0;
    this.arrivals = new ArrivalBook(this.clock);
    this.arrivals.setHidden(this.hidden);
    this.claims?.reopen();
    this.clearFairStore();
  }

  /** 멘탈 포커 판 끝: 다 열린 판까지 기록 전체를 다시 계산한다 */
  private async verifyFairEnd(
    log: FairLogged[],
    place: AuditPlace,
  ): Promise<AuditResult> {
    if (this.startProblem) return { ok: false, reason: this.startProblem };
    await this.seedCheck;
    const fairTable = this.kit.fairTable;
    // 판을 시드로 정하는 판(화투): 게임이 시작하자마자 끝나면(한 판짜리 첫 판 총통) 게임 끝 기록이 첫 화면보다 먼저
    // 올 수 있다(첫 화면은 보일 카드를 다 연 뒤에 넘긴다). 대국이 없으면 검증할 수 없으니 첫 화면을 기다린다.
    if (this.fair && fairTable?.seeded) await this.whenMatch();
    // 마지막 판 카드가 다 열리기 전에 게임 끝 기록이 올 수 있다(판 끝에 열쇠를 공개한다). 다 열리길 기다린다.
    let refillUnseen: string | null = null;
    if (this.fair && fairTable) {
      await Promise.all([
        fairTable.whenEndOpened(this.fair, {
          view: this.match?.received(),
          finished: this.hostRounds.finished,
        }),
        this.keysCome(this.fair),
      ]);
      refillUnseen = await this.refillUnseen(this.fair);
    }
    this.endLog = log;
    const input = this.fairInput(log);
    if (!input) return { ok: false, reason: "검증할 정보가 없어요." };
    // 끝까지 하지 못한 판(그만두기 등)은 열쇠가 다 모이지 않아 그 앞까지만 본다(verifyFairLog).
    let last: View | undefined;
    const verdict = await this.verdictOf(input, (p) => {
      last = p.last as View | undefined;
    });
    if (verdict.ok)
      this.fairChecked = this.emitArchive(input.rules, input.seed, log, place);
    if (!verdict.ok) return { ok: false, reason: verdict.reason };
    return this.passed(
      this.endOf(log, last),
      joinUnchecked(
        // 판을 확인하지 못한 까닭이 이미 있으면 그것으로 충분하다.
        verdict.unchecked ?? refillUnseen,
        input.unchecked,
      ),
    );
  }

  /**
   * 다시 섞은 카드가 모두에게 열린 카드였는지 다 보지 못한 까닭. 다 봤으면 null이다. 아직이면 방장에게 다시 청하며
   * 기다리고, 방장이 나가면 그만 기다린다
   */
  private async refillUnseen(
    fair: NonNullable<typeof this.fair>,
  ): Promise<string | null> {
    if (!fair.whenRefillsShown) return null;
    let linked = this.hostId !== null;
    const offs = [
      this.on("connection", () => {
        linked = false;
      }),
    ];
    const gone = new Promise<void>((resolve) => {
      if (this.hostGone || this.removed) resolve();
      offs.push(this.on("hostLeft", () => resolve()));
    });
    const shown = await fair.whenRefillsShown(gone);
    for (const off of offs) off();
    if (shown) return null;
    // 끊긴 사이에는 답을 받을 수 없었다
    return linked && !this.hostGone && !this.removed
      ? REFILL_UNANSWERED
      : REFILL_UNSEEN;
  }

  /** 아직 올 수 있는 열쇠를 기다린다(`whenKeysCome`) */
  private keysCome(fair: NonNullable<typeof this.fair>): Promise<void> {
    return whenKeysCome(fair, {
      seat: this.seat as number,
      clock: this.clock,
      isHere: (seat) => this.isHere(seat),
      onPresence: (listener) => {
        const off = this.on("lobby", listener);
        this.nextLobbyWaits.add(listener);
        return () => {
          off();
          this.nextLobbyWaits.delete(listener);
        };
      },
      ask: () => {
        if (this.hostId !== null) void this.sendJoin(this.hostId);
      },
    });
  }

  /** 첫 화면을 받아 대국이 생길 때까지 기다린다. `ms`가 지나면 false(`HwatuGuestSeat.whenOpened`와 같은 상한) */
  private whenMatch(ms = 30_000): Promise<boolean> {
    if (this.match) return Promise.resolve(true);
    return new Promise((resolve) => {
      let off = () => {};
      let cancel = () => {};
      const done = (ok: boolean) => {
        off();
        cancel();
        resolve(ok);
      };
      off = this.on("match", () => done(true)) as () => void;
      cancel = this.clock.after(ms, () => done(false));
    });
  }

  /** 시작 때 알린 약속과 공개한 값으로 시드를 다시 만든다 */
  private async checkSeed(
    reveals: Reveal[],
    finalCommitments: Commitment[] | undefined,
  ): Promise<SeedResult> {
    try {
      const used = this.usedCommitments(finalCommitments);
      if (!used.ok) return used;
      const mine = reveals.find((r) => r.seat === this.seat);
      if (mine?.secret !== this.secret)
        return { ok: false, reason: "방장이 내 비밀 값을 바꿨어요." };
      return await deriveSeed(used.commitments, reveals);
    } catch (error) {
      console.error("공개한 비밀 값을 확인하지 못했다", error);
      return { ok: false, reason: UNREADABLE_SEED };
    }
  }

  /**
   * 일반방 기록을 검증한다. 보낸 행동의 결과를 기다리던 중에 내 행동이 다르다고 나오면, 방장의 답이 온 뒤에 다시 본다
   * (암호화방은 `verdictOf`). 끝난 게임에 닿은 행동의 거절은 판 끝 기록보다 늦게 온다
   */
  private async verifyOpen(
    message: Extract<HostMessage<View, Event, ActionT>, { t: "audit" }>,
  ): Promise<AuditResult> {
    const again = (answer?: Answer) =>
      this.verify(message.reveals, message.log, message.commitments, answer);
    const waiting = this.match?.awaiting() ?? false;
    const checked = await again();
    const mine =
      !checked.ok &&
      (checked.reason === SENT_MISMATCH || checked.reason === SENT_MISSING);
    if (!mine || !waiting) return checked;
    return again(await this.whenAnswered());
  }

  /**
   * 결과를 받지 못한 내 마지막 행동이 게임이 도중에 끝나 버려진 것인가: 끝나기 바로 앞 상태에서 엔진이 받아들인다
   * (암호화방은 `fair-verify`의 `cutOffByRetire`)
   */
  private cutOffByEnd(state: State, action: string): boolean {
    const seat = this.seat as number;
    return (
      !this.kit.isOver(this.kit.viewOf(state, seat)) &&
      this.kit.step(state, seat, JSON.parse(action) as ActionT).ok
    );
  }

  /**
   * 끝내기가 결과를 정했는가: 기다리던 사람이 하나면 그 사람이 지는 게임(`GameKit.quitAction`)에서, 아무도 지지 않는
   * 끝내기와 끝난 화면이 다르다
   */
  private endDecided(before: State, last: State): boolean {
    const { quitAction } = this.kit;
    if (quitAction === undefined) return false;
    const seat = this.seat as number;
    const undecided = this.kit.step(before, 0, quitAction);
    return (
      !undecided.ok ||
      JSON.stringify(this.kit.viewOf(undecided.state, seat)) !==
        JSON.stringify(this.kit.viewOf(last, seat))
    );
  }

  /** 기록을 처음부터 다시 돌려 본 그 자리의 화면들. 규칙에 맞지 않는 행동 앞까지 */
  private screensOf(
    from: State,
    log: readonly KitLoggedAction<ActionT>[],
    seat: number,
  ): string[] {
    let state = from;
    const screens = [JSON.stringify(this.kit.viewOf(state, seat))];
    for (const entry of log) {
      const next = this.kit.step(state, entry.seat, entry.action);
      if (!next.ok) break;
      state = next.state;
      screens.push(JSON.stringify(this.kit.viewOf(state, seat)));
    }
    return screens;
  }

  /**
   * 방장이 공개한 값으로 시드와 진행을 다시 계산해 내가 본 것과 맞춰 본다. `answer`는 결과를 듣지 못한 내 행동의 답을
   * 기다린 끝이다(아직 기다리지 않았으면 없다)
   */
  private async verify(
    reveals: Reveal[],
    log: KitLoggedAction<ActionT>[],
    finalCommitments?: Commitment[],
    answer?: Answer,
  ): Promise<AuditResult> {
    if (this.seat === null || !this.lobby || !this.match)
      return { ok: false, reason: "대국 정보가 없어요." };
    const seed = await this.checkSeed(reveals, finalCommitments);
    if (!seed.ok) return seed;
    const rules = this.kit.decodeRules(this.lobby.ruleCode);
    if (!rules.ok) return { ok: false, reason: rules.reason };
    // 검증을 통과하면 복기용으로 남긴다(audit 처리에서 결과를 보고 알린다).
    this.pendingArchive = {
      rules: rules.rules,
      seed: seed.seed,
      log: log as KitLoggedAction<unknown>[],
      ...this.archiveBotPlan(),
    };
    // 기록을 한 걸음씩 다시 돌리며 매 걸음 내 자리 화면을 만든다.
    // 컴퓨터 수는 같은 컴퓨터·같은 난수로 다시 계산해 기록과 맞춰 본다(방장의 컴퓨터 조종, 모의 침투 A4).
    // 방장과 컴퓨터 계획 판 번호가 다르면 맞춰 보지 않고 「확인 못 함」으로 알린다(net/bot-plan.ts).
    const botRng = createRng(seed.seed ^ 0x2545f491);
    const botSeats = new Set(
      this.lobby.seats.filter((s) => s.kind === "bot").map((s) => s.seat),
    );
    const { bot, unchecked } = botCheckFor(
      this.kit,
      this.lobby,
      log.some((e) => e.bot === true || botSeats.has(e.seat)),
    );
    let { state } = this.kit.createMatch(rules.rules, seed.seed);
    /** 맨 끝 기록 앞의 상태 */
    let before = state;
    const replayedViews = [JSON.stringify(this.kit.viewOf(state, this.seat))];
    const { match } = this;
    const returns = this.hostBlamed
      ? []
      : this.placeReturns(match, () =>
          this.screensOf(state, log, this.seat as number),
        );
    /** 돌아온 방장에게 없는 것이 있었다 */
    let behind = false;
    const context: VerifyContext = {
      ...this.verifyContext(true),
      forgotten: returns.map(({ claims, kept }) => ({
        ...claims,
        reached: () => replayedViews.includes(match.seen[kept - 1] as string),
      })),
      onForgotten: () => {
        behind = true;
      },
    };
    // 손님 시계 확인에 쓸 상태마다의 시계 차례·열린 시간 창과 기록마다의 쓴 시간(`witnessTimes`)
    const timing = this.kit.timing;
    const clockKey = this.kit.clockKey;
    const timers = clockKey ? this.kit.timers : undefined;
    const turns = timing ? [timing.turn(state)] : [];
    const windowsOf = (s: State) =>
      new Map((timers?.(s) ?? []).map((t) => [t.key, t.ms] as const));
    const windows = timers ? [windowsOf(state)] : [];
    const timed: Parameters<typeof witnessTimes>[0]["entries"][number][] = [];
    for (const [index, entry] of log.entries()) {
      const { seat, action } = entry;
      if (timing || timers) {
        const bare = timing ? (timing.strip(action) ?? action) : action;
        timed.push({
          seat,
          spent: timing ? spentOf(action) : null,
          keeps: timing?.keepsTurn?.(bare) ?? false,
          window: clockKey?.(action) ?? null,
        });
      }
      // 방장 시계가 남긴 기록(시간패, 응답 창 끝)과 방장 기기가 넣은 행동(`hostAction`)은 누가 둔 수가 아니다.
      // 엔진이 받아들일 수 있는지는 아래 `step`이 그대로 본다.
      const byClock = isUnsigned(this.kit, action);
      // 사람이 보낸 것이 아닌 기록은 맞춰 볼 사람이 없으니 게임이 따로 본다(방장이 지어내거나 뺀 청구 등)
      if (byClock && this.kit.verifyUnsigned) {
        const problem = this.kit.verifyUnsigned({
          before: state,
          seat,
          action,
          index,
          context,
        });
        if (problem)
          return { ok: false, reason: `기록 ${index + 1}번째: ${problem}` };
      }
      if (bot && !byClock) {
        if (botSeats.has(seat) && !entry.bot)
          return {
            ok: false,
            reason: `기록 ${index + 1}번째: 컴퓨터 자리를 사람이 뒀어요.`,
          };
        if (entry.bot) {
          const view = this.kit.viewOf(state, seat);
          const decided = bot.decide(view, botRng);
          const expected = this.kit.annotateBotAction
            ? this.kit.annotateBotAction(view, decided)
            : decided;
          // 방장이 컴퓨터 수에도 쓴 시간을 실을 수 있으니 시간 꼬리표를 떼고 견준다.
          const bare = (a: ActionT) =>
            JSON.stringify(this.kit.timing ? this.kit.timing.strip(a) : a);
          if (bare(expected) !== bare(action))
            return {
              ok: false,
              reason: `기록 ${index + 1}번째: 컴퓨터가 둘 수와 달라요(방장이 컴퓨터를 조종했어요).`,
            };
          // 고수 컴퓨터는 생각이 길어 중간중간 화면에 차례를 넘긴다.
          if (index % 8 === 0) await new Promise((r) => setTimeout(r, 0));
        }
      }
      const result = this.kit.step(state, seat, action);
      if (!result.ok)
        return {
          ok: false,
          reason: `기록 ${index + 1}번째 행동이 규칙에 맞지 않아요.`,
        };
      before = state;
      state = result.state;
      if (timing) turns.push(timing.turn(state));
      if (timers) windows.push(windowsOf(state));
      // 기억을 쓰는 컴퓨터(원카드 고수)는 대국 중 걸음마다 사건을 들었다. 같은 사건을 들려줘야 같은 수가 나온다.
      if (bot?.observe)
        for (const s of botSeats)
          bot.observe(this.kit.viewOf(state, s), result.events);
      replayedViews.push(JSON.stringify(this.kit.viewOf(state, this.seat)));
    }
    const unsignedEnd = this.kit.verifyUnsignedDone?.(context, state) ?? null;
    if (unsignedEnd) return { ok: false, reason: unsignedEnd };
    if (replayedViews.at(-1) !== JSON.stringify(this.match.received())) {
      return { ok: false, reason: "다시 계산한 결과가 내가 본 화면과 달라요." };
    }
    // 기록 속 내 자리 행동이 내가 보낸 행동과 같아야 한다(방장의 바꿔치기, 모의 침투 A3).
    // 끊긴 적이 있으면 그동안 컴퓨터가 대신 뒀다고 적힌 수(`bot`)만 빼고 본다.
    // 개인 시간: 방장이 실은 쓴 시간(spent)과 방장 시계가 남긴 시간패는 내가 보낸 것이 아니라 빼고 본다.
    const mineInLog = log
      .filter(
        (entry) =>
          entry.seat === this.seat &&
          !isUnsigned(this.kit, entry.action) &&
          !(this.everDisconnected && entry.bot),
      )
      .map((entry) =>
        JSON.stringify(timing ? timing.strip(entry.action) : entry.action),
      );
    /** 새로고침하기 전의 행동이 남아 있지 않으면 그 뒤에 보낸 것만 맨 끝에서 맞춰 본다 */
    const matches = (sent: readonly string[]): boolean => {
      const from =
        this.lostMoves === null
          ? 0
          : Math.max(0, mineInLog.length - sent.length);
      return JSON.stringify(mineInLog.slice(from)) === JSON.stringify(sent);
    };
    const { sent, refusedAfterEnd } = this.match;
    const retired = endsWithRetire(log);
    let allLogged = matches(sent);
    if (
      !allLogged &&
      this.lostMoves === null &&
      sentInLog(sent, mineInLog, (i) =>
        returns.some((r) => r.lost.has(match.outbox[i] as SentAction)),
      )
    ) {
      allLogged = true;
      behind = true;
    }
    /** 끝난 뒤에 거절돼 보낸 목록에서 빠진 것이거나, 아직 답을 듣지 못한 것 */
    const unheard = allLogged
      ? refusedAfterEnd
      : this.match.awaiting() && matches(sent.slice(0, -1))
        ? (sent.at(-1) as string)
        : null;
    const cutOff =
      unheard !== null && this.cutOffByEnd(retired ? before : state, unheard);
    // 끝내기가 결과까지 정했으면 버려진 내 행동에 결과가 달려 있다. 방장의 답을 기다려 보고, 이어진 방장이 답하지 않으면
    // 다르다고 한다. 답을 들었어도 끝나기 전에 닿았는지는 방장만 아니 문제없다고 하지 않는다.
    const forfeited = retired && this.endDecided(before, state);
    const decided = cutOff && forfeited;
    if (!allLogged && (!cutOff || (decided && answer !== "gone")))
      return {
        ok: false,
        reason:
          this.everDisconnected && mineInLog.length <= sent.length
            ? SENT_MISSING
            : SENT_MISMATCH,
      };
    // 탭에 남지 않은 행동이 있으면 새로고침하기 전의 것은 맞춰 보지 못했다. 내 기기가 아는 사실이라 기록과 상관없이 알린다.
    // 시작을 듣지 못한 게임은 이미 확인하지 못했다고 알리니(`START_UNHEARD`), 한 행동이 없으면 덧붙이지 않는다.
    const forgotten =
      this.lostMoves !== null && !(this.startUnheard && this.lostMoves === 0);
    // 게임 중 받은 화면이 모두 다시 돌린 화면 중에 차례대로 있어야 한다(중간 화면 조작).
    const missed = firstUnmatched(match.seen, replayedViews);
    if (missed !== null) {
      const unmatched = firstUnmatched(match.seen, replayedViews, returns);
      if (unmatched !== null)
        return {
          ok: false,
          reason: `게임 중 받은 ${unmatched + 1}번째 화면이 기록과 맞지 않아요.`,
        };
      behind = true;
    }
    // 방장이 적은 시간(쓴 시간·시간패·시간 상한)이 내 기기에서 잰 사이와 맞는가(손님 시계 확인, docs/50 3-2)
    if (timing || timers) {
      const problem = witnessTimes({
        turns,
        windows,
        entries: timed,
        arrivalOf: arrivalsByState(
          this.match.seen,
          this.arrivals.arrivals,
          replayedViews,
        ),
        botSeats,
      });
      if (problem) return { ok: false, reason: problem };
    }
    // 진 사람은 기다리던 한 사람이다.
    const onMe =
      forfeited &&
      this.endedHere &&
      this.kit.pendingSeats(before).includes(this.seat);
    const doubt = decided
      ? UNANSWERED_END
      : onMe
        ? endedOnMe(this.kit.quitOutcome)
        : null;
    return this.passed(
      this.endOf(log, this.kit.viewOf(state, this.seat)),
      joinUnchecked(
        doubt,
        forgotten ? MOVES_LOST : null,
        behind ? SCREENS_DIFFER : null,
        unchecked,
      ),
    );
  }
}

/** 이 기기의 인터넷이 끊기는 것을 듣는다. 브라우저가 아니면 듣지 않는다. 끄는 함수를 돌려준다 */
function watchOffline(onOffline: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("offline", onOffline);
  return () => window.removeEventListener("offline", onOffline);
}

/**
 * 화면이 가려지고 다시 보이는 것을 듣는다(휴대폰 잠금·다른 탭). 가려진 동안 기기가 멈추면 받은 화면을 늦게 처리해
 * 닿은 시각이 늦게 적힌다. 브라우저가 아니면 듣지 않는다. 끄는 함수를 돌려준다
 */
function watchVisibility(onChange: (hidden: boolean) => void): () => void {
  if (typeof document === "undefined") return () => {};
  const listener = () => onChange(document.hidden);
  // 창이 얼면(브라우저가 멈춘 탭) 가려진 것으로 보고, 풀리면 지금 가려짐을 다시 읽는다.
  const frozen = () => onChange(true);
  listener();
  document.addEventListener("visibilitychange", listener);
  document.addEventListener("freeze", frozen);
  document.addEventListener("resume", listener);
  return () => {
    document.removeEventListener("visibilitychange", listener);
    document.removeEventListener("freeze", frozen);
    document.removeEventListener("resume", listener);
  };
}
