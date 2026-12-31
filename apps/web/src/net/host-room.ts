import type {
  GroupName,
  Incident,
  PartySnapshot,
  SeededTestRandom,
} from "@game/fair-play";
import { type Clock, KEY_WAIT_MS, realClock } from "@game/fair-play/clock";
import type {
  Action,
  GameEvent,
  MatchState,
  PlayerView,
  PresetDeal,
  RuleSet,
} from "@game/mighty-engine";
import { roomBotNames } from "@/game/bot-names";
import type { BotRunner } from "@/game/bot-runner";
import { type RejectWhy, UNREADABLE_ACTION } from "@/game/host";
import {
  botPlanOf,
  type GameKit,
  isUnsigned,
  type KitBot,
  type KitLoggedAction,
} from "@/game/kit";
import { LocalMatch, type ResumeState } from "@/game/local-match";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ArchiveSource } from "@/review/recorder";
import { serializeDeals } from "@/review/replay";
import { lobbyBotFields, savedPlanDiffers } from "./bot-plan";
import { ClaimHub } from "./claim-hub";
import { watchFairDevice } from "./diag";
import { FairLog, fairDealOf, REOPENS } from "./fair-log";
import {
  FAIR_TABLE_MISSING,
  type KitFairHost,
  type KitFairTable,
  type KitHostTable,
} from "./fair-table";
import { commit, deriveSeed, newSecret, tokenProof } from "./fairness";
import {
  ClosedStart,
  type FoldedNotice,
  FoldedStart,
  type Missing,
  type MissingFriend,
  noticeOf,
  type WaitedFriend,
} from "./folded-start";
import { fitsAction } from "./host-action-size";
import { isWellFormed } from "./host-message-shape";
import {
  type FairItem,
  type HostRestore,
  type HostSaved,
  type HostStore,
  packEndings,
  unpackEndings,
} from "./host-store";
import {
  createHostIdentity,
  type HostIdentity,
  type Refusal,
  refusalStatement,
  restoreHostIdentity,
  welcomeStatement,
} from "./identity";
import {
  type AuditReport,
  accusedSeat,
  CHAT_MAX_LENGTH,
  type ChatMessage,
  type Commitment,
  type FairMessage,
  type Folded,
  fairGameOf,
  type GuestMessage,
  type HostMessage,
  type IncidentReport,
  isFairMessage,
  isGuestMessage,
  keepDirect,
  type LobbySeat,
  type LobbyState,
  ofOtherGame,
  type Reveal,
  roomPlanField,
  tagFair,
  tagGame,
  untagFair,
} from "./protocol";
import { packRoundLog, unpackRoundLog } from "./saved-round-log";
import {
  connectionFingerprints,
  isPrint,
  randomId,
  type Transport,
} from "./transport";

/** 행동의 모양인가(`type`이 글자인 객체). 나머지 칸은 엔진이 본다 */
const isAction = (value: unknown): boolean =>
  typeof (value as { type?: unknown } | null)?.type === "string";

export interface HostRoomOptions<
  Rules = RuleSet,
  State = MatchState,
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> {
  /** 어떤 게임의 방인가. 암호화방(`fair`)이면 판을 만들 수 있어야 한다(`withFairTable`로 `fairTable`을 채운 킷) */
  kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  transport: Transport;
  hostName: string;
  rules: Rules;
  /** 방장이 저장해 둔 내 규칙이면 그 이름 */
  ruleName?: string;
  /** 사람이 연결이 끊긴 뒤 컴퓨터가 대신 두기까지 기다리는 시간 */
  standInDelayMs?: number;
  /** 시작할 때 참가자의 비밀 값을 기다리는 시간 */
  revealTimeoutMs?: number;
  /** 멘탈 포커 판에서 끊긴 사람을 기다리다 끝내기 투표를 열기까지의 시간 */
  voteDelayMs?: number;
  /** 빈자리와 연결이 끊긴 자리를 맡을 컴퓨터 */
  bot?: KitBot<View, ActionT>;
  /** 그 컴퓨터의 실력 단계. 대기실에 알려 참가자가 판 끝에 컴퓨터 수를 다시 계산하게 한다 */
  botLevel?: number;
  /** 빈자리 컴퓨터 이름(1번 자리부터). 비면 기본 이름 */
  botNames?: readonly string[];
  /** 컴퓨터 수 사이에 차례를 넘기는 방법(`LocalMatchOptions.pace`) */
  pace?: (next: () => void) => void;
  /** 컴퓨터 수를 웹 워커에서 센다(`LocalMatchOptions.runBot`, `workerBotOption`). 없으면 같은 스레드에서 */
  runBot?: BotRunner<View, ActionT>;
  /**
   * 멘탈 포커로 섞고 나눈다(마이티 3~7마). 방장 기기도 남의 패를 모른다.
   * 없으면 예전처럼 방장 기기가 시드로 섞는다
   */
  fair?: { group: GroupName };
  /** 방장 새로고침에 대비해 방과 진행을 남길 곳 */
  store?: HostStore;
  /** 방을 닫고 남긴 것까지 지운 뒤에 한 번 부른다. 이때부터 다른 탭이 이 방을 열어도 된다 */
  onClosed?: () => void;
  /** 새로고침 전에 남긴 방(`store.load()`). 있으면 그 방을 이어 간다 */
  restore?: HostRestore;
  /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
  clock?: Clock;
  /** 시드에 넣을 방장 비밀 값. 시험이 정해진 판으로 돌릴 때만 넣는다(참가자 `secret`과 같이) */
  secret?: string;
  /**
   * 시험 전용: 방장 비밀 값(게임마다)과 멘탈 포커 섞기·열쇠를 씨앗으로 정한다(`@game/fair-play/test-random`).
   * 판의 패가 실행마다 같아 운에 따른 흐름(0점 판, 총통 등)이 없다. 제품은 넘기지 않는다(Web Crypto)
   */
  testRandom?: SeededTestRandom;
  /** 한 판 더: 참가자가 앞 게임 검증을 마치고 새 약속을 낼 때까지 기다리는 시간 */
  recommitTimeoutMs?: number;
}

/** 내 기기가 찾은 부정(`own`) 또는 다른 사람이 알린 부정 */
export interface IncidentNotice {
  reporter: number;
  seat: number | null;
  reason: string;
  own: boolean;
  /** 내 기기의 판이 멈췄다 */
  halted: boolean;
  /** 누가 했는지 확인하는 중(확정 알림이 뒤따른다) */
  pending?: boolean;
  /** 앞 게임에서 찾은 것이다 */
  past?: boolean;
}

/** 시작할 때 막 들어온 사람의 환영을 기다리는 상한. 서명 하나라 보통 바로 끝난다 */
const SEAT_WAIT_MS = 3_000;

/** 이어진 연결 하나. 같은 아이디로 다시 이어지면 새것이다 */
interface HostLink {
  /** 마지막 입장 요청에 실린 자리 토큰의 증명 */
  proof: string | null;
  /** 나간다고 했다. 곧 끊긴다 */
  quit: boolean;
  /**
   * 앉은 사람의 연결이 끊긴 것을 모르는 사이 이 연결로 바뀌었고, 아직 그 자리의 토큰을 증명하지 않았다. 부르면 기다리기를
   * 그만둔다
   */
  unproven?: () => void;
}

/** 바뀐 연결이 토큰 증명을 실어 다시 청하기를 기다리는 시간. 넘으면 그 자리의 사람이 끊긴 것으로 본다 */
export const PROVE_WAIT_MS = 15_000;

/** 입장 요청 하나: 보낸 연결과 `join` 메시지의 값 */
type JoinRequest = [
  peerId: string,
  link: HostLink | undefined,
  name: string,
  proof: string | null,
  commitHash: string,
  nonce: string | null,
  /** 이미 시작을 알린 게임의 약속이다 */
  used: boolean,
  /** 접은 게임을 아는 화면이다 */
  folds: boolean,
  /** 자리를 잃은 뒤 부르면 다시 청하는 화면이다 */
  returns: boolean,
  /** 파산하면 다시 섞기 전에 제 패를 여는 화면이다 */
  bankruptBack: boolean,
  /** 다시 보내지 않아도 되는 섞기 번호 */
  have: readonly unknown[],
];

/** 참가자가 빠짐없이 가졌다고 한 섞기에서 빼는 것. 앞 판의 것 가운데 크기가 큰 것들이다 */
const HEAVY: ReadonlySet<string> = new Set(["chain", "keys", "sproof"]);

interface GuestSeat {
  peerId: string | null;
  token: string;
  commit: string;
  secret: string | null;
  /** 컴퓨터가 대신 두기를 거는 타이머를 끄는 함수 */
  standInTimer: (() => void) | null;
  /** 마지막으로 받은 행동(늦게 거절할 때 싣는다) */
  acting?: ActionTag;
  /** 마지막으로 거절한 행동과 그 답. 끊겨 답을 못 받은 참가자가 다시 보내면 새로 처리하지 않고 같은 답을 준다 */
  refused?: { id: string; answer: HostMessage<never, never, never> };
  /** 이 사람에게만 보낸 것(하트에서 넘긴 카드 열쇠). 닿았는지 알 수 없어 돌아올 때마다 다시 보낸다 */
  direct?: FairMessage[];
  /** 돌아온 사람에게 놓친 것을 보내는 중이다. 다 보낼 때까지는 끊긴 사람으로 보고 끝내기 투표를 이어 간다 */
  catchingUp?: boolean;
  /** 끊긴 연결과 때. 스스로 나갔으면 없다. 같은 아이디로 새 연결이 이어지면 `peerId`를 비운다 */
  dropped?: { peerId: string; at: number };
  /** 한 판 더를 준비하는 동안: 앞 게임의 약속과 끝(놓쳤으면 돌아왔을 때 보낸다) */
  ending?: {
    gameNo: number;
    commit: string;
    messages: (HostMessage<never, never, never> | FairMessage)[];
    /** 첫 판을 나누다 접은 게임이면 그 까닭. 보낼 끝이 없다 */
    folded?: Folded;
  };
  /** 접은 게임(`rematch`의 `folded`)을 아는 화면이다 */
  folds?: boolean;
  /** 파산하면 다시 섞기 전에 제 패를 여는 화면이다 */
  bankruptBack?: boolean;
  /** 자리를 잃었다가 다시 앉은 때 */
  backAt?: number;
}

/** 참가자 행동의 차례와 이름(`GuestMessage`의 `action`) */
interface ActionTag {
  nth?: number;
  id?: string;
}

/**
 * 방장 기기에서 도는 방. 대기실(이름·자리·빈자리 컴퓨터)과 대국 진행을 맡는다.
 * 엔진은 방장 기기에만 있고, 참가자에게는 그 자리에서 보이는 정보만 보낸다(docs/07-security.md).
 */
export class HostRoom<
  Rules = RuleSet,
  State = MatchState,
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> {
  readonly transport: Transport;
  readonly kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  private rules: Rules;
  private ruleName: string | null;
  private readonly hostName: string;
  private readonly guests = new Map<number, GuestSeat>();
  private readonly names = new Map<number, string>();
  /** 이 게임 시드에 넣는 방장 비밀 값(새 게임마다 새로 뽑는다) */
  private hostSecret: string;
  /** 이 방에서 몇 번째 게임인가(새 게임마다 1씩, 첫 판을 나누다 접어도 는다) */
  gameNo = 1;
  /** 마지막으로 시작을 알린 게임 번호 */
  private toldGame = 0;
  /** 시작을 알린 게임의 컴퓨터 이름(자리마다). 그 뒤에 비는 자리는 빌 때 더한다 */
  private toldBots: ReadonlyMap<number, string> = new Map();
  /**
   * 이 게임의 시작을 알렸다. 참가자는 그때 들은 규칙·방 종류·자리로 기록을 확인하므로, 대국을 만들기 전이어도(준비하다
   * 새로고침했어도) 이제 바꾸거나 새 사람을 앉히지 않는다
   */
  get told(): boolean {
    return this.match !== null || this.toldGame === this.gameNo;
  }
  /** 이 게임의 컴퓨터 수가 두 계획 판 번호에 걸쳤다(게임 중에 새 화면으로 새로고침, net/bot-plan.ts) */
  private botPlanMixed = false;
  private readonly recommitTimeoutMs: number;
  /** 한 판 더를 시작하는 중(약속을 모으고 새 대국을 만들 때까지) */
  private rematching: Promise<
    LocalMatch<Rules, State, View, ActionT, Event, Extra>
  > | null = null;
  /** 방장 서명 열쇠. 지문을 초대 링크에 넣는다 */
  private readonly identity: Promise<HostIdentity>;
  /** 남길 서명 열쇠(내보내기가 비동기라 받아 둔다) */
  private identityJwk: JsonWebKey | null = null;
  private store: HostStore | null;
  private readonly onClosed: (() => void) | undefined;
  /** 이 판 시드 */
  private seed: number | null = null;
  /** 한 판 더로 치운 앞 게임의 끝 기록 길이. 그 게임의 행동이 늦게 닿으면 이 상태에서 거절한다 */
  private endedAt: number | null = null;
  /** 부정을 찾아 판을 멈췄다고 알린 것. 그때 끊겨 있던 참가자가 돌아오면 화면과 함께 다시 알린다 */
  private stopReport: IncidentReport | null = null;
  private hostCommit: string | null = null;
  private readonly standInDelayMs: number;
  private readonly revealTimeoutMs: number;
  private readonly voteDelayMs: number;
  private voteTimer: (() => void) | null = null;
  private readonly clock: Clock;
  /** 끝내기 투표(열려 있을 때). 자리 → 끝내기에 찬성하는가 */
  private endVote: Map<number, boolean> | null = null;
  /** 빈자리·끊긴 자리를 맡을 컴퓨터(대국 LocalMatch에 넘긴다) */
  private readonly bot: KitBot<View, ActionT> | null;
  private readonly botLevel: number | null;
  private readonly pace: ((next: () => void) => void) | null;
  private readonly runBot: BotRunner<View, ActionT> | null;
  private readonly botNames: readonly string[];
  private lobbyListeners = new Set<(lobby: LobbyState) => void>();
  private chatListeners = new Set<(message: ChatMessage) => void>();
  private reportListeners = new Set<(report: AuditReport) => void>();
  private incidentListeners = new Set<(notice: IncidentNotice) => void>();
  private errorListeners = new Set<(error: string) => void>();
  private fairOption: { group: GroupName } | null;
  /** 멘탈 포커 진행(이 판이 멘탈 포커일 때) */
  fair: KitHostTable<State, View, ActionT, Event> | null = null;
  /** 그 진행을 만든 킷의 방장 판(참가자가 판을 나눠 받았다는 알림을 받는다) */
  private fairHost: KitFairHost<State, View, ActionT, Event, Extra> | null =
    null;
  /** 오간 멘탈 포커 메시지. 다시 연결된 참가자에게 다시 보낸다 */
  private readonly fpLog = new FairLog(
    (deal) => !!this.fair?.device.ledger(deal),
    (deal, item) => {
      const list = this.keptFair.get(deal) ?? [];
      list.push(item);
      this.keptFair.set(deal, list);
      this.dirtyDeals.add(deal);
      this.persist();
    },
  );
  /** 자리마다 다 나눠 받았다고 마지막에 알린 판(화투) */
  private readonly readyDeals = new Map<number, number>();
  /** 자리별 마지막 채팅 시각. 도배를 막는다 */
  private readonly lastChat = new Map<number, number>();
  private commitments: Commitment[] = [];
  /** 이 게임의 시드를 만든 비밀 값. 뒤에 자리가 비어도 처음 공개한 그대로 다시 보낸다. 시드를 만들기 전이면 null */
  private revealed: Reveal[] | null = null;
  /** 내보낸 사람. 같은 기기로 다시 들어오려 하면 막는다 */
  private readonly kickedPeers = new Set<string>();
  private readonly kickedTokens = new Set<string>();
  match: LocalMatch<Rules, State, View, ActionT, Event, Extra> | null = null;
  private joinQueue: Promise<void> = Promise.resolve();
  /** `joinQueue`에 선 요청, 연결마다 하나 */
  private readonly waitingJoins = new Map<string, JoinRequest>();
  /**
   * 지금 이어진 연결. 입장 처리는 토큰 확인을 기다리는 동안 그 연결이 나갈 수 있다. 나가는 신호는 아직 앉지 않은
   * 연결이라 무시되므로, 기다림 뒤에 이 연결을 앉히면 떠난 연결이 자리를 영영 "연결됨"으로 차지한다(끊김 투표가 열리지
   * 않는다). 그래서 기다린 뒤마다 청한 그 연결이 남아 있는지 본다(`hasLeft`)
   */
  private readonly links = new Map<string, HostLink>();
  /** 지금 이어진 연결의 인증서 지문. 대기실 소식에 실어 참가자끼리 같은 기기인지 견주게 한다 */
  private readonly prints = new Map<string, { print?: string }>();
  /** 실시간 청구 통로(`kit.claims`가 있는 게임). 방장은 묶음을 판정해 발표하고 엔진에 넣는다 */
  readonly claims: ClaimHub<View> | null;

  constructor(
    options: HostRoomOptions<Rules, State, View, ActionT, Event, Extra>,
  ) {
    this.kit = options.kit;
    this.transport = options.transport;
    this.rules = options.rules;
    this.ruleName = options.ruleName ?? null;
    this.hostName = options.hostName;
    this.standInDelayMs = options.standInDelayMs ?? 30_000;
    this.revealTimeoutMs = options.revealTimeoutMs ?? 8_000;
    this.voteDelayMs = options.voteDelayMs ?? 60_000;
    this.recommitTimeoutMs = options.recommitTimeoutMs ?? 30_000;
    this.clock = options.clock ?? realClock;
    this.bot = options.bot ?? null;
    this.botLevel = options.botLevel ?? null;
    this.pace = options.pace ?? null;
    this.runBot = options.runBot ?? null;
    this.botNames = options.botNames ?? [];
    this.fairOption = options.fair ?? null;
    this.store = options.store ?? null;
    this.onClosed = options.onClosed;
    const restore = options.restore?.saved ?? null;
    this.testRandom = options.testRandom ?? null;
    this.hostSecret =
      restore?.hostSecret ?? options.secret ?? this.newGameSecret(1);
    this.identity = restore
      ? restoreHostIdentity(restore.identity)
      : createHostIdentity();
    void this.identity
      .then((identity) => identity.exportPrivate())
      .then((jwk) => {
        this.identityJwk = jwk;
        this.persist();
      });
    const secret = this.hostSecret;
    void commit(secret).then((hash) => {
      // 그사이 게임을 접어 비밀 값을 새로 뽑았을 수 있다.
      if (secret === this.hostSecret) this.hostCommit = hash;
    });
    const claimSpec = this.kit.claims;
    this.claims = claimSpec
      ? new ClaimHub<View>({
          transport: this.transport,
          game: this.kit.id,
          spec: claimSpec,
          role: "host",
          clock: this.clock,
          mySeat: () => 0,
          seatOfPeer: (peerId) => this.seatOf(peerId),
          gameNo: () => this.gameNo,
          apply: (resolved) => {
            const action = claimSpec.action(resolved) as ActionT | null;
            if (action !== null) this.landClaims(action);
            this.persist();
          },
          object: (seat, reason) => this.raiseIncident({ seat, reason }),
        })
      : null;
    if (options.restore) this.restoreRoom(options.restore);

    this.transport.onPeerJoin((peerId) => {
      this.links.get(peerId)?.unproven?.();
      const link: HostLink = { proof: null, quit: false };
      this.links.set(peerId, link);
      // 끊긴 것을 모르는 사이 새 연결로 바뀌었다. 자리와 게임은 그대로 두고, 자리의 토큰을 증명할 때까지 기다린다.
      if (this.holds(peerId))
        link.unproven = this.clock.after(PROVE_WAIT_MS, () =>
          this.loseSeat(peerId, link),
        );
      this.forgetDropped(peerId);
      this.prints.delete(peerId);
      this.broadcastLobby();
    });
    this.transport.onPeerLeave((peerId) => {
      const link = this.links.get(peerId);
      this.links.delete(peerId);
      this.prints.delete(peerId);
      const unproven = link?.unproven !== undefined;
      if (link) this.settle(link);
      this.onPeerLeave(peerId);
      // 늦게 닿을 「나간다」는 앞 연결로 앉은 사람의 말이 아니다.
      if (unproven) this.forgetDropped(peerId);
    });
    // 하나라도 빠진 채 다음 것이 닿으면 참가자는 내가 숨겼다고 안다(놓친 카드 열쇠 묶음 없이 더미 요청만). 연결을 닫아
    // 다시 들어오게 하면 환영·놓친 묶음·지금 화면을 처음부터 다시 보낸다.
    this.transport.onSendFailed?.((peerId) => this.transport.cut?.(peerId));
    this.transport.onMessage((message, from) => {
      if (isGuestMessage<ActionT>(message)) this.onMessage(message, from);
    });
  }

  /** 시험 전용 난수원(`HostRoomOptions.testRandom`). 제품은 null */
  private readonly testRandom: SeededTestRandom | null;

  /** 이 게임 시드에 넣을 방장 비밀 값. 제품은 Web Crypto, 시험 난수원이 있으면 게임 번호로 정한다 */
  private newGameSecret(gameNo: number): string {
    return this.testRandom?.secret(`host/g${gameNo}`) ?? newSecret();
  }

  private persistScheduled = false;
  /** 새 메시지가 생긴 판(`keptFair`) */
  private readonly dirtyDeals = new Set<number>();
  /** 탭에 남길 멘탈 포커 메시지(판별) */
  private readonly keptFair = new Map<number, FairItem[]>();

  /** 방과 진행을 남긴다. 한 차례에 여러 번 바뀌어도 한 번만 쓴다 */
  private persist(): void {
    if (!this.store || this.persistScheduled) return;
    this.persistScheduled = true;
    queueMicrotask(() => {
      this.persistScheduled = false;
      this.writeStore();
    });
  }

  /** 마지막에 묶은 앞 게임의 끝과 그때의 사람들(`packLeft`) */
  private packedLeft: {
    endings: readonly NonNullable<GuestSeat["ending"]>[];
    packed: ReturnType<typeof packEndings>;
  } = { endings: [], packed: null };

  /** `leftBehind`에게 보낼 앞 게임의 끝. 게임 하나만큼 커서, 사람이 그대로면 저장할 때마다 다시 묶지 않는다 */
  private packLeft(): ReturnType<typeof packEndings> {
    const endings = [...this.leftBehind.values()].map((left) => left.ending);
    const last = this.packedLeft.endings;
    if (
      endings.length !== last.length ||
      endings.some((ending, i) => ending !== last[i])
    )
      this.packedLeft = {
        endings,
        packed: packEndings(endings.map((e, i) => ({ ...e, seat: i }))),
      };
    return this.packedLeft.packed;
  }

  private writeStore(): void {
    const store = this.store;
    if (!store || !this.identityJwk) return;
    const gameLog = this.match?.actionLog() ?? [];
    for (const deal of this.dirtyDeals) {
      const kept = this.keptFair.get(deal) ?? [];
      store.saveFair(
        deal,
        kept.map((item) => packRoundLog(item, gameLog)),
      );
    }
    this.dirtyDeals.clear();
    const endings = packEndings(
      [...this.guests].flatMap(([seat, { ending }]) =>
        ending ? [{ seat, ...ending }] : [],
      ),
    );
    const leftEndings = this.packLeft();
    const saved: HostSaved = {
      v: 1,
      game: this.kit.id,
      hostName: this.hostName,
      rules: this.rules,
      ruleName: this.ruleName,
      fair: this.fairOption,
      identity: this.identityJwk,
      hostSecret: this.hostSecret,
      guests: [...this.guests].map(([seat, g]) => ({
        seat,
        token: g.token,
        commit: g.commit,
        secret: g.secret,
        name: this.names.get(seat) ?? "손님",
        ...(g.peerId === null && !g.dropped ? { quit: true as const } : {}),
        ...(g.bankruptBack ? { bankruptBack: true as const } : {}),
      })),
      kickedTokens: [...this.kickedTokens],
      commitments: this.commitments,
      ...(this.gameNo > 1 ? { gameNo: this.gameNo } : {}),
      ...(this.told ? { told: true as const } : {}),
      ...(this.toldGame === this.gameNo
        ? { botNames: [...this.botNamesNow()] }
        : {}),
      ...(this.dealing() ? { dealing: true as const } : {}),
      ...(this.folded ? { folded: this.folded } : {}),
      ...(this.missing ? { missing: this.missing } : {}),
      ...(this.botLevel !== null ? { botLevel: this.botLevel } : {}),
      ...(endings ? { endings } : {}),
      ...(this.leftBehind.size > 0
        ? {
            left: [...this.leftBehind].map(([token, { seat }]) => ({
              token,
              seat,
            })),
          }
        : {}),
      ...(leftEndings ? { leftEndings } : {}),
      ...(this.lostTokens.size > 0 ? { lostTokens: [...this.lostTokens] } : {}),
      botPlan: this.botPlanMixed ? null : botPlanOf(this.kit),
      match:
        this.match && this.seed !== null
          ? {
              seed: this.seed,
              resume: this.match.resumeState() as never,
              audited: this.audited,
              table: this.fair ? (this.fair.snapshot() as never) : null,
              ...(this.claims ? { claims: this.claims.kept() } : {}),
            }
          : null,
    };
    store.save(saved);
  }

  /** 새로고침 전에 남긴 방을 되살린다. 참가자는 토큰으로 같은 자리에 다시 들어온다 */
  private restoreRoom({ saved, fair }: HostRestore): void {
    this.rules = saved.rules as Rules;
    this.ruleName = saved.ruleName;
    this.fairOption = saved.fair;
    this.gameNo = saved.gameNo ?? 1;
    if (saved.told) this.toldGame = this.gameNo;
    this.toldBots = new Map(saved.botNames);
    // 새로고침하는 동안 모두 끊겼다. 바로 다시 시작해도 방금 끊긴 사람처럼 돌아오기를 기다린다.
    const at = this.clock.now();
    for (const g of saved.guests) {
      this.guests.set(g.seat, {
        ...(g.quit ? {} : { dropped: { peerId: "", at } }),
        peerId: null,
        token: g.token,
        commit: g.commit,
        secret: g.secret,
        standInTimer: null,
        bankruptBack: g.bankruptBack === true,
      });
      this.names.set(g.seat, g.name);
    }
    for (const { seat, ...ending } of unpackEndings(saved.endings)) {
      const guest = this.guests.get(seat);
      if (guest) guest.ending = ending as NonNullable<GuestSeat["ending"]>;
    }
    for (const t of saved.kickedTokens) this.kickedTokens.add(t);
    const leftEndings = unpackEndings(saved.leftEndings);
    for (const [i, { token, seat }] of (saved.left ?? []).entries()) {
      const { seat: _, ...ending } = leftEndings[i] ?? {
        // 앞 게임의 끝을 남기지 못했다. 그 게임을 한 사람에게는 새 게임이 먼저 시작됐다고만 알린다.
        seat,
        gameNo: this.gameNo - 1,
        commit: "",
        messages: [],
      };
      this.leftBehind.set(token, {
        seat,
        ending: ending as NonNullable<GuestSeat["ending"]>,
      });
    }
    for (const token of saved.lostTokens ?? []) this.lostTokens.add(token);
    this.commitments = saved.commitments;
    const resumed = saved.match;
    // 시작만 알리고 새로고침했어도 참가자는 앞 화면의 판 번호를 들었다.
    if (saved.told || resumed)
      this.botPlanMixed = savedPlanDiffers(this.kit, saved.botPlan);
    this.folded = saved.folded ?? null;
    this.missing = saved.missing ?? null;
    if (!resumed) {
      // 섞던 중간은 되살릴 수 없다. 예전 화면은 나누는 중이라고 적지 않았지만 오간 메시지가 남아 있다.
      const seeded = this.kit.fairTable?.seeded === true;
      if (saved.dealing || (seeded && saved.told && fair.length > 0)) {
        this.identityJwk = saved.identity;
        this.fold({ why: "reloaded", name: null });
      }
      return;
    }
    this.seed = resumed.seed;
    this.audited = resumed.audited;
    const group = this.fairGroup();
    // 남긴 것은 이 방 게임의 상태·행동이다(같은 게임 방만 되살린다).
    const resume = resumed.resume as ResumeState<State, ActionT>;
    let match: LocalMatch<Rules, State, View, ActionT, Event, Extra>;
    if (group && resumed.table) {
      const fairTable = this.loadedFairTable();
      const fairHost = this.createFairHost(
        fairTable,
        resumed.seed,
        group,
        resumed.table.device,
      );
      match = this.fairMatch(fairHost, resumed.seed, {
        resume,
        // 시드로 판을 정하는 판은 첫 판 패를 다시 나누지 않는다(나누기는 섞기를 새로 시작한다).
        ...(fairTable.seeded
          ? {}
          : { preset: fairHost.host.presetDeal() as Extra }),
      });
      this.match = match;
      const table = this.fair as NonNullable<typeof this.fair>;
      // 오간 메시지를 내 기기에 다시 넣는다(내 섞기를 다시 계산하지 않게).
      for (const item of fair) {
        const { from, message } = unpackRoundLog(item, resume.log);
        this.fpLog.keep(from, message);
        if (REOPENS.has(message.k))
          table.receive(untagFair(message) as never, from, true);
      }
      table.resume(resumed.table as never);
    } else {
      match = new LocalMatch<Rules, State, View, ActionT, Event, Extra>({
        kit: this.kit,
        rules: this.rules,
        seed: resumed.seed,
        humanSeat: 0,
        humanSeats: [0, ...this.guests.keys()],
        ...(this.bot ? { bot: this.bot } : {}),
        clock: this.clock,
        ...(this.pace ? { pace: this.pace } : {}),
        ...(this.runBot ? { runBot: this.runBot } : {}),
        afterStep: () => this.persist(),
        resume,
      });
      this.match = match;
      // 멘탈 포커가 아니면 돌아오지 않는 사람 자리는 전처럼 컴퓨터가 대신 둔다.
      for (const [seat, guest] of this.guests)
        guest.standInTimer = this.clock.after(this.standInDelayMs, () =>
          this.match?.setStandIn(seat, true),
        );
    }
    if (this.audited) {
      // 기록을 공개한 게임에는 청구를 더 받지 않는다(`sendAudit`이 닫은 그대로)
      this.claims?.close();
      this.stopAtEnd(match);
    }
    this.subscribeGuests(match);
    this.watchEnd(match);
    if (resumed.claims) this.claims?.restore(resumed.claims);
    this.watchClaims(match);
    match.resumeParked();
    // 더미를 열거나 판을 끝내는 데 쓴다고 약속하고 열쇠를 받던 걸음이 있으면 그 걸음부터 한다.
    const step = this.fair?.promised;
    const claimsFirst =
      !!step && !match.resumePrepared(step.seat, step.action as ActionT);
    if (!claimsFirst) match.refresh();
    // 발표했지만 기록에 들어가기 전에 새로고침한 청구 묶음을 다시 세운다
    for (const action of resumed.resume.waiting ?? [])
      this.landClaims(action as ActionT);
    if (claimsFirst) match.refresh();
    // 끝난 게임의 기록을 공개하기 전에 새로고침했으면 더 둘 걸음이 없어 여기서 공개한다(기기에 일이 남았으면 `sendAudit`이
    // 기다린다). 공개한 뒤에 돌아온 사람은 놓친 것과 함께 받고, 그 전에 돌아온 사람은 공개할 때 받는다
    this.auditIfOver(match);
    // 멘탈 포커 판에서 돌아오지 않는 사람이 있으면 전처럼 투표로 끝낼 수 있게 한다.
    this.updateVote();
  }

  /**
   * 참가자 자리마다 화면을 보낸다. 화면마다 그 자리 행동이 기록에 몇 개인지(`mine`)를 싣는다.
   * 참가자는 이 수가 늘어야 보낸 행동이 들어갔다고 본다(다른 사람 차례로 온 화면을 내 행동의 결과로 착각하지 않게)
   */
  private subscribeGuests(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): void {
    for (const [seat, guest] of this.guests)
      match.subscribeSeat(seat, (snapshot) => {
        // 한 판 더로 바뀐 앞 대국이 늦게 내는 화면은 보내지 않는다.
        if (this.match !== match) return;
        if (guest.peerId)
          this.send(
            { t: "snapshot", ...snapshot, mine: this.mineOf(match, seat) },
            guest.peerId,
          );
      });
  }

  /**
   * 게임이 끝나면 그 걸음의 화면을 모든 자리에 보낸 뒤에 판 끝 기록을 공개한다. 자리 하나의 화면을 보내다 공개하면 뒤 자리는
   * 마지막 화면보다 기록을 먼저 받아, 다시 계산한 결과가 제 화면과 다르다며 정직한 방장을 의심한다
   */
  private watchEnd(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): void {
    match.onApplied(() => this.auditIfOver(match));
  }

  /** 끝난 게임이면 판 끝 기록을 공개한다 */
  private auditIfOver(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): void {
    if (this.match === match && this.engineOver(match)) void this.sendAudit();
  }

  /** 끝난 게임인가. 암호화방에서 방장 화면은 카드를 열 때까지 미뤄질 수 있어 엔진 상태로 본다 */
  private engineOver(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): boolean {
    return this.kit.isOver(this.kit.viewOf(match.rawState(), match.seat));
  }

  /**
   * 실시간 청구: 걸음마다 방장 엔진 상태의 판을 남긴다. 미룬 화면이 아니라 엔진 상태로 보므로
   * 방장의 판 번호는 어느 참가자 화면보다 늦지 않다(참가자가 발표의 판 번호를 맞춰 보는 기준)
   */
  private watchClaims(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): void {
    const hub = this.claims;
    if (!hub) return;
    const look = () =>
      hub.observe(this.kit.viewOf(match.rawState(), match.seat));
    look();
    match.onApplied(look);
  }

  /** 복기용 기록: 시드와 행동 기록, 멘탈 포커 판이면 판별 실제 패(다 연 판까지) */
  archiveSource(): ArchiveSource | null {
    if (!this.match || this.seed === null) return null;
    return {
      rules: this.rules,
      seed: this.seed,
      log: this.match.actionLog() as KitLoggedAction<unknown>[],
      ...(this.botLevel !== null && !this.botPlanMixed
        ? { botPlan: botPlanOf(this.kit) }
        : {}),
      ...(this.fair
        ? {
            deals: serializeDeals(
              this.fair.deals as ReadonlyMap<
                number,
                { cards: ReadonlyMap<number, string> }
              >,
            ),
          }
        : {}),
    };
  }

  /** 되살린 방이 게임 중인가(화면을 바로 게임으로 옮긴다) */
  get resumed(): boolean {
    return this.match !== null;
  }

  /** 방을 닫았다(`close`). 친구를 기다리던 시작을 그만둔다 */
  private closed = false;

  /** 방을 끝내며 남긴 것을 지운다. 하던 섞기 계산이 뒤늦게 끝나도 다시 남기지 않는다 */
  forget(): void {
    this.store?.clear();
    this.store = null;
  }

  /** 초대 링크에 넣을 방장 공개 열쇠 지문 */
  async fingerprint(): Promise<string> {
    return (await this.identity).fingerprint;
  }

  /** 게임마다 방이 정하는 칸을 채운 규칙(`GameKit.startRules`) */
  private startRules(bankruptBack: boolean): Rules {
    return this.kit.startRules?.(this.rules, { bankruptBack }) ?? this.rules;
  }

  /**
   * 지금 컴퓨터가 맡은 자리의 이름(앉은 사람과 겹치지 않는다). 시작을 알린 뒤에는 그대로다. 참가자는 그때 들은 이름을 게임이
   * 끝날 때까지 쓴다
   */
  private botNamesNow(): Map<number, string> {
    const people = new Map([[0, this.hostName]]);
    for (const seat of this.guests.keys())
      people.set(seat, this.names.get(seat) ?? "손님");
    const told = this.toldGame === this.gameNo;
    const names = roomBotNames(
      this.botNames,
      people,
      this.kit.playerCount(this.rules),
      told ? this.toldBots : undefined,
    );
    if (told) this.toldBots = names;
    return names;
  }

  lobby(): LobbyState {
    const bots = this.botNamesNow();
    const seats: LobbySeat[] = Array.from(
      { length: this.kit.playerCount(this.rules) },
      (_, seat) => {
        if (seat === 0)
          return {
            seat,
            name: this.hostName,
            kind: "host",
            connected: true,
            peerId: this.transport.selfId,
          };
        const guest = this.guests.get(seat);
        // 이 사람의 연결인지 아직 모르면 지문을 알리지 않는다. 증명하면 다시 알린다.
        const print =
          guest?.peerId &&
          !this.links.get(guest.peerId)?.unproven &&
          this.prints.get(guest.peerId)?.print;
        if (guest)
          return {
            seat,
            name: this.names.get(seat) ?? "손님",
            kind: "guest",
            connected: guest.peerId !== null,
            ...(guest.peerId ? { peerId: guest.peerId } : {}),
            ...(print ? { print } : {}),
          };
        return {
          seat,
          name: bots.get(seat) as string,
          kind: "bot",
          connected: true,
        };
      },
    );
    const folded = this.foldedNotice;
    return {
      ...roomPlanField,
      game: this.kit.id,
      // 앞 게임에서 정한 칸을 남기면 예전 화면이 대기실에 들어오지 못한다.
      ruleCode: this.kit.encodeRules(
        this.told ? this.rules : this.startRules(false),
      ),
      ...(this.ruleName ? { ruleName: this.ruleName } : {}),
      ...lobbyBotFields(this.kit, this.botLevel, this.botPlanMixed),
      seats,
      started: this.match !== null,
      ...(this.fairGroup()
        ? { fair: { group: this.fairGroup() as GroupName } }
        : {}),
      ...(this.endVote
        ? {
            endVote: {
              votes: [...this.endVote].map(([seat, end]) => ({ seat, end })),
            },
          }
        : {}),
      ...(this.gameNo > 1 ? { gameNo: this.gameNo } : {}),
      ...(folded ? { folded: withoutName(folded) } : {}),
    };
  }

  /**
   * 멘탈 포커 진행이 쓰는 내보내기. 만든 때의 게임 번호를 기억해, 한 판 더 뒤 앞 게임 진행이 늦게 보내는 것
   * (뒤따라 계산한 섞기 증명, 시간 제한 알림)은 버린다. 보내는 메시지에는 게임 꼬리표를 붙인다
   */
  private fairOut(): {
    live: () => boolean;
    broadcast: (message: FairMessage) => void;
    incident: (incident: Incident) => void;
  } {
    const gen = this.gameNo;
    const live = () => gen === this.gameNo;
    return {
      live,
      broadcast: (message) => {
        if (!live()) return;
        const tagged = tagFair(message, gen);
        this.fpLog.keep(0, tagged);
        this.send(tagged);
      },
      incident: (incident) => {
        if (live()) this.raiseIncident(incident);
      },
    };
  }

  /** 지금 게임이 끝났는가(한 판 더를 누를 수 있다) */
  isOver(): boolean {
    return this.match !== null && this.kit.isOver(this.match.current());
  }

  /**
   * 한 판 더: 같은 방(같은 연결·같은 사람)·같은 규칙으로 새 게임을 시작한다(2026-11-24 사용자 결정).
   *
   * 공정성은 처음 게임과 똑같이 처음부터 새로 한다. 앞 게임 판 끝 기록을 먼저 공개하고(`sendAudit`, 같은 연결로
   * 차례대로 가니 참가자는 이 알림보다 먼저 받는다), 방장 비밀 값을 새로 뽑고, 참가자는 자기 검증을 마친 뒤
   * 새 비밀 값의 약속을 낸다. 그 약속을 모아 처음 시작과 같은 길(`start`: 약속 알림 → 비밀 값 공개 → 시드,
   * 암호화방은 새 기기 열쇠로 함께 섞기)로 간다. 앞 게임의 열쇠·씨앗·멘탈 포커 메시지는 하나도 넘기지 않는다.
   *
   * 나간 사람 자리는 대기실 규칙대로 비운다(컴퓨터가 앉는다). 끝나지 않은 게임이면 null
   */
  async rematch(): Promise<LocalMatch<
    Rules,
    State,
    View,
    ActionT,
    Event,
    Extra
  > | null> {
    if (this.rematching) return this.rematching;
    // 한 판 더를 나누다 접었거나 멈췄으면 앞 게임은 이미 치웠다. 그대로 다시 시작한다.
    const retry =
      this.stalled() || (this.match === null && this.folded !== null);
    if (!retry && !this.isOver()) return null;
    const task = retry ? this.start() : this.beginRematch();
    this.rematching = task;
    try {
      return await task;
    } finally {
      this.rematching = null;
    }
  }

  private async beginRematch(): Promise<
    LocalMatch<Rules, State, View, ActionT, Event, Extra>
  > {
    // 앞 게임 판 끝 기록을 다 공개한 뒤에만 지운다(참가자에게 닿기 전에 상태를 지우지 않는다).
    await this.sendAudit();
    await this.keysSent();
    this.stopIfClosed();
    const friends = this.friends();
    // 준비하는 사이 끊긴 사람은 앞 게임의 끝을 받지 못했을 수 있다. 지우기 전에 자리마다 챙겨 둔다.
    for (const [seat, guest] of this.guests)
      guest.ending = {
        gameNo: this.gameNo,
        commit: guest.commit,
        messages: this.missedBy(seat, guest) as never,
      };
    this.preparing = true;
    this.endedAt = this.match?.actionLog().length ?? null;
    this.clearGame();
    // 스스로 나간 사람 자리는 비운다(대기실에서 나간 것과 같다). 끊긴 사람 자리는 새 약속을 모을 때까지 둔다.
    for (const [seat, guest] of [...this.guests])
      if (guest.peerId === null && !guest.dropped)
        this.leaveBehind(seat, guest);
    this.hostCommit = await commit(this.hostSecret);
    // 앞 게임 진행과 멘탈 포커 메시지를 남긴 것도 지우고 방만 다시 남긴다.
    this.store?.clear();
    this.send({ t: "rematch", gameNo: this.gameNo });
    this.broadcastLobby();
    this.callBack();
    await this.waitForCommits();
    this.stopIfClosed();
    this.heard.clear();
    try {
      this.stopWithout(friends);
    } catch (stopped) {
      this.preparing = false;
      throw stopped;
    }
    this.dropUncommitted();
    return this.start();
  }

  /** 앞 게임의 것을 모두 지우고 게임 번호를 올린다. 비밀 값과 약속도 방장부터 새로 정한다 */
  private clearGame(): void {
    this.stopReport = null;
    this.match?.dispose();
    this.match = null;
    this.fair = null;
    this.fairHost = null;
    this.seed = null;
    this.botPlanMixed = false;
    this.audited = false;
    this.auditing = null;
    this.claimsLanding = null;
    this.fpLog.clear();
    this.readyDeals.clear();
    this.keptFair.clear();
    this.dirtyDeals.clear();
    this.closeVote();
    this.claims?.reopen();
    this.gameNo += 1;
    for (const guest of this.guests.values()) {
      guest.standInTimer?.();
      guest.standInTimer = null;
      guest.commit = "";
      delete guest.backAt;
      guest.secret = null;
    }
    for (const cancel of this.checks.values()) cancel?.();
    this.checks.clear();
    this.commitments = [];
    this.revealed = null;
    this.hostSecret = this.newGameSecret(this.gameNo);
    this.hostCommit = null;
  }

  /** 바로 앞 게임을 시작하지 못한 까닭. 다시 시작을 알리면 지운다. 있으면 멈춘 상태다 */
  private folded: FoldedNotice | null = null;
  /** 친구가 빠져 멈췄으면 그 친구들 */
  private missing: Missing | null = null;
  /** 첫 판을 기다리는 `begin`을 멈춘다 */
  private stopDealing: ((why: Error) => void) | null = null;

  /**
   * 대기실과 결과 화면에 보일, 게임을 시작하지 못한 까닭. 멈춘 뒤 빠진 친구를 내보냈으면 남은 친구만 말하고, 빠진 친구가
   * 돌아왔거나 말할 친구가 없으면 null
   */
  get foldedNotice(): FoldedNotice | null {
    if (!this.folded || !this.missing) return this.folded;
    const { friends, alone } = this.missing;
    if (alone && this.ready()) return null;
    if (friends.some((friend) => this.cameBack(friend))) return null;
    const [first, ...others] = friends.filter(
      ({ why, token }) => why === "kicked" || !this.kickedTokens.has(token),
    );
    return first ? noticeOf([first, ...others]) : null;
  }

  /** 빠졌던 친구가 다시 이어졌다. 이어진 채 늦었던 친구는 새 약속을 내야 한다 */
  private cameBack({ why, token }: MissingFriend): boolean {
    return [...this.guests.values()].some(
      (g) =>
        g.token === token &&
        g.peerId !== null &&
        (why !== "late" || g.commit !== ""),
    );
  }

  /** 지금 시작하면 함께할 친구가 있다: 이어져 있고 새 약속을 냈다 */
  private ready(): boolean {
    return [...this.guests].some(
      ([seat, g]) =>
        g.commit !== "" && g.peerId !== null && !this.comers.has(seat),
    );
  }

  /**
   * 첫 판을 나누는 동안 방장이 기다리는 자리. 비밀 값을 낸 친구가 없어 기다리는 중이면 모든 친구다. 섞는 중이면 섞을
   * 차례인 사람, 다 섞었으면 나눠 준 카드를 아직 다 열어 주지 않은 사람이다. 모두 열어 줬으면, 판을 나눠 받았다고 알리는
   * 게임(화투 셋)에서 아직 알리지 않은 사람이다
   */
  get dealingWaitsFor(): number[] {
    if (this.silence) return [...this.guests.keys()];
    if (!this.dealing() || !this.fair) return [];
    const { device } = this.fair;
    const deal = device.lastStarted;
    const shuffling = device.shufflingAt(deal);
    if (shuffling !== null)
      return this.guests.has(shuffling) ? [shuffling] : [];
    const owing = device.owingDealt(deal);
    if (owing.length > 0) return owing.filter((seat) => this.guests.has(seat));
    if (!this.fairHost?.ready) return [];
    return [...this.guests.keys()].filter(
      (seat) => this.readyDeals.get(seat) !== deal,
    );
  }

  /** 시작을 알렸는데 답한 친구가 없으면, 기다리는 친구들(`waitingText`). 아니면 null */
  get silentFriends(): WaitedFriend[] | null {
    if (!this.silence || this.guests.size === 0) return null;
    return [...this.guests].map(([seat, guest]) => ({
      name: this.names.get(seat) ?? "손님",
      connected: guest.peerId !== null,
    }));
  }

  /**
   * 방장이 친구를 내보내면 기다리지 않아도 되는 때. `dealing`은 시작을 알리고 비밀 값을 모으거나 첫 판을 함께 나누는
   * 동안이고, `stopped`는 친구가 빠져 시작하지 못한 뒤다
   */
  get waitingOn(): "dealing" | "stopped" | null {
    if (this.match) return null;
    if (this.folded) return "stopped";
    return this.told && (this.preparing || this.dealing()) ? "dealing" : null;
  }

  /** 시드를 공개하고 첫 판을 나누는 중이다. 함께 섞는 사람이 정해져 한 명이라도 빠지면 끝나지 않는다 */
  private dealing(): boolean {
    return this.fair !== null && this.match === null;
  }

  /** 첫 판을 나누다 문제를 찾아 멈췄다. 그 까닭은 이미 알렸고, 다시 시작하면 이 게임을 접는다 */
  private stalled(): boolean {
    return this.dealing() && !this.preparing;
  }

  /**
   * 첫 판을 나누다 게임을 접고 대기실로 돌아간다. 공개한 비밀 값은 다시 쓰지 않고, 게임 번호를 올려 모두 새 약속부터 한다.
   * `missing`은 빠진 사람이다
   */
  private fold(notice: FoldedNotice, missing: Missing | null = null): void {
    const folded = withoutName(notice);
    for (const guest of this.guests.values())
      guest.ending = {
        gameNo: this.gameNo,
        commit: guest.commit,
        messages: [],
        folded,
      };
    this.clearGame();
    this.folded = notice;
    this.missing = missing;
    this.heard.clear();
    this.store?.clear();
    const left = missing?.friends.filter((friend) => friend.why === "left");
    for (const [seat, guest] of [...this.guests])
      if (
        guest.peerId
          ? !guest.folds
          : left?.some(({ token }) => token === guest.token)
      )
        // 예전 화면은 접은 게임을 몰라 끝을 숨긴 것으로 본다. 새로고침하면 새 화면으로 다시 앉는다.
        this.leaveBehind(seat, guest);
    this.send({ t: "rematch", gameNo: this.gameNo, folded });
    this.broadcastLobby();
    this.callBack();
    this.stopDealing?.(new FoldedStart(notice));
  }

  /**
   * 이 판의 문제를 누가 만들었는지 확인하는 중인 기기(자리)와 그만 기다리게 하는 함수. 마친 기기는 null로 남겨, 한 게임에
   * 한 번만 기다린다
   */
  private readonly checks = new Map<number, (() => void) | null>();
  /** 확인이 모두 끝나면 할 일 */
  private readonly afterChecks: (() => void)[] = [];

  private checking(): boolean {
    return [...this.checks.values()].some((cancel) => cancel !== null);
  }

  /** `seat`의 기기가 확인을 시작했거나(`pending`) 마쳤다 */
  private noteCheck(seat: number, pending: boolean): void {
    if (pending) {
      if (this.checks.has(seat) || !this.dealing()) return;
      const done = () => this.noteCheck(seat, false);
      this.checks.set(seat, this.clock.after(CHECK_WAIT_MS, done));
      return;
    }
    const cancel = this.checks.get(seat);
    if (!cancel) return;
    cancel();
    this.checks.set(seat, null);
    if (!this.checking()) for (const next of this.afterChecks.splice(0)) next();
  }

  /** 친구가 빠져 접는다. 누가 했는지 확인하는 기기가 있으면 마친 뒤에 접는다 */
  private foldWithout(...friends: Missing["friends"]): void {
    const fold = () => this.fold(noticeOf(friends), { friends, alone: false });
    if (!this.checking()) fold();
    else
      this.afterChecks.push(() => {
        if (this.dealing()) fold();
      });
  }

  private friendAt(seat: number, { token }: GuestSeat): Friend {
    return { seat, name: this.names.get(seat) ?? "손님", token };
  }

  /** 첫 판을 나누는 동안 끊긴 사람을 끝내기 투표를 열 때까지만큼 기다린다. 그때까지 돌아오지 않으면 접는다 */
  private foldLater(seat: number, guest: GuestSeat): void {
    guest.standInTimer?.();
    guest.standInTimer = this.clock.after(this.voteDelayMs, () => {
      if (!this.dealing()) return;
      const lost = (at: number, g: GuestSeat): MissingFriend => ({
        ...this.friendAt(at, g),
        why: "lost",
      });
      // 모두 끊겼으면 한 명만 말하지 않는다
      const all = [...this.guests.values()].every((g) => g.peerId === null);
      const others = all ? [...this.guests].filter(([at]) => at !== seat) : [];
      this.foldWithout(
        lost(seat, guest),
        ...others.map(([at, g]) => lost(at, g)),
      );
    });
  }

  /**
   * 첫 판이 나뉘기를 기다린다. 그사이 게임을 접으면 `FoldedStart`를, 문제를 찾아 멈추면 `DEAL_STOPPED`를 던진다. 끊기거나
   * 늦는 사람은 시간을 재지 않고 기다린다
   */
  private async dealt(dealing: Promise<Extra | null>): Promise<Extra | null> {
    const game = this.gameNo;
    for (const [seat, guest] of this.guests)
      if (guest.peerId === null) this.foldLater(seat, guest);
    this.persist();
    const stopped = new Promise<never>((_, reject) => {
      this.stopDealing = reject;
    });
    try {
      const preset = await Promise.race([dealing, stopped]);
      // 접었거나 문제를 찾았다. 누군지 확인하는 중이면 마칠 때까지 기다린다. 알린 문제 없이 패가 없으면 멈춘 것으로 끝낸다.
      if (this.gameNo !== game || (!preset && this.stopReport)) await stopped;
      // 이제 대국이 있다. 끊긴 사람은 끝내기 투표가 맡는다.
      for (const guest of this.guests.values()) {
        guest.standInTimer?.();
        guest.standInTimer = null;
      }
      return preset;
    } finally {
      this.stopDealing = null;
    }
  }

  /** 앉아 있는 친구. 아직 환영을 마치지 못한 사람은 빼고, 그 뒤 방장이 내보냈는지는 토큰으로 안다 */
  private friends(): Friend[] {
    return [...this.guests]
      .filter(([seat]) => !this.comers.has(seat))
      .map(([seat, guest]) => this.friendAt(seat, guest));
  }

  private whyMissing({ seat, token }: Friend): MissingFriend["why"] {
    if (this.kickedTokens.has(token)) return "kicked";
    const guest = this.guests.get(seat);
    if (guest?.token !== token) return "left";
    return guest.peerId === null ? "lost" : "late";
  }

  /**
   * 함께 시작하려던 친구가 모두 빠졌을 때, 그 친구들과 까닭. 방장이 내보낸 친구는 다른 친구가 있으면 뺀다. 처음부터 친구가
   * 없었으면 null
   */
  private missingOf(friends: readonly Friend[]): Missing | null {
    const all = friends.map((f) => ({ ...f, why: this.whyMissing(f) }));
    const others = all.filter((f) => f.why !== "kicked");
    const [first, ...rest] = others.length > 0 ? others : all;
    return first ? { friends: [first, ...rest], alone: true } : null;
  }

  /**
   * 함께 시작하려던 친구가 모두 빠졌으면 컴퓨터하고만 시작하지 않고 까닭을 보이고 멈춘다. 끊긴 사람의 자리는 둔다. 돌아오면
   * 다시 시작할 수 있고, 내보낸 뒤 다시 시작하면 컴퓨터하고만 한다
   */
  private stopWithout(friends: readonly Friend[]): void {
    const missing = this.ready() ? null : this.missingOf(friends);
    if (!missing) return;
    const notice = noticeOf(missing.friends);
    this.folded = notice;
    this.missing = missing;
    this.persist();
    this.broadcastLobby();
    throw new FoldedStart(notice);
  }

  /**
   * 시작을 알린 뒤 첫 판을 나누기 전에 친구가 모두 나갔거나 방장이 모두 내보냈으면 이미 알린 게임을 접는다. 끊긴 친구는
   * `waitForReveals`가 기다린다
   */
  private foldAlone(friends: readonly Friend[]): void {
    if (this.guests.size > 0) return;
    const missing = this.missingOf(friends);
    if (!missing) return;
    const notice = noticeOf(missing.friends);
    this.fold(notice, missing);
    throw new FoldedStart(notice);
  }

  /**
   * 새 약속을 시간 안에 내지 못한 사람은 이어져 있어도 자리를 비운다. 아직 앞 게임에 있는 사람을 앉힌 채 시작하면 그
   * 사람은 제 약속이 빠진 것을 보고 정직한 방장을 의심하고, 암호화방은 그 기기 없이 카드를 열 수 없다
   */
  private dropUncommitted(): void {
    for (const [seat, guest] of [...this.guests])
      if (guest.commit === "") this.leaveBehind(seat, guest);
  }

  /** 새 약속을 받았다: 앞 게임의 끝을 받아 검증을 마쳤다는 뜻이라 챙겨 둔 것을 지운다 */
  private recommitted(guest: GuestSeat, hash: string): void {
    guest.commit = hash;
    this.silent.delete(guest.token);
    delete guest.ending;
    this.persist();
    // 준비되지 않아 멈췄던 까닭을 내린다
    if (this.missing) this.broadcastLobby();
  }

  /**
   * 새 게임에 함께하지 못했거나 한 판 더를 준비하는 사이 내보낸 사람(자리 토큰마다). 앞 게임의 끝을 아직 받지 못했을 수
   * 있어 챙겨 두었다가, 약속이 앞 게임 것인 채 돌아오면 보내고 새 게임이 먼저 시작됐거나 내보냈다고 알린다. 다 보냈어도
   * 닿았는지는 몰라 비우지 않는다
   */
  private readonly leftBehind = new Map<
    string,
    {
      seat: number;
      ending: NonNullable<GuestSeat["ending"]>;
      /** 마지막으로 알린 연결. 방을 닫을 때 이 사람에게도 알린다 */
      peerId?: string;
    }
  >();

  /** 확인할 앞 게임 없이 자리를 잃은 사람의 자리 토큰. 돌아오면 다음 게임에 부를 사람인지 이것으로 안다 */
  private readonly lostTokens = new Set<string>();

  private leaveBehind(seat: number, guest: GuestSeat): void {
    this.vacate(seat);
    if (!guest.ending) {
      this.lostTokens.add(guest.token);
      if (guest.peerId) this.sayFull(guest.peerId);
      return;
    }
    this.leftBehind.set(guest.token, { seat, ending: guest.ending });
    // 이어져 있으면 줄에 선 앞 게임의 끝 뒤에 붙인다.
    if (guest.peerId) this.sayStartedWithout(guest.peerId, guest.token);
  }

  private sayStartedWithout(peerId: string, token: string): void {
    const left = this.leftBehind.get(token);
    if (!left) return;
    left.peerId = peerId;
    this.sayFull(peerId);
  }

  /** 이 연결에 지금까지 부른 것을 다 보내면 부른다. 도중에 끊기면 부르지 않는다 */
  private onceSent(peerId: string, handler: () => void): void {
    if (this.transport.onceSent) this.transport.onceSent(peerId, handler);
    else handler();
  }

  /** 끊긴 지 새 약속을 기다리는 시간이 지나지 않았다(스스로 나간 사람은 아니다) */
  private justDropped({ dropped }: GuestSeat): boolean {
    return (
      dropped !== undefined &&
      this.clock.now() - dropped.at <= this.recommitTimeoutMs
    );
  }

  /** 시작하는 중(약속을 모으고 첫 판을 나눌 때까지). 그사이 끊긴 사람의 자리를 비우지 않는다 */
  private preparing = false;

  /** 한 판 더: 참가자가 모두 새 약속을 낼 때까지(상한 `recommitTimeoutMs`) 기다린다. 그사이 끊긴 사람도 기다린다 */
  private waitForCommits(): Promise<void> {
    return new Promise((resolve) => {
      const started = this.clock.now();
      const check = () => {
        const guests = [...this.guests.values()];
        const brief = this.clock.now() - this.calledAt <= SILENT_WAIT_MS;
        const waits = (token: string | undefined) =>
          brief || token === undefined || !this.silent.has(token);
        const coming = (g: GuestSeat) =>
          (g.commit !== "" || waits(g.token)) &&
          (g.peerId === null ? this.justDropped(g) : g.commit === "");
        // 약속을 내고 끊긴 사람은 다른 친구가 준비됐으면 더 기다리지 않는다
        const all =
          ![...this.called.keys()].some((id) =>
            waits(this.returners.get(id)),
          ) &&
          !guests.some((g) => coming(g) && (g.commit === "" || !this.ready()));
        if (
          this.closed ||
          all ||
          this.clock.now() - started > this.recommitTimeoutMs
        ) {
          for (const peerId of this.called.keys()) this.fellSilent(peerId);
          this.called.clear();
          for (const guest of guests)
            if (guest.backAt !== undefined && guest.commit === "")
              this.silent.add(guest.token);
          resolve();
        } else setTimeout(check, 20);
      };
      check();
    });
  }

  /** 이 방이 멘탈 포커로 하는가(방장이 켰을 때) */
  private fairGroup(): GroupName | null {
    if (!this.fairOption) return null;
    const count = this.kit.playerCount(this.rules);
    return count >= 2 ? this.fairOption.group : null;
  }

  /** 방장 자기 행동이 준비하다 거절됐다(멘탈 포커는 비동기라 내기 뒤에 알게 된다) */
  onOwnError(listener: (error: string) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  /** 대기실에서 멘탈 포커를 켜고 끈다 */
  setFair(fair: { group: GroupName } | null): void {
    if (this.told) return;
    this.fairOption = fair;
    this.broadcastLobby();
  }

  /** 연결이 끊긴 사람을 더 기다리지 않고 게임을 끝낸다(멘탈 포커는 컴퓨터가 대신할 수 없다) */
  abandon(): void {
    if (!this.match) return;
    this.match.end();
    this.closeVote();
    this.broadcastLobby();
  }

  /** 방장의 표. 방장이 끝내기를 고르면 바로 끝낸다 */
  vote(end: boolean): void {
    this.castVote(0, end);
  }

  /** 끝내기 투표에 표를 낼 수 있는 자리: 연결된 사람(방장과 참가자) */
  private voters(): number[] {
    const seats = [0];
    for (const [seat, guest] of this.guests)
      if (!isAway(guest) && !this.links.get(guest.peerId ?? "")?.unproven)
        seats.push(seat);
    return seats;
  }

  /**
   * 멘탈 포커 판에서 끊긴 사람이 있으면 정한 시간 기다렸다가 끝내기 투표를 연다. 모두 돌아오면 닫는다.
   * 그 사람 열쇠 없이는 그 사람 카드를 열 수 없어 컴퓨터가 대신 둘 수 없다(docs/13 4절).
   */
  private updateVote(): void {
    const waiting =
      this.fair !== null &&
      this.match !== null &&
      !this.kit.isOver(this.match.current()) &&
      [...this.guests.values()].some(isAway);
    if (!waiting) {
      this.closeVote();
      return;
    }
    if (this.endVote || this.voteTimer) return;
    this.voteTimer = this.clock.after(this.voteDelayMs, () => {
      this.voteTimer = null;
      if (![...this.guests.values()].some(isAway)) return;
      this.endVote = new Map();
      this.broadcastLobby();
    });
  }

  private closeVote(): void {
    this.voteTimer?.();
    this.voteTimer = null;
    this.endVote = null;
  }

  /** 남은 사람의 과반이 끝내기를 고르거나 방장이 끝내기를 고르면 게임을 끝낸다 */
  private castVote(seat: number, end: boolean): void {
    const votes = this.endVote;
    if (!votes || !this.voters().includes(seat)) return;
    votes.set(seat, end);
    const voters = this.voters();
    const ends = voters.filter((s) => votes.get(s) === true).length;
    if ((seat === 0 && end) || ends * 2 > voters.length) {
      const names = voters
        .filter((s) => votes.get(s) === true)
        .map((s) => (s === 0 ? this.hostName : (this.names.get(s) ?? "손님")));
      this.relayChat(
        -1,
        "투표",
        `${names.join(", ")}님이 끝내기를 골라 게임을 끝내요.`,
      );
      this.abandon();
      return;
    }
    this.broadcastLobby();
  }

  /** 부정 알림(내 기기가 찾은 것과 다른 사람이 알린 것) */
  onIncident(listener: (notice: IncidentNotice) => void): () => void {
    this.incidentListeners.add(listener);
    return () => this.incidentListeners.delete(listener);
  }

  /** 내 기기가 부정을 찾았다: 판을 멈추고 모두에게 알린다 */
  private raiseIncident(incident: Incident): void {
    this.match?.halt(incident.reason);
    const report: IncidentReport = {
      t: "incident",
      gameNo: this.gameNo,
      reporter: 0,
      seat: incident.seat,
      reason: incident.reason,
      ...(incident.pending ? { pending: true } : {}),
    };
    this.stopReport = report;
    this.send(report);
    for (const l of this.incidentListeners)
      l({
        reporter: 0,
        seat: incident.seat,
        reason: incident.reason,
        own: true,
        halted: true,
        ...(incident.pending ? { pending: true } : {}),
      });
    this.noteCheck(0, incident.pending === true);
    // 첫 판은 더 나뉘지 않는다. 기다리지 않고 멈춰야 다시 시작할 수 있다. 접으려고 다른 기기의 확인을 기다리는 중이면
    // 접을 때 멈춘다.
    if (!incident.pending && this.afterChecks.length === 0)
      this.stopDealing?.(new Error(DEAL_STOPPED));
  }

  onLobby(listener: (lobby: LobbyState) => void): () => void {
    this.lobbyListeners.add(listener);
    listener(this.lobby());
    return () => this.lobbyListeners.delete(listener);
  }

  /** 대기실에서 규칙을 바꾼다. `name`은 내 규칙 이름(참가자 화면에 보인다) */
  setRules(rules: Rules, name?: string): void {
    if (this.told) return;
    this.rules = rules;
    this.ruleName = name?.trim() || null;
    // 인원이 줄면 넘치는 자리의 참가자는 내보낸다.
    for (const seat of [...this.guests.keys()]) {
      if (seat >= this.kit.playerCount(rules)) {
        // 아직 환영하지 못한 사람에게는 `answerJoin`이 서명해 답한다.
        const guest = this.guests.get(seat);
        if (guest && !this.comers.has(seat)) this.leaveBehind(seat, guest);
        else this.vacate(seat);
      }
    }
    this.broadcastLobby();
  }

  onChat(listener: (message: ChatMessage) => void): () => void {
    this.chatListeners.add(listener);
    return () => this.chatListeners.delete(listener);
  }

  /** 참가자의 검증 결과 알림 */
  onReport(listener: (report: AuditReport) => void): () => void {
    this.reportListeners.add(listener);
    return () => this.reportListeners.delete(listener);
  }

  /** 방장이 말한다 */
  chat(text: string): void {
    this.relayChat(0, this.hostName, text);
  }

  /** 받은 말을 다듬어 모두에게 보낸다. 0.5초 안에 다시 말하면 버린다 */
  private relayChat(seat: number, name: string, text: string): void {
    const trimmed = text.trim().slice(0, CHAT_MAX_LENGTH);
    if (!trimmed) return;
    const now = this.clock.now();
    const last = this.lastChat.get(seat);
    if (last !== undefined && now - last < 500) return;
    this.lastChat.set(seat, now);
    const message: ChatMessage = { id: randomId(8), seat, name, text: trimmed };
    this.send({ t: "chat", message });
    for (const l of this.chatListeners) l(message);
  }

  /** 대기실에서 참가자를 내보낸다. 시작한 뒤에는 할 수 없다 */
  kick(seat: number): void {
    if (this.match) return;
    const guest = this.guests.get(seat);
    if (!guest) return;
    this.kickedTokens.add(guest.token);
    if (guest.peerId) {
      this.kickedPeers.add(guest.peerId);
      // 아직 환영하지 못한 사람에게는 `answerJoin`이 서명해 답한다.
      if (!this.comers.has(seat)) this.send({ t: "kicked" }, guest.peerId);
    }
    // 접은 게임은 받을 끝이 없다
    if (guest.ending && !guest.ending.folded)
      this.leftBehind.set(guest.token, { seat, ending: guest.ending });
    const friend = this.friendAt(seat, guest);
    this.vacate(seat);
    this.noteCheck(seat, false);
    if (this.dealing()) this.foldWithout({ ...friend, why: "kicked" });
    this.broadcastLobby();
  }

  /** 대기실을 닫고 게임을 시작한다. 참가자의 비밀 값을 모아 시드를 만든다 */
  async start(): Promise<
    LocalMatch<Rules, State, View, ActionT, Event, Extra>
  > {
    if (this.match) return this.match;
    const stalled = this.stalled();
    this.preparing = true;
    try {
      if (stalled) {
        if (this.checking())
          await new Promise<void>((done) => this.afterChecks.push(done));
        // 기다리는 사이 한 명이 빠져 이미 접었을 수 있다
        if (this.dealing()) this.fold({ why: "halted", name: null });
        // 기다리는 사이 친구가 모두 나갔으면 컴퓨터하고만 시작하지 않고 대기실에 까닭을 보인다. 잠깐 끊긴 친구는 새 약속을
        // 기다리는 동안 돌아올 수 있다
        if (this.guests.size === 0 && this.folded)
          throw new FoldedStart(this.folded);
      }
      return await this.begin();
    } finally {
      this.preparing = false;
    }
  }

  /**
   * 새로 앉은 사람을 환영하는 중이면 마칠 때까지 기다린다. 환영은 서명을 거쳐 나가므로, 그사이 시작을 알리면 그 사람은
   * 시작을 듣지 못하고 다른 참가자는 그 자리를 빈자리로 안다. `SEAT_WAIT_MS`가 지나면 그 사람은 앉히지 않는다
   */
  private async seatComers(): Promise<void> {
    if (this.comers.size === 0) return;
    await new Promise<void>((resolve) => {
      const started = this.clock.now();
      const check = () => {
        const waited = this.clock.now() - started;
        if (this.closed || this.comers.size === 0 || waited > SEAT_WAIT_MS)
          resolve();
        else setTimeout(check, 20);
      };
      check();
    });
    this.dropComers();
  }

  private dropComers(): void {
    for (const seat of this.comers) this.vacate(seat);
    this.comers.clear();
  }

  private async begin(): Promise<
    LocalMatch<Rules, State, View, ActionT, Event, Extra>
  > {
    const hostCommit = this.hostCommit ?? (await commit(this.hostSecret));
    this.hostCommit = hostCommit;
    const friends = this.friends();
    await this.seatComers();
    // 한 판 더를 준비하다 새로고침한 방의 사람이나 앞 게임에 있다가 새로 앉은 사람은 아직 새 약속을 내지 않았을 수 있다.
    // 기다리는 것은 한 번이다. 그 뒤에도 환영이나 약속을 마치지 못한 사람은 앉히지 않고 시작한다.
    const guests = [...this.guests.values()];
    if (guests.some((g) => g.commit === "" || !this.ready())) {
      await this.waitForCommits();
      await this.seatComers();
    }
    this.stopIfClosed();
    this.stopWithout(friends);
    this.dropComers();
    this.dropUncommitted();
    this.commitments = [
      { seat: 0, hash: hostCommit },
      ...[...this.guests.entries()].map(([seat, g]) => ({
        seat,
        hash: g.commit,
      })),
    ];
    // 시작을 들은 규칙으로 끝까지 가므로 앉을 사람이 정해진 지금 정한다. 뒤에는 줄어들 뿐이다. 이미 알린 게임을 다시
    // 시작하는 것이면 알린 규칙 그대로 한다(참가자는 처음 들은 규칙으로 확인한다).
    if (!this.told)
      this.rules = this.startRules(
        this.fairGroup() !== null &&
          [...this.guests.values()].every((guest) => guest.bankruptBack),
      );
    if (this.toldGame !== this.gameNo) this.toldBots = new Map();
    this.toldGame = this.gameNo;
    this.folded = null;
    this.missing = null;
    // 참가자는 시작을 들은 때의 대기실 소식을 끝까지 기억한다. 자리를 비우고 아직 알리지 않았을 수 있어 먼저 알린다.
    this.broadcastLobby();
    this.send({ t: "started", commitments: this.commitments });

    await this.waitForReveals();
    this.stopIfClosed();
    this.foldAlone(friends);
    // 시드에 값이 들지 않은 사람은 이어진 것으로 보여도 앉힌 채 시작하지 않는다. 자기 값이 빠진 것을 보고 방장을 의심한다.
    const silent = [...this.guests].filter(([, g]) => g.secret === null);
    for (const [seat, guest] of silent) this.leaveBehind(seat, guest);
    // 비운 자리는 시드보다 먼저 알린다. 남은 사람이 그 자리의 섞기를 기다리지 않게.
    if (silent.length > 0) this.broadcastLobby();
    const seed = await this.agreeSeed();
    this.stopIfClosed();
    // 시드를 만드는 사이에도 내보냈거나 나갔을 수 있다. 아직 시드를 알리지 않았다.
    this.foldAlone(friends);
    this.seed = seed;
    const group = this.fairGroup();
    const sendSeed = () =>
      this.send({
        t: "seed",
        reveals: this.reveals(),
        commitments: this.commitments,
      });
    let match: LocalMatch<Rules, State, View, ActionT, Event, Extra>;
    if (group) {
      const fairTable = this.loadedFairTable();
      // 판을 시드로 정하는 판(화투 셋·원카드)은 시드를 먼저 공개해 모두 첫 판 섞기에 끼게 하고, 첫 판을 함께 섞고
      // 나눈 뒤(바닥이 열리고 모두 준비되면) 그 패로 대국을 만든다.
      if (fairTable.seeded) sendSeed();
      const fair = this.createFairHost(fairTable, this.seed, group);
      const dealt = fair.host.presetDeal();
      const preset = dealt instanceof Promise ? await this.dealt(dealt) : dealt;
      this.stopIfClosed();
      if (!preset) throw new Error(DEAL_STOPPED);
      match = this.fairMatch(fair, this.seed, { preset });
      this.match = match;
      // 그 밖(마이티·하트)은 시드가 덱을 정하지 않으므로 대국을 만든 뒤 공개한다(참가자가 판마다 진행을 다시 계산한다).
      if (!fairTable.seeded) sendSeed();
      fair.host.begin(match.created);
    } else {
      match = new LocalMatch<Rules, State, View, ActionT, Event, Extra>({
        kit: this.kit,
        rules: this.rules,
        seed: this.seed,
        humanSeat: 0,
        humanSeats: [0, ...this.guests.keys()],
        ...(this.bot ? { bot: this.bot } : {}),
        clock: this.clock,
        ...(this.pace ? { pace: this.pace } : {}),
        ...(this.runBot ? { runBot: this.runBot } : {}),
        afterStep: () => this.persist(),
      });
      this.match = match;
    }
    const startEvents = this.kit.startEvents(match.viewFor(0));
    this.subscribeGuests(match);
    this.watchEnd(match);
    this.watchClaims(match);
    // 시작하는 사이 끊겨 아직 돌아오지 않은 사람
    if (!this.fair)
      for (const [seat, guest] of this.guests)
        if (guest.peerId === null) this.standInLater(seat, guest);
    this.updateVote();
    for (const [seat, guest] of this.guests) {
      if (guest.peerId)
        this.send(
          {
            t: "snapshot",
            view: match.viewFor(seat),
            events: startEvents,
            mine: this.mineOf(match, seat),
          },
          guest.peerId,
        );
    }
    // 첫 판이 바로 끝나 게임도 끝났으면(화투 한 판짜리 총통) 뒤따르는 걸음이 없다. 첫 화면을 모두 보냈으니 여기서 공개한다.
    this.auditIfOver(match);
    this.broadcastLobby();
    this.persist();
    return match;
  }

  /**
   * 받은 비밀 값으로 시드를 만든다. 값을 내지 않은 참가자의 약속은 뺀다. 계산하는 사이 값을 낸 사람이 나갔으면 아직 아무
   * 값도 공개하지 않았으니 남은 사람끼리 다시 만든다. 그래야 함께 섞는 사람이 모두에게 같다
   */
  private async agreeSeed(): Promise<number> {
    for (;;) {
      this.commitments = this.commitments.filter(
        (c) => c.seat === 0 || this.guests.get(c.seat)?.secret,
      );
      // 첫 판을 나누다 실패해 다시 시작한 게임이면 앞서 만든 것이 남아 있다
      this.revealed = null;
      const reveals = this.reveals();
      const derived = await deriveSeed(this.commitments, reveals);
      if (!derived.ok) throw new Error(derived.reason);
      const all = reveals.every(
        (r) => r.seat === 0 || this.guests.get(r.seat)?.secret === r.secret,
      );
      if (!all) continue;
      this.revealed = reveals;
      return derived.seed;
    }
  }

  /** 킷의 멘탈 포커 판. 암호화방은 `withFairTable`로 불러 채운 킷이어야 한다 */
  private loadedFairTable(): KitFairTable<
    Rules,
    State,
    View,
    ActionT,
    Event,
    Extra
  > {
    const fairTable = this.kit.fairTable;
    if (!fairTable) throw new Error(FAIR_TABLE_MISSING);
    return fairTable;
  }

  /**
   * 멘탈 포커 판(킷의 판 `kit.fairTable`)을 만든다. 판은 자기 게임의 대국 하나에 묶는다(`bind`, 대국을 만들면
   * `fairMatch`가 묶는다). 한 판 더로 새 대국이 들어온 뒤에도 앞 게임 판의 늦은 계산(다음 판 준비 등)은 자기 대국을
   * 읽고, 바꾸기·다시 보내기·내보내기는 `out.live()`가 막는다
   */
  private createFairHost(
    fairTable: KitFairTable<Rules, State, View, ActionT, Event, Extra>,
    seed: number,
    group: GroupName,
    restore?: Record<number, PartySnapshot>,
  ): {
    host: KitFairHost<State, View, ActionT, Event, Extra>;
    bind: (
      match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
    ) => void;
  } {
    type Match = LocalMatch<Rules, State, View, ActionT, Event, Extra>;
    let own: Match | null = null;
    const get = () => (own ?? this.match) as Match;
    const out = this.fairOut();
    const host = fairTable.host({
      rules: this.rules,
      seed,
      guestSeats: [...this.guests.keys()],
      group,
      clock: this.clock,
      ...(restore ? { restore } : {}),
      ...(this.testRandom
        ? { testRandom: this.testRandom.child(`g${this.gameNo}`) }
        : {}),
      hooks: {
        patch: (fn) => {
          // 한 판 더 뒤 앞 게임 진행이 늦게 부르면 새 대국을 건드리지 않는다.
          if (!out.live()) return;
          get().patchState(fn);
          this.persist();
        },
        state: () => get().rawState(),
        log: () => get().actionLog(),
        // 첫 판을 나누는 동안(대국을 만들기 전)에도 부른다.
        refresh: () => {
          if (out.live()) (own ?? this.match)?.refresh();
        },
        broadcast: (message) => out.broadcast(message),
        // 넘긴 카드 열쇠(하트): 받는 참가자에게만. 다시 보내기 기록(fpLog)에도 남기지 않는다.
        sendTo: (message, device) => {
          if (!out.live()) return;
          const guest = this.guests.get(device);
          if (!guest) return;
          const tagged = tagFair(message, this.gameNo);
          guest.direct = keepDirect(guest.direct, tagged);
          if (guest.peerId) this.send(tagged, guest.peerId);
        },
        onIncident: out.incident,
      },
    });
    const table = host.table;
    this.fair = table;
    this.fairHost = host;
    table.device.on("persist", () => this.persist());
    table.device.on("timing", (deal, what) => {
      if (what === "begin" && this.fair === table) this.fpLog.begin(deal);
    });
    table.device.on("used", (from, message) => {
      if (this.fair !== table) return;
      const tagged = tagFair(message, this.gameNo) as typeof message;
      this.fpLog.keepUsed(from, tagged);
    });
    watchFairDevice(table.device);
    return {
      host,
      bind: (match) => {
        own = match;
      },
    };
  }

  /** 멘탈 포커 대국: 엔진은 자리 표를 든 채 진행하고, 카드 열기·증명은 킷이 만든 판이 맡는다 */
  private fairMatch(
    { host, bind }: ReturnType<typeof this.createFairHost>,
    seed: number,
    start: { preset?: Extra; resume?: ResumeState<State, ActionT> },
  ): LocalMatch<Rules, State, View, ActionT, Event, Extra> {
    const table = host.table;
    const pendingSeats = host.pendingSeats;
    const match = new LocalMatch<Rules, State, View, ActionT, Event, Extra>({
      kit: this.kit,
      rules: this.rules,
      seed,
      humanSeat: 0,
      humanSeats: [0, ...this.guests.keys()],
      ...(start.preset !== undefined ? { presetDeal: start.preset } : {}),
      ...(this.bot ? { bot: this.bot } : {}),
      clock: this.clock,
      ...(this.pace ? { pace: this.pace } : {}),
      ...(this.runBot ? { runBot: this.runBot } : {}),
      step: (state, seat, action) => table.step(state, seat, action),
      prepare: (state, seat, action) => table.prepare(state, seat, action),
      // 참가자가 하나면 주고받는 쪽이 늘 방장이라 돌아왔을 때 다시 보낸다.
      waits: (state, seat, action) =>
        this.guests.size > 1 &&
        this.voters().length <= this.guests.size &&
        host.needsAll?.(state, seat, action) === true,
      onWait: () => this.persist(),
      revealView: (seat, view) => table.viewFor(seat, view),
      // 카드를 아직 못 열었으면 손패와 결정을 숨긴다(자리 표로 결정하지 않게).
      maskView: (_seat, view) => host.maskView(view),
      ...(pendingSeats
        ? { pendingSeats: (state: State) => pendingSeats(state) }
        : {}),
      afterStep: (state, events) => {
        table.after(state, events);
        this.persist();
      },
      onLateError: (seat, error, why) => {
        if (seat === 0) for (const l of this.errorListeners) l(error);
        const guest = this.guests.get(seat);
        if (guest) this.reject(guest, error, guest.acting, why);
      },
      ...(start.resume ? { resume: start.resume } : {}),
    });
    bind(match);
    return match;
  }

  /** 거절에 그 순간의 기록 길이와 엔진이 아닌 까닭을 싣는다. 참가자는 게임 끝에 그 상태를 다시 계산해 거절이 맞는지 본다 */
  private reject(
    guest: GuestSeat,
    error: string,
    tag: ActionTag = {},
    why?: RejectWhy,
  ): void {
    const { match } = this;
    // 멈춘 대국은 준비하던 행동도 열쇠를 더 기다리지 않고 바로 거절한다. 한 판 더로 치운 앞 게임은 끝난 상태의 엔진이
    // 거절한 것과 같다(까닭 없이 끝 기록 길이만 싣는다). 대국도 앞 게임도 없으면 새로고침해 이어 가는 중이다.
    const reason = match
      ? match.halted
        ? "stopped"
        : why
      : this.endedAt === null
        ? "resuming"
        : undefined;
    const answer: HostMessage<never, never, never> = {
      t: "rejected",
      error,
      ...(tag.nth === undefined ? {} : { nth: tag.nth }),
      ...(tag.id === undefined ? {} : { id: tag.id }),
      at: match?.actionLog().length ?? this.endedAt ?? 0,
      ...(reason ? { why: reason } : {}),
    };
    if (match && tag.id !== undefined) guest.refused = { id: tag.id, answer };
    if (guest.peerId) this.send(answer, guest.peerId);
  }

  /**
   * 기록 속 이 사람이 보낸 행동 수. 방장 시계가 넣은 것(시간패 등)과 끊긴 사이 컴퓨터가 대신 둔 수는 그 사람이 보낸 것이
   * 아니라 뺀다(세면 참가자가 닿지 않은 자기 행동을 기록에 든 것으로 본다)
   */
  private mineOf(
    match: { actionLog(): readonly KitLoggedAction<ActionT>[] },
    seat: number,
  ): number {
    return match
      .actionLog()
      .filter(
        (e) => e.seat === seat && !e.bot && !isUnsigned(this.kit, e.action),
      ).length;
  }

  /** 이 사람이 마지막으로 둔 뒤에 컴퓨터가 그 자리를 대신 뒀는가 */
  private stoodInSince(
    match: { actionLog(): readonly KitLoggedAction<ActionT>[] },
    seat: number,
  ): boolean {
    return (
      match
        .actionLog()
        .findLast((e) => e.seat === seat && !isUnsigned(this.kit, e.action))
        ?.bot === true
    );
  }

  /**
   * 게임을 끝내며 검증용 기록을 공개한다. 발표한 청구 묶음이 아직 준비 줄에 있으면(암호화방) 기록에 들어간 뒤 공개하고,
   * 내 열쇠까지 다 보낸 뒤에 풀린다(방을 닫기 전에 기다린다). 끝나지 않은 게임의 기록을 공개했으면 그 게임을 하던 사람에게
   * `kicked`·`full`·한 판 더를 보내지 않고 방을 닫기만 한다(`GuestRoom.removedByHost`)
   */
  async finish(): Promise<void> {
    this.endUnfinished();
    await this.sendAudit();
    await this.keysSent();
  }

  /**
   * 내 기기가 열쇠를 다 보낼 때까지 기다린다. 느린 기기는 판 끝 기록이 열쇠보다 먼저 나가는데(`sendAudit`의 유예), 그대로
   * 떠나면 참가자는 방장이 열쇠를 내지 않은 것으로 본다. 참가자가 기다리는 `KEY_WAIT_MS`까지만 기다린다
   */
  private keysSent(): Promise<void> {
    const device = this.fair?.device;
    if (!device?.busy()) return Promise.resolve();
    return new Promise((resolve) => {
      const cancel = this.clock.after(KEY_WAIT_MS, resolve);
      void device.settled().then(() => {
        cancel();
        resolve();
      });
    });
  }

  /**
   * 암호화방 게임을 중간에 두고 나가면 끝내기를 기록에 남긴다. 남기지 않으면 참가자는 카드를 다 열지 않은 판이나 줄에 선 채
   * 빠진 외침을 방장이 숨긴 것으로 본다. 다시 계산하는 데 카드가 필요 없는 방은 어디서 멈춰도 확인할 수 있어 그대로 둔다
   */
  private endUnfinished(): void {
    const { match } = this;
    if (!match || !this.fair || this.audited || this.engineOver(match)) return;
    match.end();
  }

  close(): void {
    this.closed = true;
    // 연결이 잠깐 끊긴 것과 구별하도록 닫는다고 먼저 알린다.
    this.send({ t: "closed" });
    const waiting = new Set(this.seatless().map(([peerId]) => peerId));
    for (const { peerId } of this.leftBehind.values())
      if (peerId !== undefined && this.links.has(peerId)) waiting.add(peerId);
    for (const peerId of waiting) this.send({ t: "closed" }, peerId);
    this.claims?.close();
    this.transport.leave();
    // 끊긴 사람을 더 기다리지 않는다. 닫은 방을 뒤늦게 접으면 지운 방이 다시 남는다.
    for (const guest of this.guests.values()) guest.standInTimer?.();
    for (const link of this.links.values()) this.settle(link);
    for (const cancel of this.checks.values()) cancel?.();
    this.stopDealing?.(new ClosedStart());
    // 세던 컴퓨터 수는 버린다(워커 계산을 멈춘다).
    this.match?.dispose();
    this.forget();
    this.onClosed?.();
  }

  private audited = false;
  /** 판 끝 기록 공개를 기다리는 중(발표한 청구 묶음이 기록에 들어가기를) */
  private auditing: Promise<void> | null = null;
  /** 발표했지만 아직 준비 줄에 있는 청구 묶음 중 마지막 것(줄은 차례대로라 이것만 기다리면 된다) */
  private claimsLanding: Promise<void> | null = null;

  /** 발표한 청구 묶음을 기록에 넣는다. 암호화방은 준비 줄에 서서, 판 끝 기록은 다 들어간 뒤에 공개한다(`sendAudit`) */
  private landClaims(action: ActionT): void {
    const landing = this.match?.submitHost(this.match.seat, action);
    if (!landing) return;
    this.claimsLanding = landing;
    void landing.then(() => {
      if (this.claimsLanding === landing) this.claimsLanding = null;
    });
    // 줄에 선 채 새로고침해도 기록에서 빠지지 않게 남긴다(`ResumeState.waiting`)
    this.persist();
  }

  /**
   * 판이 끝나거나 방장이 나갈 때 판 끝 기록을 공개한다. 그 전에 청구 통로를 닫는다(docs/42 16-3):
   * 발표 전인 묶음은 버리고(참가자도 판 끝 기록을 받으면 통로를 닫아 그 청구로 이의를 내지 않는다, 모두 같은 결론),
   * 발표한 묶음은 기록에 들어간 뒤에 공개한다. 그러지 않으면 기록을 공개한 뒤 묶음 창이 닫혀 참가자는 발표를 받았는데
   * 기록엔 없어 「발표한 청구 묶음이 기록에서 빠졌다」로 정직한 방장을 짚는다.
   * 준비 줄이 막혀도 참가자의 빠뜨림 이의 유예(`graceMs`)의 절반 안에는 공개한다
   */
  private sendAudit(): Promise<void> {
    if (!this.match || this.audited) return Promise.resolve();
    if (this.auditing) return this.auditing;
    this.claims?.close();
    // 암호화방은 내 열쇠와 증명을 다 보낸 뒤에 공개한다. 기록만 받은 참가자는 방장이 열쇠를 내지 않은 것으로 본다.
    const device = this.fair?.device;
    const landing =
      this.claimsLanding || device?.busy()
        ? Promise.all([this.claimsLanding, device?.settled()])
        : null;
    if (!landing) {
      this.publishAudit();
      return Promise.resolve();
    }
    const waitMs = (this.claims?.rules.graceMs ?? 5_000) / 2;
    this.auditing = new Promise<void>((resolve) => {
      let cancel: (() => void) | null = null;
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        cancel?.();
        this.auditing = null;
        this.publishAudit();
        resolve();
      };
      cancel = this.clock.after(waitMs, go);
      void landing.then(go);
    });
    return this.auditing;
  }

  private publishAudit(): void {
    if (!this.match || this.audited) return;
    this.audited = true;
    this.stopAtEnd(this.match);
    this.persist();
    this.send(this.auditMessage(this.match));
  }

  /**
   * 게임을 중간에 두고 나가는 방장은 기록을 공개하는 순간부터 대국을 멈춘다. 방을 닫을 때까지 잠깐이라도 이어지면, 그사이 둔
   * 수가 공개한 기록에 없어 참가자가 기록과 화면이 다르다고 본다
   */
  private stopAtEnd(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): void {
    if (!match.halted && !this.engineOver(match)) match.halt(QUIT_STATUS);
  }

  /** 판 끝 기록. 이미 받은 참가자는 다시 받아도 무시한다 */
  private auditMessage(
    match: LocalMatch<Rules, State, View, ActionT, Event, Extra>,
  ): HostMessage<View, Event, ActionT> {
    return {
      t: "audit",
      reveals: this.reveals(),
      log: match.actionLog(),
      commitments: this.commitments,
    };
  }

  private reveals(): Reveal[] {
    if (this.revealed) return this.revealed;
    const reveals: Reveal[] = [{ seat: 0, secret: this.hostSecret }];
    for (const [seat, guest] of this.guests) {
      if (guest.secret) reveals.push({ seat, secret: guest.secret });
    }
    return reveals;
  }

  /**
   * 참가자가 비밀 값을 낼 때까지 기다린다. 첫 값이 오면 나머지는 그때부터 `revealTimeoutMs`까지만 기다린다. 한 명도 내지
   * 않았으면 이어진 것으로 보여도 끊긴 것을 아직 모르는 것일 수 있어, 값을 내거나 방장이 내보낼 때까지 기다린다. 접으면
   * 보낸 값이 닿지 않은 참가자가 방장이 게임을 숨긴 것으로 보기 때문이다
   */
  private waitForReveals(): Promise<void> {
    return new Promise((resolve) => {
      type Stage = "gone" | "silent" | "answered";
      // 모두 끊겼는지, 이어졌지만 답이 없는지, 첫 답이 왔는지. 바뀐 것을 본 때부터 시간을 새로 센다. 방장의 인터넷이 잠깐
      // 끊기거나 탭이 숨으면 첫 답을 늦게 보는데, 그 앞의 시간까지 세면 조금 늦은 나머지 친구를 기다리지 않게 된다.
      let stage: Stage | null = null;
      let since = 0;
      const check = () => {
        const guests = [...this.guests.values()];
        const answered = guests.some((g) => g.secret !== null);
        // 그사이 끊긴 사람도 돌아오면 비밀 값을 낸다
        const all = guests.every((g) => g.secret !== null);
        const now = this.clock.now();
        const seen: Stage = answered
          ? "answered"
          : guests.some((g) => g.peerId)
            ? "silent"
            : "gone";
        if (seen !== stage) {
          stage = seen;
          since = now;
        }
        const late = now - since > this.revealTimeoutMs;
        const done = this.closed || all || (answered && late);
        this.noteSilence(!done && !answered && (late || seen === "gone"));
        if (done) resolve();
        else setTimeout(check, 50);
      };
      check();
    });
  }

  /** 시작을 알렸는데 비밀 값을 낸 친구가 없어, 돌아오거나 내보낼 때까지 기다린다 */
  private silence = false;

  private noteSilence(silence: boolean): void {
    if (this.silence === silence) return;
    this.silence = silence;
    if (this.closed) return;
    // 참가자에게 알릴 것은 없다
    const lobby = this.lobby();
    for (const l of this.lobbyListeners) l(lobby);
  }

  /** 기다리는 사이 방을 닫았으면 시작을 그만둔다 */
  private stopIfClosed(): void {
    if (this.closed) throw new ClosedStart();
  }

  /**
   * `to`가 없으면 앉아 있는 참가자에게만 하나씩 보낸다. 링크만 알고 자리가 없는 사람(대기실이 찼거나
   * 시작한 뒤 들어온 사람)은 대기실·채팅·판 끝 기록을 받지 못한다.
   */
  private send(
    untagged: HostMessage<View, Event, ActionT> | FairMessage,
    to?: string,
  ): void {
    const message = tagGame(untagged, this.gameNo);
    // 한 사람만 볼 것은 자리의 토큰을 증명한 연결에만 보낸다. 증명하면 놓친 것과 함께 다시 보낸다.
    const isPrivate = isFairMessage(message)
      ? message.k === "handover"
      : message.t === "snapshot" && !this.fair;
    const sendTo = (peerId: string) => {
      if (!(isPrivate && this.links.get(peerId)?.unproven))
        this.transport.send(message, peerId);
    };
    if (to !== undefined) {
      sendTo(to);
      return;
    }
    for (const guest of this.guests.values())
      if (guest.peerId) sendTo(guest.peerId);
  }

  private broadcastLobby(): void {
    const lobby = this.lobby();
    this.send({ t: "lobby", lobby });
    for (const l of this.lobbyListeners) l(lobby);
    this.persist();
  }

  /** 이 연결의 말을 그 자리의 말로 들을 자리 */
  private seatOf(peerId: string): number | null {
    if (this.links.get(peerId)?.unproven) return null;
    for (const [seat, guest] of this.guests)
      if (guest.peerId === peerId) return seat;
    return null;
  }

  /** 이 아이디로 앉은 사람. 연결이 바뀌어 아직 토큰을 증명하지 않았어도 찾는다 */
  private holds(peerId: string): GuestSeat | undefined {
    return [...this.guests.values()].find((g) => g.peerId === peerId);
  }

  private settle(link: HostLink): void {
    link.unproven?.();
    delete link.unproven;
  }

  /** 바뀐 연결이 자리의 토큰을 증명하지 못했다. 그 자리의 사람은 앞 연결과 함께 끊긴 것이다 */
  private loseSeat(peerId: string, link: HostLink): void {
    this.settle(link);
    this.dropSeat(peerId, false);
    this.forgetDropped(peerId);
  }

  /** 이 아이디의 연결이 바뀌었다. 뒤에 온 「나간다」는 끊긴 사람의 말이 아니다 */
  private forgetDropped(peerId: string): void {
    for (const { dropped } of this.guests.values())
      if (dropped?.peerId === peerId) dropped.peerId = "";
  }

  /** 참가자 기기의 멘탈 포커 메시지 */
  private onFairMessage(tagged: FairMessage, from: string): void {
    const seat = this.seatOf(from);
    const table = this.fair;
    if (seat === null || !table) return;
    // 다른 게임(한 판 더 앞 게임)의 메시지는 버린다. 참가자는 방장보다 앞선 게임을 할 수 없다.
    if (fairGameOf(tagged) !== this.gameNo) return;
    this.fpLog.receive(seat, tagged);
    const message = untagFair(tagged);
    switch (message.k) {
      case "chain":
      case "keys":
      case "handover":
      case "sproof":
      case "cproof":
        table.receive(message, seat);
        break;
      case "ready":
        this.readyDeals.set(seat, message.deal);
        this.fairHost?.ready?.(message, seat);
        break;
      case "answer":
        // 물음을 내는 판(마이티)만 답을 받는다.
        if (message.from === seat && "answer" in table)
          table.answer?.(seat, message.id, message.have === true, message.slot);
        break;
    }
  }

  /** 이 게임에서 참가자에게 들은 부정 알림과 검증 결과 */
  private readonly heard = new Set<string>();

  /** 처음 듣는 말인가. 다시 이어진 참가자는 앞서 알린 것을 또 보낸다 */
  private isNews(notice: IncidentNotice | AuditReport): boolean {
    const key = JSON.stringify(notice);
    if (this.heard.has(key)) return false;
    this.heard.add(key);
    return true;
  }

  private onMessage(message: GuestMessage<ActionT>, from: string): void {
    if (isFairMessage(message)) {
      this.onFairMessage(message, from);
      return;
    }
    switch (message.t) {
      case "incident": {
        const seat = this.seatOf(from);
        if (seat === null || typeof message.reason !== "string") return;
        const past = ofOtherGame(message, this.gameNo);
        const notice: IncidentNotice = {
          reporter: seat,
          seat: accusedSeat(message, this.gameNo),
          reason: message.reason.slice(0, 200),
          ...(message.pending === true ? { pending: true } : {}),
          ...(past ? { past } : {}),
          own: false,
          halted: false,
        };
        if (this.isNews(notice))
          for (const l of this.incidentListeners) l(notice);
        if (!past) this.noteCheck(seat, notice.pending === true);
        break;
      }
      case "join": {
        // 입장 요청은 하나씩 처리한다. 동시에 처리하면 한 연결이 여러 자리를 받을 수 있다. 줄에는 연결마다 마지막
        // 요청만 둔다(참가자는 마지막에 보낸 값에 대한 답만 듣는다)
        const queued = this.waitingJoins.has(from);
        const proof =
          typeof message.tokenProof === "string" ? message.tokenProof : null;
        const link = this.links.get(from);
        if (link) link.proof = proof;
        // 제때 청했다. 앞사람들에게 답하느라 늦어도 차례가 오면 증명을 본다.
        link?.unproven?.();
        this.waitingJoins.set(from, [
          from,
          link,
          typeof message.name === "string" ? message.name : "손님",
          proof,
          typeof message.commit === "string" ? message.commit : "",
          typeof message.nonce === "string" ? message.nonce : null,
          message.used === true,
          message.folds === true,
          message.returns === true,
          message.bankruptBack === true,
          Array.isArray(message.have) ? message.have : [],
        ]);
        if (queued) break;
        this.joinQueue = this.joinQueue.then(() => {
          const request = this.waitingJoins.get(from) as JoinRequest;
          this.waitingJoins.delete(from);
          return this.onJoin(...request);
        });
        break;
      }
      case "reveal": {
        const seat = this.seatOf(from);
        const guest = seat === null ? undefined : this.guests.get(seat);
        if (
          !guest ||
          guest.secret !== null ||
          typeof message.secret !== "string"
        )
          return;
        // 약속과 맞는 값만 받는다. 틀린 값은 안 낸 것으로 쳐서 시작이 막히지 않게 한다.
        void commit(message.secret).then((hash) => {
          if (hash === guest.commit && guest.secret === null) {
            guest.secret = message.secret;
            this.persist();
          }
        });
        break;
      }
      case "action": {
        const seat = this.seatOf(from);
        const guest = seat === null ? undefined : this.guests.get(seat);
        if (seat === null || !guest) return;
        const { nth, id } = message;
        const tag: ActionTag = {
          ...(typeof nth === "number" ? { nth } : {}),
          ...(typeof id === "string" ? { id } : {}),
        };
        // 새로고침한 방장이 판을 아직 이어 가지 못했거나, 한 판 더로 앞 게임을 치운 뒤에 닿았다. 말없이 버리면 참가자
        // 화면이 결과를 영영 기다리니 거절로 알려 기다림을 푼다(참가자 화면에 다시 내 차례가 보인다)
        if (!this.match) {
          this.reject(
            guest,
            this.endedAt === null
              ? "방장이 판을 이어 가는 중이에요."
              : "게임이 끝났어요.",
            tag,
          );
          return;
        }
        // 끊겼다 이어진 참가자가 한 번 더 보낸 행동이다. 준비하는 중이면 그 결과가 곧 가고, 기록에 들었으면 결과가 이미
        // 갔다. 거절하면 참가자가 보낸 목록에서 빼 판 끝에 기록과 어긋난다. 거절했던 것이면 그 답을 다시 준다
        if (tag.nth !== undefined) {
          if (this.match.isPreparing(seat, message.action)) {
            // 늦은 거절은 지금 참가자가 아는 이름으로 보낸다(예전 판이 남긴 행동을 되살리면 이름을 새로 짓는다)
            guest.acting = tag;
            return;
          }
          if (tag.nth <= this.mineOf(this.match, seat)) return;
        }
        if (tag.id !== undefined && guest.refused?.id === tag.id) {
          this.send(guest.refused.answer, from);
          return;
        }
        guest.acting = tag;
        // 닿지 않은 행동을 다시 보냈는데 그 차례는 컴퓨터가 이미 뒀다. 지난 화면을 보고 고른 것이라 지금 차례에 넣지 않는다
        if (message.again === true && this.stoodInSince(this.match, seat)) {
          this.reject(guest, "끊긴 사이 컴퓨터가 대신 뒀어요.", tag);
          return;
        }
        if (
          !isAction(message.action) ||
          !fitsAction(this.kit.id, message.action) ||
          this.kit.guestMayAct?.(message.action) === false
        ) {
          this.reject(guest, UNREADABLE_ACTION, tag);
          return;
        }
        const result = this.match.submitAs(seat, message.action);
        if (!result.ok) this.reject(guest, result.error, tag, result.why);
        break;
      }
      case "chat": {
        const seat = this.seatOf(from);
        if (seat === null || typeof message.text !== "string") return;
        this.relayChat(seat, this.names.get(seat) ?? "손님", message.text);
        break;
      }
      case "auditReport": {
        // 보낸 사람의 자리로 고쳐 적는다(남의 자리를 사칭하지 못하게).
        const seat = this.seatOf(from);
        if (seat === null || !isWellFormed(message)) return;
        const report: AuditReport = {
          ...message,
          seat,
          name: this.names.get(seat) ?? message.name,
        };
        if (this.isNews(report))
          for (const l of this.reportListeners) l(report);
        break;
      }
      case "vote": {
        const seat = this.seatOf(from);
        if (seat === null || typeof message.end !== "boolean") return;
        this.castVote(seat, message.end);
        break;
      }
      case "recommit": {
        // 한 판 더: 새 게임의 약속. 약속을 모으는 동안(대국을 만들기 전) 한 번만 받는다.
        const seat = this.seatOf(from);
        const guest = seat === null ? undefined : this.guests.get(seat);
        if (
          !guest ||
          this.match ||
          message.gameNo !== this.gameNo ||
          guest.commit !== "" ||
          typeof message.commit !== "string" ||
          message.commit === ""
        )
          return;
        this.recommitted(guest, message.commit);
        break;
      }
      case "oneCertificate":
        void this.notePrint(from);
        break;
      case "leave":
        this.heardLeave(from, message.tokenProof);
        break;
    }
  }

  /** 스스로 나간다는 말 */
  private heardLeave(from: string, said: unknown): void {
    const link = this.links.get(from);
    if (link) link.quit = true;
    const proof = typeof said === "string" ? said : link?.proof;
    if (link?.unproven) this.loseSeat(from, link);
    else if (this.onPeerLeave(from, true)) return;
    if (!proof) return;
    // 다시 이어져 자리를 돌려받기 전에 나간다. 그 자리의 토큰을 증명한 사람의 말만 듣는다.
    void this.lostGuest(proof).then((guest) => {
      const seat = [...this.guests].find(([, g]) => g === guest)?.[0];
      if (guest && seat !== undefined && guest.peerId === null)
        this.leaveSeat(seat, guest, from, true);
    });
  }

  /** 끊긴 사람 가운데 이 증명을 만든 토큰의 주인 */
  private async lostGuest(proof: string): Promise<GuestSeat | null> {
    for (const guest of [...this.guests.values()])
      if (
        guest.peerId === null &&
        guest.dropped &&
        (await tokenProof(guest.token, this.transport.selfId)) === proof
      )
        return guest;
    return null;
  }

  /** 청한 연결이 나갔거나 새 연결로 바뀌었나 */
  private hasLeft(peerId: string, link: HostLink | undefined): boolean {
    return this.links.get(peerId) !== link || link?.quit === true;
  }

  /** 연결마다 한 번만 읽는다. 읽지 못했으면 싣지 않는다 */
  private async notePrint(peerId: string): Promise<void> {
    if (this.prints.has(peerId)) return;
    const note: { print?: string } = {};
    this.prints.set(peerId, note);
    const gone = () => this.prints.get(peerId) !== note;
    const found = await connectionFingerprints(this.transport, peerId, gone);
    if (gone() || !isPrint(found?.remote)) return;
    note.print = found.remote;
    if (this.seatOf(peerId) !== null) this.broadcastLobby();
  }

  /** 들어온 사람에게 자리와 토큰을 알리는 말. 서명을 붙여 방장임을 증명한다 */
  private async welcome(
    peerId: string,
    seat: number,
    token: string,
    nonce: string | null,
  ): Promise<HostMessage<View, Event, ActionT>> {
    const game = this.gameNo > 1 ? { gameNo: this.gameNo } : {};
    if (nonce === null) return { t: "welcome", seat, token, ...game };
    const proof = await this.prove(peerId, (dtls) =>
      welcomeStatement({
        game: this.kit.id,
        nonce,
        peerId,
        seat,
        token,
        dtls,
      }),
    );
    return { t: "welcome", seat, token, proof, ...game };
  }

  /** 이 연결에 하는 말에 방장 서명을 붙인다. 기다리는 사이 연결이 나갔으면 받을 사람이 없으니 바로 돌아온다 */
  private async prove(
    peerId: string,
    statement: (dtls: { host: string; guest: string } | null) => string,
  ): Promise<{ key: string; sig: string }> {
    const link = this.links.get(peerId);
    const identity = await this.identity;
    const found = await connectionFingerprints(this.transport, peerId, () =>
      this.hasLeft(peerId, link),
    );
    const dtls = found ? { host: found.local, guest: found.remote } : null;
    return {
      key: identity.publicKey,
      sig: await identity.sign(statement(dtls)),
    };
  }

  /** 앉히지 않는다고 답한다. 처음 온 사람은 누가 방장인지 몰라 서명이 있어야 듣는다 */
  private async refuse(
    kind: Refusal,
    peerId: string,
    nonce: string | null,
  ): Promise<true> {
    const link = this.links.get(peerId);
    const proof =
      nonce === null
        ? undefined
        : await this.prove(peerId, (dtls) =>
            refusalStatement({ game: this.kit.id, nonce, peerId, kind, dtls }),
          );
    if (this.hasLeft(peerId, link)) return true;
    const signed = proof ? { proof } : {};
    if (kind === "full") this.sayFull(peerId, signed);
    else this.send({ t: kind, ...signed }, peerId);
    return true;
  }

  /** 자리가 없다고 알린다. 다음 게임에 부를 사람이면 그것도 알린다 */
  private sayFull(
    peerId: string,
    signed: { proof?: { key: string; sig: string } } = {},
  ): void {
    const again = this.returners.has(peerId) ? { again: true as const } : {};
    this.send({ t: "full", ...signed, ...again }, peerId);
  }

  /**
   * 입장 요청. 토큰을 견주거나 서명하는 사이 자리가 바뀌면(한 판 더, 내보내기) 처음부터 다시 본다. 입장은 하나씩
   * 처리해 그사이 자리가 늘지 않고, 한 판 더는 게임이 끝나야 다시 누를 수 있어 되풀이는 끝난다
   */
  private async onJoin(...request: JoinRequest): Promise<void> {
    const [peerId, link, , proof, , , , , returns] = request;
    // 자리가 없다고 답할 때 다음 게임에 부를지 함께 알린다.
    const lost = returns ? await this.lostSeat(proof) : null;
    if (lost !== null && !this.hasLeft(peerId, link))
      this.returners.set(peerId, lost);
    while (!(await this.answerJoin(...request)));
    if (this.hasLeft(peerId, link)) return;
    this.called.delete(peerId);
    const seat = this.seatOf(peerId);
    const guest = seat === null ? undefined : this.guests.get(seat);
    if (!returns || !guest) return;
    this.returners.set(peerId, guest.token);
    if (lost === null) return;
    guest.backAt = this.clock.now();
    // 새 자리의 토큰은 새것이다. 새 약속까지 실어 청했으면 제때 답한 것이다.
    if (guest.commit === "" && this.silent.has(lost))
      this.silent.add(guest.token);
  }

  /** 자리를 잃은 사람의 토큰으로 만든 증명이면 그 토큰 */
  private async lostSeat(proof: string | null): Promise<string | null> {
    if (proof === null) return null;
    const me = this.transport.selfId;
    for (const token of [...this.lostTokens, ...this.leftBehind.keys()])
      if ((await tokenProof(token, me)) === proof) return token;
    return null;
  }

  /** 이 방에 앉은 적이 있고 부르면 다시 청하는 연결과 그 사람의 자리 토큰 */
  private readonly returners = new Map<string, string>();
  /** 불렀지만 아직 다시 청하지 않은 연결과 부른 때 */
  private readonly called = new Map<string, number>();
  /** 마지막으로 부른 때 */
  private calledAt = Number.NEGATIVE_INFINITY;
  /**
   * 불렀는데 제때 새 약속까지 내지 않은 사람의 자리 토큰. 다음에는 부른 때부터 `SILENT_WAIT_MS`까지만 기다린다. 제때 새
   * 약속을 내면 뺀다
   */
  private readonly silent = new Set<string>();

  private fellSilent(peerId: string): void {
    const token = this.returners.get(peerId);
    if (token !== undefined) this.silent.add(token);
  }

  /** 자리를 잃은 채 이어져 있는 사람. 내보낸 사람은 아니다 */
  private seatless(): [peerId: string, token: string][] {
    return [...this.returners].filter(
      ([peerId]) => !this.holds(peerId) && !this.kickedPeers.has(peerId),
    );
  }

  /** 자리를 잃은 채 이어져 있는 사람을 새 게임에 부른다 */
  private callBack(): void {
    this.called.clear();
    this.calledAt = this.clock.now();
    for (const [peerId] of this.seatless()) {
      this.called.set(peerId, this.calledAt);
      this.send({ t: "comeBack" }, peerId);
    }
  }

  /** 입장 요청에 답한다. 기다리는 사이 자리가 바뀌어 다시 봐야 하면 false */
  private async answerJoin(
    ...[
      peerId,
      link,
      name,
      proof,
      commitHash,
      nonce,
      used,
      folds,
      ,
      bankruptBack,
      have,
    ]: JoinRequest
  ): Promise<boolean> {
    const game = this.gameNo;
    const kicks = this.kickedTokens.size;
    const changed = () =>
      this.gameNo !== game || this.kickedTokens.size !== kicks;
    const me = this.transport.selfId;
    const matches = async (token: string) =>
      proof !== null && (await tokenProof(token, me)) === proof;
    let kickedToken: string | null = null;
    for (const token of this.kickedTokens)
      if (await matches(token)) kickedToken = token;
    // 토큰 확인을 기다리는 사이 나간 연결은 앉히지 않고 답도 하지 않는다(links 설명)
    if (this.hasLeft(peerId, link)) return true;
    if (link?.unproven) {
      const guest = this.holds(peerId);
      const proven = guest !== undefined && (await matches(guest.token));
      if (this.hasLeft(peerId, link)) return true;
      // 견주는 사이 자리의 사람이 바뀌었으면 다시 본다.
      if (this.holds(peerId) !== guest) return false;
      if (proven) this.settle(link);
      else this.loseSeat(peerId, link);
    }
    if (kickedToken !== null) {
      this.kickedPeers.add(peerId);
      const left = this.leftBehind.get(kickedToken);
      // 앞 게임의 끝을 받지 못했다
      if (left?.ending.commit === commitHash) {
        const welcome = await this.welcome(
          peerId,
          left.seat,
          kickedToken,
          nonce,
        );
        if (this.hasLeft(peerId, link)) return true;
        this.sendEnding(peerId, welcome, left.ending);
        this.send({ t: "kicked" }, peerId);
        return true;
      }
    }
    if (this.kickedPeers.has(peerId) || kickedToken !== null)
      return this.refuse("kicked", peerId, nonce);
    // 이미 앉은 연결이면 새 자리를 주지 않는다(한 연결로 여러 자리). 방장이 끊김을 몰랐을 뿐 그사이 보낸 것은 닿지
    // 않았을 수 있으니, 토큰으로 돌아온 사람과 똑같이 놓친 것을 보낸다.
    let back = this.seatOf(peerId);
    // 재접속: 토큰 증명이 맞으면 같은 자리로 돌려보낸다.
    if (back === null)
      for (const [seat, guest] of this.guests)
        if (await matches(guest.token)) {
          back = seat;
          break;
        }
    if (back !== null) {
      const guest = this.guests.get(back);
      if (!guest) return false;
      const welcome = await this.welcome(peerId, back, guest.token, nonce);
      if (this.hasLeft(peerId, link)) return true;
      // 서명하는 사이 지워진 자리로 환영하면, 참가자는 이어진 줄 알지만 방장에게는 자리가 없다.
      if (changed() || this.guests.get(back) !== guest) return false;
      // 한 판 더를 준비하는 중이다. 약속이 앞 게임 것이면 아직 앞 게임에 있고, 아니면 새 약속이 오다 사라진 것이다.
      const ending =
        guest.ending?.commit === commitHash ? guest.ending : undefined;
      guest.folds = folds;
      guest.bankruptBack = bankruptBack;
      // 접은 게임을 모르는 예전 화면은 자리를 비우고, 새로고침해 오면 아래에서 다시 앉힌다.
      if (ending?.folded && !folds) {
        // 환영부터 보내야 다시 이어진 것을 알고, 뒤따르는 알림을 바로 듣는다.
        this.sendEnding(peerId, welcome, ending);
        guest.peerId = peerId;
        this.leaveBehind(back, guest);
        this.broadcastLobby();
        return true;
      }
      if (!ending && !used && (guest.ending || guest.commit === ""))
        this.recommitted(guest, commitHash);
      // 끊긴 적 없는 같은 연결이 이 게임의 약속으로 청한 것만 줄여 보낸다. 섞기 번호는 게임마다 다시 1부터 센다.
      const same = guest.peerId === peerId && guest.commit === commitHash;
      this.seatAgain(peerId, back, guest, welcome, ending, same ? have : []);
      return true;
    }
    for (const [token, left] of this.leftBehind)
      if (await matches(token)) {
        // 다음 게임을 시작하기 전이면 같은 토큰으로 다시 앉힌다. 앞 게임의 끝부터 듣고 새 약속을 낸다. 접은 게임은 그것을
        // 아는 화면만 앉힌다. 앞 게임의 끝을 남기지 못했으면 앉혀도 새 약속을 내지 못해 앉히지 않는다.
        const missed = left.ending.commit === commitHash;
        const maySit = (folds || !left.ending.folded) && (missed || !used);
        // 불러도 앉지 못한다.
        if (!maySit) this.returners.delete(peerId);
        const comesBack = () =>
          maySit && !this.told ? this.freeSeat() : undefined;
        const seat = comesBack();
        const welcome = await this.welcome(
          peerId,
          seat ?? left.seat,
          token,
          nonce,
        );
        if (this.hasLeft(peerId, link)) return true;
        if (seat !== undefined) {
          // 서명하는 사이 시작했거나 자리가 바뀌었으면 다시 본다.
          if (changed() || comesBack() !== seat) return false;
          const guest: GuestSeat = {
            peerId: null,
            token,
            commit: "",
            secret: null,
            standInTimer: null,
            ending: left.ending,
            folds,
            bankruptBack,
          };
          this.leftBehind.delete(token);
          this.names.set(seat, name.trim().slice(0, 12) || "손님");
          this.guests.set(seat, guest);
          if (!missed) this.recommitted(guest, commitHash);
          this.seatAgain(
            peerId,
            seat,
            guest,
            welcome,
            missed ? left.ending : undefined,
          );
          return true;
        }
        // 약속이 앞 게임 것이 아니면 그 게임의 끝은 이미 받아 검증했다.
        const messages = missed ? left.ending.messages : [];
        this.sendEnding(peerId, welcome, { ...left.ending, messages });
        this.sayStartedWithout(peerId, token);
        return true;
      }
    // 토큰을 견주는 사이 내보낸 사람이면 새 자리에 앉히지 않는다.
    if (changed()) return false;
    if (this.told) return this.refuse("full", peerId, nonce);
    const free = this.freeSeat();
    if (free === undefined) return this.refuse("full", peerId, nonce);
    if (this.hasLeft(peerId, link)) return true;
    const newToken = randomId(24);
    const guest: GuestSeat = {
      peerId,
      token: newToken,
      // 앞 게임에 낸 약속이면 비워 두고 새 약속을 기다린다. 그 비밀 값은 이미 알려졌을 수 있다.
      commit: used ? "" : commitHash,
      secret: null,
      standInTimer: null,
      folds,
      bankruptBack,
    };
    this.guests.set(free, guest);
    this.names.set(free, name.trim().slice(0, 12) || "손님");
    this.comers.add(free);
    const welcome = await this.welcome(peerId, free, newToken, nonce);
    const seated = this.guests.get(free) === guest;
    if (this.hasLeft(peerId, link)) {
      // 토큰을 듣지 못해 이 자리로 돌아올 수 없다.
      if (seated) this.vacate(free);
    } else if (seated) {
      this.comers.delete(free);
      this.send(welcome, peerId);
    } else {
      // 서명하는 사이 내보냈거나, 규칙을 바꿔 자리가 없어졌거나, 기다리다 못해 이 사람 없이 시작했다.
      const kicked = this.kickedPeers.has(peerId);
      await this.refuse(kicked ? "kicked" : "full", peerId, nonce);
    }
    this.broadcastLobby();
    return true;
  }

  private freeSeat(): number | undefined {
    return Array.from(
      { length: this.kit.playerCount(this.rules) },
      (_, s) => s,
    ).find((s) => s !== 0 && !this.guests.has(s));
  }

  /** 자리는 잡았지만 아직 환영하지 못한 사람의 자리 */
  private readonly comers = new Set<number>();

  /**
   * 돌아온 사람을 같은 자리에 앉히고, 환영부터 놓친 것과 지금 화면까지 기다리지 않고 한 번에 보낸다. 자리의 연결을 먼저
   * 채우면, 서명하는 사이에 생긴 더미 요청이나 화면이 끊긴 동안 놓친 카드 열쇠보다 먼저 닿아 정직한 방장이 미리 보기로
   * 짚인다
   */
  private seatAgain(
    peerId: string,
    seat: number,
    guest: GuestSeat,
    welcome: HostMessage<View, Event, ActionT>,
    ending: GuestSeat["ending"],
    have: readonly unknown[] = [],
  ): void {
    // 이어진 채로 다시 청한 사람은 끊긴 사람으로 보지 않는다. 그사이 낸 끝내기 표를 버리지 않게.
    if (guest.peerId !== peerId) guest.catchingUp = true;
    guest.peerId = peerId;
    guest.standInTimer?.();
    guest.standInTimer = null;
    this.match?.setStandIn(seat, false);
    if (ending) {
      // 앞 게임의 끝을 받아 검증한 뒤 새 게임으로 넘어오게 한다. 새로고침했어도 앞 게임부터 이어 간다.
      this.sendEnding(peerId, welcome, ending);
      const { folded } = ending;
      this.send(
        {
          t: "rematch",
          gameNo: this.gameNo,
          ...(folded ? { folded } : {}),
        },
        peerId,
      );
    } else {
      this.send(welcome, peerId);
      for (const message of this.missedBy(seat, guest, have))
        this.send(message, peerId);
    }
    const caughtUp = () => {
      if (guest.peerId !== peerId) return;
      guest.catchingUp = false;
      const voting = this.endVote !== null;
      this.updateVote();
      if (voting && this.endVote === null) this.broadcastLobby();
      // 기다리던 걸음은 아래 대기실 소식으로 새 연결을 모두에게 알린 뒤에 들어간다(약속이 풀린 다음 차례).
      this.match?.recheck();
    };
    this.onceSent(peerId, caughtUp);
    this.broadcastLobby();
  }

  /** 앞 게임의 번호로 맞고 그 게임의 끝을 보낸다 */
  private sendEnding(
    peerId: string,
    welcome: HostMessage<View, Event, ActionT>,
    ending: NonNullable<GuestSeat["ending"]>,
  ): void {
    this.send({ ...welcome, gameNo: ending.gameNo } as typeof welcome, peerId);
    for (const message of ending.messages)
      this.send(tagGame(message, ending.gameNo), peerId);
  }

  /**
   * 이 자리 사람이 끊긴 사이 놓쳤을 수 있는 것을 처음부터 지금 화면까지. 이미 받은 것은 참가자가 건너뛴다. `have`의 섞기에서
   * 오간 큰 것은 뺀다
   */
  private missedBy(
    seat: number,
    guest: GuestSeat,
    have: readonly unknown[] = [],
  ): (HostMessage<View, Event, ActionT> | FairMessage)[] {
    const { match, fair } = this;
    if (!match && !(this.preparing && this.commitments.length > 0)) return [];
    const whole = new Set(have);
    const lacks = ({ message }: { message: FairMessage }) =>
      !(HEAVY.has(message.k) && whole.has(fairDealOf(message)));
    const proofCommits = this.fpLog.commits.filter(lacks);
    return [
      // 끊긴 사이 자리가 바뀌었을 수 있고, 시작을 들은 때의 자리를 끝까지 기억하니 지금 자리부터 알린다.
      { t: "lobby", lobby: this.lobby() },
      {
        t: "started",
        // 값을 기다리는 사이 나간 사람 것은 뺀다. 그 자리는 이미 컴퓨터 자리라고 알렸다.
        commitments: this.commitments.filter(
          (c) => c.seat === 0 || this.guests.has(c.seat),
        ),
      },
      ...(fair
        ? ([
            {
              t: "seed",
              reveals: this.reveals(),
              commitments: this.commitments,
            },
            // 끊긴 동안 오간 멘탈 포커 메시지와 걸음별 사건
            { t: "fpRelay", items: this.fpLog.items.filter(lacks) },
            // 증명 약속은 커서 증명 줄로 따로 보낸다. 늦거나 없어도 게임은 이어진다.
            ...(proofCommits.length > 0
              ? [{ t: "fpRelay" as const, items: proofCommits }]
              : []),
            { t: "fpHistory", items: [...fair.history] as never },
            ...(guest.direct ?? []).filter(
              (message) => fairGameOf(message) === this.gameNo,
            ),
          ] satisfies (HostMessage<View, Event, ActionT> | FairMessage)[])
        : []),
      ...(match
        ? ([
            {
              t: "snapshot",
              view: match.viewFor(seat),
              events: [],
              resync: true,
              mine: this.mineOf(match, seat),
              ...(this.stopReport ? { stopped: this.stopReport } : {}),
            },
            // 공개한 판 끝 기록이 이 사람에게만 가지 못했을 수 있다. 받지 못한 채 방장이 나가면 숨긴 것으로 보인다.
            ...(this.audited ? [this.auditMessage(match)] : []),
          ] satisfies HostMessage<View, Event, ActionT>[])
        : []),
    ];
  }

  /** `quit`이면 스스로 나간 것이다(끊긴 것이 아니다). 그 연결의 자리가 있었으면 true */
  private onPeerLeave(peerId: string, quit = false): boolean {
    const silentFrom = this.clock.now() - CALL_ANSWER_MS;
    const calledAt = this.called.get(peerId);
    if (calledAt !== undefined && calledAt <= silentFrom)
      this.fellSilent(peerId);
    this.returners.delete(peerId);
    this.called.delete(peerId);
    return this.dropSeat(peerId, quit);
  }

  /** 이 연결로 앉은 사람이 끊겼거나(`quit`이면 스스로) 나갔다. 그 자리가 있었으면 true */
  private dropSeat(peerId: string, quit: boolean): boolean {
    // 나간다는 말은 연결이 끊긴 것보다 늦게 닿을 수 있다. 그 뒤에 새로 이어진 연결의 말은 아니다(`dropped.peerId`를 비움).
    const left = [...this.guests].find(
      ([, g]) =>
        g.peerId === peerId ||
        (quit && g.peerId === null && g.dropped?.peerId === peerId),
    );
    if (!left) return false;
    this.leaveSeat(...left, peerId, quit);
    return true;
  }

  /** 자리의 사람이 끊겼거나 스스로 나갔다 */
  private leaveSeat(
    seat: number,
    guest: GuestSeat,
    peerId: string,
    quit: boolean,
  ): void {
    const silentFrom = this.clock.now() - CALL_ANSWER_MS;
    if (
      guest.backAt !== undefined &&
      guest.backAt <= silentFrom &&
      guest.commit === ""
    )
      this.silent.add(guest.token);
    guest.peerId = null;
    guest.standInTimer?.();
    if (quit) delete guest.dropped;
    else guest.dropped = { peerId, at: this.clock.now() };
    // 이 사람의 확인만 기다리던 접기가 있으면 여기서 접힌다
    if (quit) this.noteCheck(seat, false);
    if (this.dealing()) {
      if (quit)
        this.foldWithout({ ...this.friendAt(seat, guest), why: "left" });
      else this.foldLater(seat, guest);
    } else if (!this.match) {
      // 시작 전에 나가면 자리를 비운다. 시작하는 중에 끊긴 사람은 곧 돌아올 수 있어 자리를 둔다. 준비하다 새로고침한
      // 방에서 아직 앞 게임에 있는 사람과, 시작하지 못하고 멈춘 방에서 끊긴 사람도 같다.
      if (quit || !(this.preparing || guest.ending || this.folded))
        this.vacate(seat);
    } else if (!this.fair) this.standInLater(seat, guest);
    this.updateVote();
    this.broadcastLobby();
  }

  private vacate(seat: number): void {
    this.guests.delete(seat);
    this.names.delete(seat);
    this.comers.delete(seat);
  }

  /**
   * 돌아오지 않으면 컴퓨터가 대신 두게 한다. 멘탈 포커 판은 그 사람 카드를 아무도 열 수 없어 컴퓨터가 대신 둘 수 없다
   */
  private standInLater(seat: number, guest: GuestSeat): void {
    guest.standInTimer = this.clock.after(this.standInDelayMs, () =>
      this.match?.setStandIn(seat, true),
    );
  }
}

/**
 * 접기 전에 누가 했는지 확인하는 기기를 기다리는 상한. 기기는 60초 안에 확인을 마치므로(`FairDevice`의 `proofTimeoutMs`
 * 두 배), 그 답이 오가는 시간까지 넉넉히 둔다
 */
export const CHECK_WAIT_MS = 70_000;

/** 부른 사람이 이만큼 답하지 않다가 끊기면, 끝까지 기다린 것과 같이 본다. 이미 끊긴 줄 모르고 부른 사람은 이보다 먼저 끊긴다 */
const CALL_ANSWER_MS = 10_000;

/** 앞서 불렀을 때 제때 답하지 않은 사람을 기다리는 시간. 여럿이어도 부른 때부터 함께 잰다 */
const SILENT_WAIT_MS = 3_000;

/** 문제를 찾아 첫 판을 더 나누지 않는다 */
const DEAL_STOPPED = "첫 판을 나누다 멈췄어요.";

/** 참가자에게 보내는 접은 까닭. 이름은 참가자 기기가 아는 것으로 보인다 */
const withoutName = ({ name: _, ...folded }: FoldedNotice): Folded => folded;

type Friend = Omit<MissingFriend, "why">;

/** 이 사람이 지금 게임을 따라오지 못한다: 끊겼거나, 돌아왔지만 놓친 것을 아직 다 보내지 못했다 */
function isAway(guest: GuestSeat): boolean {
  return guest.peerId === null || guest.catchingUp === true;
}
