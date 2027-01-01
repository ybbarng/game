import type { Clock } from "@game/fair-play";

import type { KitClaims } from "@/game/kit";
import {
  boardStatus,
  CLAIM_RULES,
  type ClaimHeld,
  type ClaimMessage,
  type ClaimPing,
  type ClaimRules,
  type ClaimsResolved,
  claimGameNo,
  claimIdOf,
  compareClaims,
  isClaimWire,
  parseClaim,
  parseResolved,
  type ResolvedClaim,
  resolveClaimBatch,
} from "./claim";
import {
  allowedRt,
  type ClaimRaceSpec,
  RACE_CHECK_MARGIN_MS,
  RACE_GATHER,
  RACE_GATHER_DEFAULT_MS,
  RACE_SLACK_MS,
  type RaceItem,
  raceArrange,
  raceGroups,
  raceSettle,
} from "./claim-race";
import { randomId, type Transport } from "./transport";

/** 청구 기억(아이디 목록 등)의 상한. 넘치면 오래된 것부터 지운다 */
const MAX_REMEMBERED = 512;

/** 방장이 새로고침에 대비해 남기는 청구 아이디 수. 여덟 자리가 세 판에 두 번씩 낸 것보다 많다 */
const MAX_KEPT_IDS = 64;

/** 방장이 새로고침해도 이어 쓸 것(`ClaimHub.kept`). 모두에게 보이는 판과 발표한 청구 아이디뿐이다 */
export interface ClaimsKept {
  /** 다음 묶음 번호 */
  batch: number;
  /** 최근 판 번호와 공개 판 */
  boards: [seen: number, board: unknown][];
  /** 발표한 청구 아이디와 그 판 번호 */
  ids: [id: string, seen: number][];
}

/** 2층 앱 핑 간격(ms)과 상대마다 남기는 왕복 표본 수 */
export const RACE_PING_MS = 2_000;
const RTT_SAMPLES = 20;
/** "최근 최대"를 볼 표본 수 */
const RTT_RECENT = 5;

/** 2층 참가자가 첫 화면을 받은 뒤 방장에게 핑을 보내는 간격(ms). 촘촘할수록 반응 시간의 두 끝(`checkRace`)이 좁다 */
export const HOST_PING_MS = 500;
/** 답이 오지 않은 것까지 기억하는 핑 수(참가자의 2분쯤) */
const MAX_PINGS = 256;
/** 뒤 핑의 답까지 이만큼 걸렸으면 앞 핑의 답은 막힌 연결에서 사라진 것일 수 있다(연결은 10초 막힌 말을 버린다, ms) */
export const PONG_LOST_MS = 8_000;

/** 방장이 화면을 낸 뒤 자기 카드 열쇠를 보내기까지 봐주는 시간(ms). 실제 기기에서 재지 않은 어림값이다 */
export const HOST_KEY_LAG_MS = 500;

/**
 * 정직한 방장이면 내 청구를 받고 이만큼 안에 발표한다(ms): 모으는 시간 상한에, 보이지 않는 탭의 시계가 1초에 한 번만
 * 울리는 것과 계산이 밀리는 것을 더했다. 더한 1.5초는 실제 기기에서 재지 않은 어림값이다
 */
export const ANNOUNCE_DUE_MS = RACE_GATHER.maxMs + 1_500;

/**
 * 두 시계로 함께 적은 때. 고른 시계(`Clock.steady`)는 잠든 동안 멈출 수 있고 날짜 시계는 도중에 고쳐질 수 있어, 사이를
 * 잴 때 둘 가운데 너그러운 쪽을 쓴다
 */
interface Stamp {
  steady: number;
  date: number;
}

const shortest = (from: Stamp, to: Stamp): number =>
  Math.min(to.steady - from.steady, to.date - from.date);
const longest = (from: Stamp, to: Stamp): number =>
  Math.max(to.steady - from.steady, to.date - from.date);

/** 화면이 방장에게서 닿은 때의 사정. 카드를 여느라 늦게 보여도 이것으로 셈한다 */
export interface ScreenArrival {
  at: Stamp;
  /** 그때까지 방장과 끊긴 횟수 */
  losses: number;
  /** 그때까지 새로고침한 방장이 앞 판으로 돌아온 횟수 */
  rewinds: number;
}

/**
 * 방장이 말한 판 번호의 화면이 아직 없으면, 그 뒤 방장의 말이 `AHEAD_STEP_MS`보다 벌어져 이만큼 더 닿을 때까지
 * 기다린다. 시간만 재면 멈춘 연결이나 잠들었다 깨어난 탭에서 정직한 방장을 짚는다. 실제 연결에서 잰 값과 여유는
 * docs/42 17-3
 */
export const AHEAD_STEPS = 3;
export const AHEAD_STEP_MS = 1_000;

/** 방장이 말했지만 화면이 아직 닿지 않은 판 번호 */
interface Ahead {
  board: number;
  /** 세기 시작한 때. 이때 그 판의 화면은 이미 방장의 줄에 서 있다 */
  since: number;
  /** 그 뒤 벌어져 닿은 방장의 말 수와 마지막으로 센 때 */
  steps: number;
  last: number;
}

/**
 * 참가자가 본 방장과의 연결. 끊김(`lost`) → 방장이 다시 맞아 줌(`back`) → 첫 화면이 옴(`steady`)
 *
 * - `lost`: 청구를 보내지 않는다. 새로고침한 기기도 여기서 시작한다.
 * - `back`: 청구와 발표가 오간다. 끊긴 사이 나온 판은 아직 못 받았을 수 있다.
 */
type HostLine = "steady" | "lost" | "back";

/** 넣은 순서가 오래된 것부터 지워 크기를 맞춘다 */
function trim<K>(items: Map<K, unknown> | Set<K>, max: number): void {
  while (items.size > max) {
    const oldest = items.keys().next().value as K;
    items.delete(oldest);
  }
}

/** 두 청구가 글자까지 같나. 모두 `parseClaim`을 거쳐 칸의 차례가 같다 */
function sameClaim(a: ClaimMessage, b: ClaimMessage): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 발표의 순서를 가리지 못한 까닭. 이름은 알리는 함수(`ClaimHubOptions`)와 같다 */
export type OrderDoubt = "rejudged" | "unordered";

/** 참가자가 발표를 언제 들었나: 지금 연결에서(`current`), 그 뒤 방장이 새로고침하지 않았다(`sameHost`) */
interface Told {
  current: boolean;
  sameHost: boolean;
}

interface EarlyResolved extends Told {
  resolved: ClaimsResolved;
}

export interface ClaimHubOptions<View> {
  transport: Transport;
  /** 게임 키트 id(`ClaimMessage.game`) */
  game: string;
  // biome-ignore lint/suspicious/noExplicitAny: 행동·청구 모양은 게임마다 다르다
  spec: KitClaims<View, any, any, any, any>;
  /** 방장은 묶음을 닫아 판정해 발표하고, 참가자는 발표를 맞춰 본다 */
  role: "host" | "guest";
  /** 묶음 창·이의 유예를 재는 시계. 시험은 ManualClock */
  clock: Clock;
  /** 내 자리(아직 없으면 null) */
  mySeat(): number | null;
  /** 연결 아이디 → 자리(방장 연결은 0). 모르면 null */
  seatOfPeer(peerId: string): number | null;
  /** 내가 지금 하는 게임의 번호. 한 판 더로 넘어갈 때 `reopen`과 함께 바뀐다 */
  gameNo(): number;
  /** 방장: 발표한 묶음을 엔진에 넣는다 */
  apply?(resolved: ClaimsResolved): void;
  /** 참가자: 발표가 내가 받은 청구·내 계산과 다르다(부정 알림으로 이어진다) */
  object(seat: number | null, reason: string): void;
  /** 참가자: 발표의 반응 시간이 내가 잰 때와 맞지 않는다. 연결 탓인지 방장 탓인지 가리지 못한다 */
  unsure?(): void;
  /** 참가자: 받은 청구가 발표됐는지 확인하지 못했다 */
  unannounced?(): void;
  /** 참가자: 새로고침한 방장이 내가 본 것과 다른 판에서 판정했다 */
  rejudged?(): void;
  /** 참가자: 발표의 순서를 맞춰 보지 못했다 */
  unordered?(): void;
  /** 참가자: 방장의 연결 아이디. 모르면 핑을 모두에게 보낸다 */
  hostPeer?(): string | null;
  /** 참가자: 내 화면이 가려져 있나 */
  hidden?(): boolean;
  /**
   * 참가자: 발표의 판 번호(`at`)가 내 마지막 판과 정확히 같아야 하나. 일반 방은 화면이 바로 오므로 true.
   * 화면을 미루는 방(멘탈 포커)은 false로 두고, 줄여 말한 것(`at` < 내 판)은 바로, 늘려 말한 것은 그 판의 화면이
   * 끝내 오지 않을 때 짚는다(`noteAhead`)
   */
  strictAt?(): boolean;
  /**
   * 참가자: 새로고침 뒤 다시 들어온 기기다(방 토큰이 있었다). 그러면 새로고침 전에 낸 내 청구 아이디를 모르므로,
   * 이 통로가 처음 본 판까지의 "내 자리 청구"는 모름으로 보고 가짜 청구 이의를 내지 않는다
   */
  resumed?: boolean;
  /** 청구 아이디의 난수 만들기(시험이 정한 값으로) */
  newId?(): string;
}

/** 내 행동 바로 앞에 보낸 핑. `nth`는 그 행동이 기록에 들면 내 몇 번째인가 */
interface Asked {
  n: number;
  nth: number | undefined;
}

/** 받은 청구 하나(참가자가 이의 판단에 쓴다) */
interface Received {
  claim: ClaimMessage;
  /** 방장이 낸 청구: 그 앞에 방장이 답한 마지막 핑을 보낸 때. 방장은 그 뒤에 청구를 보냈다. 모르면 null */
  after: Stamp | null;
  /** 내 청구: 청구 바로 뒤에 보낸 핑의 번호. 이 핑이나 그 뒤 핑에 답했으면 방장은 청구도 받았다. 남의 청구는 null */
  ping: number | null;
  /** 방장이 청구를 받은 것을 안 때. 남의 청구는 낸 사람이 알려 준다(`ClaimHeld`) */
  heldAt: Stamp | null;
  /** 받은 것을 안 뒤로 발표했어야 할 때(`dueMs`)도 지났다 */
  due: boolean;
  /** 발표했어야 할 때가 지난 뒤에 방장이 답했다. `board`는 그때 방장의 판 번호(답에 없으면 null) */
  overdue: { board: number | null } | null;
  /** 유예가 지났는데 방장이 답하지 않아, 빠뜨렸다고 하지 않고 기다린다 */
  waiting: boolean;
  /** 기다리다 보낸 핑의 번호. `last`면 이 답을 받고도 발표가 없을 때 빠뜨린 것으로 본다 */
  probe: { n: number; last: boolean } | null;
  /** 발표에서 보았다 */
  announced: boolean;
  /** 방장과 끊긴 때에 걸쳐 있다: 발표를 놓쳤을 수 있어 빠뜨림 이의를 내지 않는다 */
  excused: boolean;
  /** 남의 청구: 방장과 다시 이어지기 전에 낸 것일 수 있다. 발표가 없으면 확인하지 못했다고만 남긴다 */
  maybeBefore: boolean;
  /** 이의 유예 타이머를 끄는 함수 */
  cancel: (() => void) | null;
}

/**
 * 청구 통로(docs/43 4-1 `ClaimHub`, 모든 게임 공통). 서버 없이 방 안에서 합의한다(0-1).
 *
 * - 청구는 **모두에게 직접**(`transport.send` 대상 없이) 보낸다. 방장만 받으면 방장이 빼도 아무도 모른다.
 * - 방장은 첫 청구를 받은 뒤 `windowMs`가 지나면 묶음을 닫고 `resolveClaimBatch`로 판정해 발표한 뒤 엔진에 넣는다.
 * - 참가자는 발표를 자기가 받은 청구와 자기가 본 판으로 다시 계산해 맞춰 본다. 다르면 이의(`object`):
 *   직접 받은 청구를 방장도 받았고 발표할 때가 지났는데 발표에 없음(`answered`·`probeOther`), 내용이 다름, 내가 보내지
 *   않은 내 청구, 순서·판정이 다름, 판 번호(`at`)를 줄이거나 부풀려 말함(`noteAhead`), 발표를 미뤄 내 청구를 "늦음"으로
 *   만듦(`checkStaleDelay`), 확인 요청에 답하지 않음(`acted`).
 * - 기억(받은 청구·발표 사본)은 발표로 정리되면 지우고, 판정에 쓸 판보다 한참 옛 판(`keepBoards`)이면 지운다. 내가 낸
 *   청구는 게임이 끝날 때까지 남긴다.
 * - 각 기기는 판 번호마다 공개 판(`KitClaims.board`)을 남긴다(`observe`). 판정은 늘 청구의 `seen` 판 기준이다.
 */
export class ClaimHub<View = unknown> {
  readonly rules: ClaimRules;
  private readonly options: ClaimHubOptions<View>;
  /** 판 번호 → 공개 판(최근 몇 판만) */
  private readonly boards = new Map<number, unknown>();
  /** 판 번호 → 이 기기가 그 판을 처음 본 때 */
  private readonly shownAt = new Map<number, Stamp>();
  /** 참가자: 방장의 카드 열쇠를 기다리느라 늦게 본 판 → 기다린 시간(ms) */
  private readonly keyWaits = new Map<number, number>();
  /** 참가자: 방장이 핑에 답하며 말한 판 번호 → 그 가운데 마지막 핑. 그 핑을 보낸 때 방장은 아직 다음 판을 내지 않았다 */
  private readonly askedOn = new Map<number, { n: number; sent: Stamp }>();
  /** 참가자: 방장이 답한 핑 가운데 마지막 것(줄을 선 핑은 뺀다) */
  private lastAsked: { n: number; sent: Stamp } | null = null;
  /** 참가자: 방장과 마지막으로 끊긴 때까지 본 판. 새로고침한 방장은 이 판을 돌아와서 다시 본다 */
  private seenAtLoss: number | null = null;
  /** 참가자: 방장과 다시 이어진 때까지 닿은 판과, 그 뒤 처음 보낸 핑의 번호. 끊긴 적이 없으면 null */
  private back: { seen: number; ping: number } | null = null;
  /** 참가자: 다시 이어진 뒤 보낸 핑에 답한 연결. 이 뒤로 오는 청구는 다시 이어진 뒤에 낸 것이다 */
  private readonly heardBack = new Set<string>();
  /**
   * 참가자: 연결 아이디가 바뀐 방장(새로고침)의 첫 화면을 기다린다. 그 앞에 온, 내가 본 판보다 앞 판의 발표는 그 화면이
   * 닿은 뒤에 본다. 아니면 null
   */
  private early: EarlyResolved[] | null = null;
  /** 참가자: 그 첫 화면 앞에 본 발표 */
  private seenEarly: ClaimsResolved[] = [];
  /** 참가자: 지금까지 받은 발표의 가장 뒤 판 */
  private judgedAt = Number.NEGATIVE_INFINITY;
  /** 참가자: 새로고침한 방장이 그 전에 말한 가장 뒤 판(발표한 판이나, 화면이 닿지 않은 판) */
  private toldBefore = Number.NEGATIVE_INFINITY;
  /**
   * 참가자: 새로고침한 방장이 돌아온 가장 앞 판(`to`)과, 그 전에 닿은 가장 뒤 판(`from`), 그때 잊은 판들.
   * 앞 판으로 돌아온 적이 없으면 null
   */
  private rewound: {
    to: number;
    from: number;
    boards: Map<number, unknown>;
  } | null = null;
  private rewinds = 0;
  /** 참가자: 새로고침한 방장과 다시 이어진 첫 화면의 판. 그보다 앞 판은 방장이 다시 뒀을 수 있다 */
  private replayedTo: number | null = null;
  /** 참가자: 도중부터 본 판 → 한 장인 사람이 앞서 본 것과 달랐는가. 누가 한 장으로 시작했는지 모른다 */
  private readonly midway = new Map<number, boolean>();
  /** 참가자: 받은 화면의 글자 → 그 판 */
  private readonly screens = new Map<string, number>();
  /** 참가자: 그런 판의 발표 순서를 모두 맞춰 본 결과(`ordered`) */
  private ordering: Promise<OrderDoubt | null> = Promise.resolve(null);
  /** 참가자: 화면을 낸 방장이 핑 답에 판 번호를 싣지 않았다 */
  private boardless = false;
  /** 참가자: 닿은 화면의 가장 뒤 판(아직 보이지 않은 것도) */
  private arrivedSeen: number | null = null;
  /** 참가자: 방장과 끊긴 횟수 */
  private losses = 0;
  /** 참가자: 방장이 말했지만 화면이 아직 닿지 않은 판 번호들 */
  private ahead: Ahead[] = [];
  /** 참가자: 방장과의 연결 */
  private line: HostLine;
  private latest: number | null = null;
  /** 이 통로가 처음 본 판 번호(새로고침 뒤 "모름"의 경계) */
  private first: number | null = null;
  /** 이미 본 청구 아이디 → 그 청구의 판 번호(같은 청구를 두 번 세지 않는다, 옛 판이면 지운다) */
  private readonly seenIds = new Map<string, number>();
  /** 방장: 닫지 않은 묶음 */
  private pending: ClaimMessage[] = [];
  private windowTimer: (() => void) | null = null;
  private batch = 0;
  /** 참가자: 받은 청구 중 아직 발표에서 보지 못한 것(아이디 → 청구). 발표에서 보거나 유예가 끝나면 지운다 */
  private readonly received = new Map<string, Received>();
  /**
   * 참가자: 발표에서 보았지만 직접은 아직 받지 못한 청구(아이디 → 발표 속 사본). 청구가 발표보다 늦게 오면
   * 이것과 견주고 지운다
   */
  private readonly announced = new Map<string, ClaimMessage>();
  /** 이 게임에서 내가 낸 청구(아이디 → 보낸 그대로). 발표가 언제 와도 내가 보낸 것과 견준다 */
  private readonly mine = new Map<string, ClaimMessage>();
  /** 같은 이의를 되풀이하지 않는다 */
  private readonly objected = new Set<string>();
  private readonly resolvedListeners = new Set<
    (resolved: ClaimsResolved) => void
  >();
  private readonly heardListeners = new Set<
    (resolved: ClaimsResolved) => void
  >();
  private closed = false;
  /** 2층(반응 시간 겨루기). 없으면 1층만 */
  private readonly race: ClaimRaceSpec | null;
  /** 연결 → 앱 핑 왕복 표본(뒤가 최근) */
  private readonly rtts = new Map<string, number[]>();
  /** 보낸 핑 번호 → 보낸 때, 방 메시지 줄에 세웠나, 보낼 때 방장의 화면을 받아 둔 채 이어져 있었나 */
  private readonly pings = new Map<
    number,
    { sent: Stamp; ordered: boolean; shown: boolean }
  >();
  /** 참가자: 보낸 차례로 답이 올 핑 가운데 아직 답이 없는 것(번호 → 보낸 때) */
  private readonly unheard = new Map<number, Stamp>();
  /** 참가자: 방장이 핑 답에 실은 마지막 판 번호 */
  private saidBoard: number | null = null;
  /** 참가자: 방장이 답을 건너뛰었다. 같은 게임의 다음 화면이 오면 알린다(끝난 게임의 핑에는 답하지 않는다) */
  private skipped = false;
  private pingSeq = 0;
  private pingTimer: (() => void) | null = null;
  /** 참가자: 내 행동 바로 앞에 보낸 핑 가운데 답도, 그 행동이 든 화면도 아직인 것(보낸 차례대로) */
  private asked: Asked[] = [];
  /** 참가자: 바로 앞 행동의 핑이 답 없이 지나갔으면 그 번호 */
  private unanswered: number | null = null;
  /** 참가자: 내 마지막 외침 뒤에 보낸 핑. 이것이나 그 뒤 핑에 방장이 답하면 null(발표가 먼저 와도 남는다) */
  private shoutPing: number | null = null;
  /** 방장: 청구 아이디 → 받은 때(`steady`)와 보낸 연결(내 것은 null) */
  private readonly arrivals = new Map<
    string,
    { at: number; from: string | null }
  >();
  /** 방장: 마지막에 발표한 청구들(아이디 → 판 번호) */
  private readonly landed = new Map<string, number>();
  /** 방장: 발표를 차례대로(겨루기 순서 계산은 함께 뽑기로 기다릴 수 있다) */
  private announcing: Promise<void> = Promise.resolve();

  constructor(options: ClaimHubOptions<View>) {
    this.options = options;
    this.resumed = options.resumed === true;
    this.line = this.resumed ? "lost" : "steady";
    this.rules = { ...CLAIM_RULES, ...(options.spec.rules ?? {}) };
    this.race = options.spec.race ?? null;
    options.transport.onMessage((message, from) => {
      if (!this.closed && isClaimWire(message)) this.receive(message, from);
    });
    if (this.race) this.schedulePing();
  }

  /** 뛰지 않는 시계. 기다린 시간은 이것으로 잰다 */
  private now(): number {
    const { clock } = this.options;
    return clock.steady?.() ?? clock.now();
  }

  private stamp(): Stamp {
    return { steady: this.now(), date: this.options.clock.now() };
  }

  /** 2층: 방 안 앱 핑을 드물게 보낸다(서버로 보내지 않는다, docs/43 0-1) */
  private schedulePing(): void {
    // 첫 화면을 받기 전(대기실)에는 잴 반응 시간이 없다
    const often = this.options.role === "guest" && this.arrivedSeen !== null;
    const every = often ? HOST_PING_MS : RACE_PING_MS;
    this.pingTimer = this.options.clock.after(every, () => {
      if (this.closed) return;
      this.ping();
      this.schedulePing();
    });
  }

  /** 참가자: 방장과 다시 이어진 뒤 아직 새 판이 닿지 않았다 */
  private get onBackBoard(): boolean {
    return this.back !== null && (this.arrivedSeen ?? 0) <= this.back.seen;
  }

  /**
   * 방장은 모두에게, 참가자는 방장에게 묻는다. 방장과 다시 이어진 참가자는 새 판이 닿을 때까지 모두에게 묻는다: 남의
   * 청구가 다시 이어진 뒤에 낸 것인지 안다(`heardBack`). 늦게 이어지는 사람도 있어 한 번만 묻지 않는다
   */
  private ping(): void {
    const { hostPeer, hidden, transport } = this.options;
    const ping = this.nextPing();
    const asked = this.pings.get(ping.n);
    if (this.options.role === "guest" && asked?.shown && !hidden?.()) {
      this.unheard.set(ping.n, asked.sent);
      trim(this.unheard, MAX_PINGS);
    }
    const to = this.onBackBoard ? null : hostPeer?.();
    transport.send(ping, to ?? undefined, (peer) => {
      if (this.options.seatOfPeer(peer) === 0) this.unheard.delete(ping.n);
    });
  }

  /** 참가자: 줄을 서지 않은 핑의 답이 왔다. 답은 보낸 차례로 오므로, 앞 핑의 답이 없으면 방장이 건너뛴 것이다 */
  private noteOrder(n: number, board: number | null): void {
    const now = this.stamp();
    // 판 번호가 줄었으면 방장은 앞 게임을 닫고 새 게임을 열었을 수 있다
    const same = board !== null && board >= (this.saidBoard ?? 0);
    for (const [asked, sent] of this.unheard) {
      if (asked > n) break;
      this.unheard.delete(asked);
      if (asked < n && same && longest(sent, now) < PONG_LOST_MS)
        this.skipped = true;
    }
    this.saidBoard = board;
  }

  private nextPing(ordered = false) {
    const n = this.pingSeq++;
    const shown = this.arrivedSeen !== null && !this.behind;
    this.pings.set(n, { sent: this.stamp(), ordered, shown });
    trim(this.pings, MAX_PINGS);
    return {
      v: 1,
      kind: "claim-ping",
      game: this.options.game,
      n,
      ...(ordered ? { ordered } : {}),
    } satisfies ClaimPing;
  }

  /** 참가자: 방장이 핑에 답해야 알 수 있는 것이 남았다(외침을 받았나, 발표를 미루나, 말한 판이 있나) */
  private get checking(): boolean {
    if (this.objected.has("deaf")) return false;
    if (this.shoutPing !== null || this.ahead.length > 0) return true;
    return [...this.received.values()].some(
      (r) => r.ping !== null || r.heldAt !== null,
    );
  }

  /**
   * 참가자: 내 행동(기록에 들면 내 `nth`번째)을 방장에게 보내기 바로 전에 부른다. 방장에게 확인할 것이 남았으면 행동과 같은
   * 줄에 서는 핑을 먼저 보낸다. 방장은 받은 차례대로 답하므로, 행동이 반영된 화면이 왔는데 이 핑의 답이 없으면 일부러
   * 답하지 않은 것이다(`acted`)
   */
  beforeAct(host: string, nth: number | undefined): void {
    if (this.closed || !this.checking) return;
    const ping = this.nextPing(true);
    this.asked.push({ n: ping.n, nth });
    if (this.asked.length > MAX_REMEMBERED) this.asked.shift();
    this.options.transport.send(ping, host);
  }

  /**
   * 참가자: 방장의 화면이 닿았다. `mine`은 기록에 든 내 행동 수(대신 둔 수와 시간패는 뺀 것). 외침 통로가 있는 판의
   * 방장은 모두 싣는다. 빼고 보내면 내 행동이 든 것으로 본다. 옛 방장은 답을 줄 세우지 않아 드물게 답 하나가 화면보다
   * 늦을 수 있어, 두 행동에 거푸 답이 없을 때 짚는다
   */
  acted(mine: number | undefined): void {
    const done = (a: Asked) =>
      mine === undefined || (a.nth !== undefined && a.nth <= mine);
    const last = this.asked.findLast(done);
    if (this.closed || !last) return;
    this.asked = this.asked.filter((a) => !done(a));
    if (this.unanswered !== null)
      this.raise(
        "deaf",
        0,
        "방장이 내 행동은 받으면서 확인 요청에는 두 번 이어 답하지 않았어요. 외침을 빼거나 늦췄는지 확인할 수 없어요.",
      );
    this.unanswered = last.n;
  }

  /** 방장과 새로 이어졌거나 새 게임이다: 앞에 물은 것의 답은 기다리지 않는다 */
  private forgetAsked(): void {
    this.asked = [];
    this.unanswered = null;
    this.shoutPing = null;
  }

  /** 2층: 그 연결과의 앱 핑 왕복(가장 짧은 값과 최근 최대). 표본이 없으면 null */
  rttOf(peerId: string): { min: number; recentMax: number } | null {
    const list = this.rtts.get(peerId);
    if (!list || list.length === 0) return null;
    return {
      min: Math.min(...list),
      recentMax: Math.max(...list.slice(-RTT_RECENT)),
    };
  }

  /** 2층: 방장이 첫 청구 뒤 기다리는 시간(늦게 닿는 더 빠른 청구를 기다린다) */
  private gatherMs(): number {
    let worst: number | null = null;
    for (const peer of this.rtts.keys()) {
      const r = this.rttOf(peer);
      if (r) worst = Math.max(worst ?? 0, r.recentMax);
    }
    if (worst === null) return RACE_GATHER_DEFAULT_MS;
    return Math.min(
      RACE_GATHER.maxMs,
      Math.max(RACE_GATHER.minMs, Math.round(worst + RACE_GATHER.marginMs)),
    );
  }

  /**
   * 참가자: 방장과 끊겼다. 내 연결이 알려 준 것으로만 부른다(방장의 말로 부르면 고친 방장이 언제든 핑계로 쓴다).
   * 그 앞에 받은 청구는 발표를 놓쳤을 수 있다. 다만 발표했어야 할 때가 지난 뒤에도 방장이 답했으면 놓친 것이 아니라
   * 방장이 빠뜨린 것이다. 남의 청구는 방장에게 닿은 때를 몰라 낸 사람에게 맡긴다
   */
  hostLost(): void {
    this.losses++;
    this.unheard.clear();
    this.seenAtLoss = this.arrivedSeen;
    this.back = null;
    this.heardBack.clear();
    this.line = "lost";
    this.forgetAsked();
    const me = this.options.mySeat();
    for (const [id, entry] of this.received) {
      // 유예가 지나 기다리던 것은 답을 받기 전에 끊겨 더 알 수 없다
      if (entry.waiting) this.received.delete(id);
      else entry.excused ||= entry.claim.seat !== me || entry.overdue === null;
    }
  }

  /** 방장이 청구를 받고 이만큼 안에 발표한다(ms) */
  private get dueMs(): number {
    return this.race ? ANNOUNCE_DUE_MS : this.rules.windowMs + 1_500;
  }

  /**
   * 참가자: 방장이 `sent`에 보낸 `n`번 핑에 답했다. 청구와 핑은 보낸 차례대로 닿으므로, 청구 뒤에 보낸 핑의 답은 방장이
   * 청구를 받았다는 뜻이다. 그 답을 받고 `dueMs`가 지나 보낸 핑에도 답했는데 발표가 없으면 발표를 미루는 것이다.
   * 보낸 시각이나 화면이 닿은 시각으로 재면, 청구가 가는 길만 막힌 정직한 방장을 짚는다
   */
  private answered(n: number, sent: number, board: number | null): void {
    for (const entry of this.received.values()) {
      if (entry.announced) continue;
      if (entry.probe) {
        if (n < entry.probe.n) continue;
        if (entry.probe.last) this.omitted(entry);
        else this.probe(entry, true);
        continue;
      }
      if (entry.ping === null) continue;
      if (entry.heldAt === null) {
        // 끊긴 때에 걸친 청구는 가지 못했을 수 있다: 다시 이어진 뒤의 답은 청구를 받았다는 뜻이 아니다.
        if (n < entry.ping || entry.excused) continue;
        const { claimId } = entry.claim;
        this.options.transport.send({
          v: 1,
          kind: "claim-held",
          game: this.options.game,
          claimId,
        } satisfies ClaimHeld);
        this.held(entry, () => this.ping());
      } else if (sent >= entry.heldAt.steady + this.dueMs) {
        entry.overdue ??= { board };
        if (entry.waiting) this.probe(entry, true);
      }
    }
  }

  /** 참가자: 방장이 이 청구를 받은 것을 알았다. 발표했어야 할 때가 지나도 발표가 없으면 `overdue`를 부른다 */
  private held(entry: Received, overdue: () => void): void {
    entry.heldAt = this.stamp();
    this.options.clock.after(this.dueMs, () => {
      entry.due = true;
      if (!this.closed && this.received.get(entry.claim.claimId) === entry)
        overdue();
    });
  }

  /** 참가자: 유예도 지났고, 방장이 이 남의 청구를 받아 발표했어야 할 때도 지났으면 방장에게 묻는다 */
  private probeOther(entry: Received): void {
    if (entry.waiting && entry.due && !entry.probe) this.probe(entry, false);
  }

  /**
   * 참가자: 유예가 지난 청구를 방장에게 핑으로 묻는다. 시간만 보면 길이 멈췄거나 내 탭이 잠들었던 때 정직한 방장을 짚는다.
   * 잠들었던 방장은 깨어나 밀린 핑에 먼저 답하고 바로 발표하므로, 첫 답 뒤에 한 번 더 묻는다
   */
  private probe(entry: Received, last: boolean): void {
    entry.probe = { n: this.pingSeq, last };
    this.ping();
  }

  private omitted({ claim, maybeBefore }: Received): void {
    this.received.delete(claim.claimId);
    if (maybeBefore) {
      if (this.objected.has("unannounced")) return;
      this.objected.add("unannounced");
      this.options.unannounced?.();
      return;
    }
    this.raise(
      `omit:${claim.claimId}`,
      0,
      `방장이 ${claim.seat}번 자리의 청구(${claim.seen}번 판)를 발표하지 않았어요.`,
    );
  }

  /**
   * 참가자: 방장이 판 번호를 말했다(발표나 핑 답). 방장은 화면을 보낸 뒤에 번호를 올리므로 그 판의 화면이 이미 오는 중이다.
   * 큰 메시지 뒤에 줄 선 화면은 줄을 서지 않는 말보다 늦을 수 있어, 방장의 말이 벌어져 몇 번 더 닿을 때까지 기다린다
   */
  private noteAhead(board: number): void {
    if (this.arrivedSeen !== null && board <= this.arrivedSeen) return;
    if (this.ahead.some((a) => a.board >= board)) return;
    const now = this.now();
    this.ahead.push({ board, since: now, steps: 0, last: now });
    if (this.ahead.length > MAX_REMEMBERED) this.ahead.shift();
    this.askLater();
  }

  /** 기다리는 화면이 있는 동안 방장이 말하게 핑을 보낸다 */
  private askLater(): void {
    this.options.clock.after(AHEAD_STEP_MS, () => {
      if (!this.closed && this.ahead.length > 0 && this.line !== "lost")
        this.ping();
    });
  }

  /**
   * 참가자: 방장의 핑 답이나 발표가 닿았다. 화면과 같은 줄에 서는 방 메시지는 세지 않는다(큰 메시지 바로 뒤에 기다리는
   * 화면이 올 수 있다). 같은 줄에 선 핑 답은 `asked`(핑을 보낸 때)가 판 번호를 들은 뒤일 때만 센다: 그 판의 화면이 답보다
   * 먼저 줄에 섰다. 끊긴 뒤 첫 화면을 받기 전에도 세지 않는다(놓친 것 묶음 뒤에 화면이 서 있다)
   */
  private heard(asked: number | null = null): void {
    if (this.ahead.length === 0) return;
    if (this.behind || this.arrivedSeen === null) return;
    const now = this.now();
    let counted = false;
    this.ahead = this.ahead.filter((a) => {
      if (now - a.last < AHEAD_STEP_MS) return true;
      if (asked !== null && asked < a.since) return true;
      a.last = now;
      a.steps++;
      counted = true;
      if (a.steps < AHEAD_STEPS) return true;
      this.raise(
        // 번호마다 내면 판마다 알림이 뜬다
        "ahead",
        0,
        `방장이 나오지 않은 판 번호(${a.board})를 말했어요.`,
      );
      return false;
    });
    if (counted && this.ahead.length > 0) this.askLater();
  }

  /**
   * 참가자: 끊겼던 방장이 나를 다시 맞았다. 이 뒤로 나온 판은 놓치지 않지만 놓친 것 묶음 뒤에서 기다린다.
   * `restarted`: 연결 아이디가 바뀌었다(방장이 새로고침했다)
   */
  hostBack(restarted = false): void {
    if (this.line !== "lost") return;
    this.line = "back";
    // 끊긴 사이 정직한 방장이 다음 판으로 나아갔을 수 있다
    const arrived = this.arrivedSeen ?? Number.NEGATIVE_INFINITY;
    if (this.seenEarly.some(({ at }) => at < arrived))
      this.options.rejudged?.();
    this.seenEarly = [];
    for (const before of this.early ?? []) {
      before.current = false;
      if (restarted) before.sameHost = false;
    }
    if (!restarted) return;
    const told = this.ahead.map((a) => a.board);
    // 첫 화면을 받기 전에 또 새로고침했다
    if (this.early) told.push(this.toldBefore);
    this.toldBefore = Math.max(this.judgedAt, ...told);
    this.early ??= [];
    // 돌아온 방장은 그 판까지 가지 않았을 수 있다
    this.ahead = [];
  }

  /**
   * 참가자: `before`번 판까지 닿았는데 새로고침한 방장이 `seen`번 판으로 돌아왔다. 그 뒤 판은 새로 나오므로 잊는다
   */
  private rewind(seen: number, before: number): void {
    const { boards, shownAt, keyWaits, askedOn, rewound } = this;
    const forgotten = new Map(rewound?.boards);
    for (const [board, value] of boards)
      if (board > seen && !forgotten.has(board)) forgotten.set(board, value);
    this.rewound = {
      to: Math.min(rewound?.to ?? seen, seen),
      from: Math.max(rewound?.from ?? before, before),
      boards: forgotten,
    };
    this.rewinds++;
    this.arrivedSeen = seen;
    this.latest = seen;
    for (const byBoard of [boards, shownAt, keyWaits, askedOn])
      for (const board of byBoard.keys())
        if (board > seen) byBoard.delete(board);
  }

  /** 참가자: 이 발표는 앞서 본 판으로는 맞춰 볼 수 없는가 */
  private judgedAnew({ at, entries }: ClaimsResolved): boolean {
    const { rewound } = this;
    if (!rewound) return false;
    if (at < rewound.from) return true;
    return entries.some(({ claim }) => {
      const before = rewound.boards.get(claim.seen);
      return (
        before !== undefined &&
        JSON.stringify(before) !== JSON.stringify(this.boards.get(claim.seen))
      );
    });
  }

  /** 참가자: 끊긴 뒤 방장의 지금 화면을 아직 받지 못했다 */
  private get behind(): boolean {
    return this.line !== "steady";
  }

  /**
   * 참가자: 화면이 방장에게서 닿았다. 보이는 것은 카드를 연 뒤라 늦을 수 있어, 끊김과 견줄 것은 닿은 때 정해 둔다.
   * 다시 맞아 주기 전에 닿은 화면은 끊기기 전에 보낸 것이라 끊긴 것을 끝내지 않는다
   */
  arrive(view: View): ScreenArrival {
    const at = this.stamp();
    const seen = this.options.spec.stimulusOf(view);
    const guest = this.options.role === "guest";
    const screen = guest ? JSON.stringify(view) : "";
    this.ahead = this.ahead.filter((a) => a.board > seen);
    // 처음 받은 화면이나 다시 이어진 뒤 첫 화면: 앞선 번호를 이제부터 센다
    if (
      this.ahead.length > 0 &&
      (this.arrivedSeen === null || this.line === "back")
    ) {
      for (const a of this.ahead) {
        a.since = at.steady;
        a.steps = 0;
        a.last = at.steady;
      }
      this.askLater();
    }
    const returned = this.line === "back";
    if (returned) this.line = "steady";
    const before = this.arrivedSeen;
    this.arrivedSeen = Math.max(before ?? seen, seen);
    if (returned) {
      this.back = { seen: this.arrivedSeen, ping: this.pingSeq };
      this.ping();
      const { early } = this;
      this.early = null;
      if (early) {
        // 뒤 판은 새로 나온다
        for (const board of this.midway.keys())
          if (board > seen) this.midway.delete(board);
        for (const [text, board] of this.screens)
          if (board > seen) this.screens.delete(text);
        const known = this.boards.get(seen);
        const shown = this.options.spec.board(view);
        // 한 번 다르게 나온 판은 다시 같아 보여도 다르게 둔 판이다
        const differed =
          this.midway.get(seen) === true ||
          (known !== undefined &&
            JSON.stringify(known) !== JSON.stringify(shown));
        if (differed || this.playedAgain(seen) || !this.screens.has(screen))
          this.midway.set(seen, differed);
        this.replayedTo = seen;
      } else if (![...this.screens.values()].includes(seen))
        this.midway.set(seen, false);
      if (early && before !== null && seen < before) this.rewind(seen, before);
      if (early && seen < this.toldBefore) this.options.rejudged?.();
      for (const { resolved, ...told } of early ?? [])
        this.check(resolved, told);
      for (const resolved of this.seenEarly.splice(0))
        if (resolved.at < this.arrivedSeen) this.checkAt(resolved);
    }
    if (guest) this.screens.set(screen, seen);
    if (this.skipped && before !== null && seen > before) this.noteUnsure();
    // 첫 화면부터는 촘촘히 묻는다: 걸어 둔 2초를 기다리지 않는다
    if (before === null && this.pingTimer) {
      this.pingTimer();
      this.schedulePing();
    }
    return { at, losses: this.losses, rewinds: this.rewinds };
  }

  /**
   * 화면이 닿고도 방장의 카드 열쇠를 기다리느라 보지 못한 시간. 그사이 끊겼으면 열쇠가 끊기며 사라졌을 수 있어 세지
   * 않고, 남의 열쇠를 기다린 동안도 뺀다
   */
  private keyWaitOf(
    { at, losses }: ScreenArrival,
    othersUntil: number | null,
  ): number {
    if (losses !== this.losses) return 0;
    const from = { ...at, date: Math.max(at.date, othersUntil ?? at.date) };
    return shortest(from, this.stamp());
  }

  /**
   * 판 번호가 바뀐 화면을 보면 부른다. 같은 판 번호의 판은 처음 것을 남긴다. 화면이 닿은 뒤 늦게 보면 닿은 때의 사정
   * (`arrive`)과, 방장 아닌 기기의 열쇠를 마지막으로 기다린 시각(`othersUntil`)을 함께 넘긴다
   */
  observe(
    view: View,
    arrival: ScreenArrival = this.arrive(view),
    othersUntil: number | null = null,
  ): void {
    const seen = this.options.spec.stimulusOf(view);
    const board = () =>
      JSON.parse(JSON.stringify(this.options.spec.board(view))) as unknown;
    const { rewound } = this;
    if (rewound && arrival.rewinds !== this.rewinds && seen > rewound.to) {
      // 방장이 앞 판으로 돌아오기 전에 닿은 화면이 이제 보였다
      if (!rewound.boards.has(seen)) rewound.boards.set(seen, board());
      return;
    }
    if (!this.boards.has(seen)) {
      this.keyWaits.set(seen, this.keyWaitOf(arrival, othersUntil));
      this.boards.set(seen, board());
      this.shownAt.set(seen, this.stamp());
    }
    this.first ??= seen;
    if (this.latest === null || seen > this.latest) this.latest = seen;
    this.prune();
  }

  /**
   * 방장: 새로고침해도 최근 판을 보고 낸 청구를 같은 판으로 판정하게 남길 것. 판은 「늦음」이 되지 않은 것만 남기고
   * 아이디는 발표한 것만 남긴다
   */
  kept(): ClaimsKept {
    const floor = (this.latest ?? 0) - this.rules.staleBoards;
    return {
      batch: this.batch,
      boards: [...this.boards].filter(([seen]) => seen >= floor),
      ids: [...this.landed],
    };
  }

  /** 방장: 새로고침 전에 남긴 것(`kept`)을 되살린다. 지금 판을 보기(`observe`) 전에 부른다 */
  restore({ batch, boards, ids }: ClaimsKept): void {
    this.batch = batch;
    for (const [seen, board] of boards) {
      this.boards.set(seen, board);
      // 언제 냈는지는 남기지 않는다. 적어도 돌아온 때보다는 먼저 냈다
      this.shownAt.set(seen, this.stamp());
    }
    for (const [id, seen] of ids) {
      this.seenIds.set(id, seen);
      this.landed.set(id, seen);
    }
  }

  /** 판정에 쓸 수 있는 판(`staleBoards`)보다 넉넉히 남긴다. 이보다 옛 판의 청구는 참가자가 받지도 기억하지도 않는다 */
  private get keepBoards(): number {
    return this.rules.staleBoards + 8;
  }

  /** 옛 판의 판·청구 기억을 지운다(발표로 정리된 것은 이미 지웠다). 넘치면 오래된 것부터 */
  private prune(): void {
    if (this.latest === null) return;
    const floor = this.latest - this.keepBoards;
    for (const key of this.boards.keys())
      if (key < floor) {
        this.boards.delete(key);
        this.shownAt.delete(key);
        this.keyWaits.delete(key);
      }
    for (const [screen, seen] of this.screens)
      if (seen < floor) this.screens.delete(screen);
    for (const seen of this.midway.keys())
      if (seen < floor) this.midway.delete(seen);
    for (const [id, seen] of this.seenIds)
      if (seen < floor) this.seenIds.delete(id);
    for (const [id, copy] of this.announced)
      if (copy.seen < floor) this.announced.delete(id);
    // 아직 발표되지 않은 받은 청구는 이의 유예가 끝날 때 지워진다(이의 판단에 필요하다).
    trim(this.seenIds, MAX_REMEMBERED);
    trim(this.announced, MAX_REMEMBERED);
    trim(this.objected, MAX_REMEMBERED);
    while (this.received.size > MAX_REMEMBERED) {
      const [id, entry] = this.received.entries().next().value as [
        string,
        Received,
      ];
      entry.cancel?.();
      this.received.delete(id);
    }
  }

  /** 정리하며 기억하는 청구 수(시험이 정리되는지 본다). 내가 낸 청구(`mine`)는 게임 내내 남기므로 세지 않는다 */
  memorySize(): number {
    return this.seenIds.size + this.received.size + this.announced.size;
  }

  /** 내 기기가 마지막으로 본 판 번호 */
  latestSeen(): number | null {
    return this.latest;
  }

  /**
   * 내 청구를 모두에게 보낸다. `seen`이 없으면 마지막으로 본 판. 자리나 판이 아직 없거나 방장과 끊겼으면 null.
   * 화면은 누른 시각 이전에 그려진 마지막 판을 `seen`으로 넘긴다(docs/43 2-1)
   */
  claim(
    body: unknown,
    extra: { seen?: number; rtMs?: number; hidden?: boolean } = {},
  ): ClaimMessage | null {
    const seat = this.options.mySeat();
    const seen = extra.seen ?? this.latest;
    if (this.closed || seat === null || seen === null) return null;
    // 끊긴 동안의 청구는 방장에게 가지 못하는데 다른 참가자에게만 닿으면 방장이 빠뜨린 것처럼 보인다.
    if (this.line === "lost") return null;
    if (!this.options.spec.isBody(body)) return null;
    const message: ClaimMessage = {
      v: 1,
      kind: "claim",
      game: this.options.game,
      claimId: claimIdOf(
        this.options.gameNo(),
        this.options.newId?.() ?? randomId(16),
      ),
      seat,
      seen,
      body,
      ...(extra.rtMs !== undefined ? { rtMs: extra.rtMs } : {}),
      ...(extra.hidden ? { hidden: true } : {}),
    };
    const parsed = parseClaim(message, this.options.game, (b) =>
      this.options.spec.isBody(b),
    );
    if (!parsed) return null;
    this.mine.set(parsed.claimId, parsed);
    this.options.transport.send(parsed, undefined, (peer) => {
      if (this.options.seatOfPeer(peer) === 0) this.unsent(parsed.claimId);
    });
    this.accept(parsed);
    return parsed;
  }

  /** 참가자: 내 외침이 방장에게 가지 못했다. 뒤에 보낸 핑에 답해도 외침을 받았다는 뜻이 아니니 빠뜨림을 묻지 않는다 */
  private unsent(claimId: string): void {
    this.received.get(claimId)?.cancel?.();
    this.received.delete(claimId);
  }

  /** 발표(방장은 낸 것, 참가자는 맞춰 보고 받아들인 것) */
  onResolved(listener: (resolved: ClaimsResolved) => void): () => void {
    this.resolvedListeners.add(listener);
    return () => this.resolvedListeners.delete(listener);
  }

  /** 참가자: 방장의 발표를 들은 차례대로 안다. 맞춰 보는 것은 나중일 수 있다 */
  onHeard(listener: (resolved: ClaimsResolved) => void): () => void {
    this.heardListeners.add(listener);
    return () => this.heardListeners.delete(listener);
  }

  /**
   * 더 받지 않는다. 걸린 타이머를 끈다. 방장은 닫지 않은 묶음(발표 전)을 버리고, 참가자는 받은 청구의 빠뜨림 이의를
   * 내지 않는다(판 끝에 모두가 닫아 같은 결론이 된다)
   */
  close(): void {
    this.closed = true;
    this.pingTimer?.();
    this.pingTimer = null;
    this.windowTimer?.();
    this.windowTimer = null;
    this.pending = [];
    for (const r of this.received.values()) r.cancel?.();
  }

  /**
   * 같은 방에서 새 게임을 시작할 때(한 판 더) 앞 게임의 판·청구 기억을 모두 지우고 다시 받는다.
   * 새 게임은 처음부터 이 통로로 보므로 「새로고침 뒤 모름」도 없다. 묶음 번호도 0부터
   */
  reopen(): void {
    this.close();
    this.boards.clear();
    this.shownAt.clear();
    this.keyWaits.clear();
    this.arrivedSeen = null;
    this.ahead = [];
    // 앞 게임에서 보낸 핑의 답에는 앞 게임의 판 번호가 실려 온다
    this.pings.clear();
    this.unheard.clear();
    this.skipped = false;
    this.askedOn.clear();
    this.lastAsked = null;
    this.seenAtLoss = null;
    this.back = null;
    this.early = null;
    this.seenEarly = [];
    this.judgedAt = Number.NEGATIVE_INFINITY;
    this.rewound = null;
    this.replayedTo = null;
    this.midway.clear();
    this.screens.clear();
    this.ordering = Promise.resolve(null);
    this.boardless = false;
    this.forgetAsked();
    this.latest = null;
    this.first = null;
    this.seenIds.clear();
    this.landed.clear();
    this.pending = [];
    this.batch = 0;
    this.received.clear();
    this.announced.clear();
    this.mine.clear();
    this.objected.clear();
    this.arrivals.clear();
    this.resumed = false;
    this.closed = false;
    if (this.race) this.schedulePing();
  }

  /** 새로고침 뒤 다시 들어온 통로인가(`ClaimHubOptions.resumed`, 한 판 더 뒤에는 아니다) */
  private resumed: boolean;

  private isBody = (body: unknown) => this.options.spec.isBody(body);

  private receive(message: unknown, from: string): void {
    const sender = this.options.seatOfPeer(from);
    if (sender === null) return;
    const kind = (message as { kind?: unknown }).kind;
    if (kind === "claim-ping" || kind === "claim-pong") {
      const m = message as {
        game?: unknown;
        n?: unknown;
        at?: unknown;
        ordered?: unknown;
      };
      if (m.game !== this.options.game) return;
      if (!Number.isSafeInteger(m.n)) return;
      const n = m.n as number;
      if (kind === "claim-ping") {
        // 방장은 지금 판 번호도 답한다: 참가자가 그 판까지 받았으면 핑을 보낸 때까지 놓친 판이 없다.
        const at = this.options.role === "host" ? this.latest : null;
        this.options.transport.send(
          {
            v: 1,
            kind: "claim-pong",
            game: this.options.game,
            n,
            ...(at === null ? {} : { at }),
            // 줄을 선 핑은 답도 줄을 세운다: 바로 뒤에 온 행동의 화면보다 먼저 나가야 한다.
            ...(m.ordered === true ? { ordered: true } : {}),
          },
          from,
        );
        return;
      }
      const asked = this.pings.get(n);
      if (!asked) return;
      const { sent, ordered } = asked;
      if (this.back && n >= this.back.ping) this.heardBack.add(from);
      if (this.options.role === "guest" && sender === 0) {
        const board = Number.isSafeInteger(m.at) ? (m.at as number) : null;
        this.asked = this.asked.filter((a) => a.n > n);
        if (this.unanswered !== null && n >= this.unanswered)
          this.unanswered = null;
        if (this.shoutPing !== null && n >= this.shoutPing)
          this.shoutPing = null;
        this.answered(n, sent.steady, board);
        this.heard(ordered ? sent.steady : null);
        if (board !== null) this.noteAhead(board);
        this.noteAsked(asked, n, board);
        if (this.race && !ordered) this.noteOrder(n, board);
      }
      // 줄에서 기다린 시간은 왕복이 아니다.
      if (ordered) return;
      const list = this.rtts.get(from) ?? [];
      list.push(this.now() - sent.steady);
      if (list.length > RTT_SAMPLES) list.shift();
      this.rtts.set(from, list);
      return;
    }
    if (kind === "claim-held") {
      const m = message as { game?: unknown; claimId?: unknown };
      if (m.game !== this.options.game) return;
      const entry = this.received.get(m.claimId as string);
      // 낸 사람의 말만, 청구마다 한 번 받는다.
      if (entry?.claim.seat !== sender || entry.heldAt !== null) return;
      this.held(entry, () => this.probeOther(entry));
      return;
    }
    if (kind === "claim") {
      const claim = parseClaim(message, this.options.game, this.isBody);
      // 남의 자리를 사칭한 청구는 버린다(모든 기기가 같은 연결-자리 표로 본다).
      if (!claim || claim.seat !== sender) return;
      // 한 판 더로 이미 떠난 게임의 청구가 늦게 왔다.
      const gameNo = claimGameNo(claim.claimId);
      if (gameNo !== null && gameNo < this.options.gameNo()) return;
      this.accept(claim, from);
      return;
    }
    if (this.options.role !== "guest" || sender !== 0) return;
    const resolved = parseResolved(message, this.options.game, this.isBody);
    if (!resolved) return;
    this.heard();
    this.judgedAt = Math.max(this.judgedAt, resolved.at);
    for (const l of this.heardListeners) l(resolved);
    if (this.early && resolved.at < (this.latest ?? 0)) {
      this.early.push({ resolved, current: true, sameHost: true });
      if (this.early.length > MAX_REMEMBERED) this.early.shift();
      // 발표는 들었다. 직접 받은 것은 그때 견주게 남긴다
      for (const { claim } of resolved.entries) {
        const got = this.received.get(claim.claimId);
        if (!got) continue;
        got.announced = true;
        got.cancel?.();
        got.cancel = null;
      }
      // 화면이 끝내 오지 않으면 맞춰 보지 못한다
      this.options.rejudged?.();
    } else {
      if (this.early) this.seenEarly.push(resolved);
      if (this.seenEarly.length > MAX_REMEMBERED) {
        this.seenEarly.shift();
        this.options.rejudged?.();
      }
      this.check(resolved);
    }
  }

  /** 청구 하나를 받아들인다(내 것도, 그때 `from`은 null) */
  private accept(claim: ClaimMessage, from: string | null = null): void {
    if (this.seenIds.has(claim.claimId)) {
      // 참가자: 같은 아이디로 내용이 다른 청구가 또 오면 방장 발표와 견줄 때 드러난다(첫 것을 남긴다).
      return;
    }
    // 참가자: 기억을 지운 옛 판의 청구(늦게 온 사본일 수 있다)는 받지 않는다. 방장은 그대로 받아 "늦음"으로 발표한다.
    if (
      this.options.role === "guest" &&
      this.latest !== null &&
      claim.seen < this.latest - this.keepBoards
    )
      return;
    this.seenIds.set(claim.claimId, claim.seen);
    if (this.options.role === "host") {
      this.pending.push(claim);
      if (this.race) {
        this.arrivals.set(claim.claimId, {
          at: this.now(),
          from,
        });
        trim(this.arrivals as Map<string, unknown>, MAX_REMEMBERED);
      }
      this.windowTimer ??= this.options.clock.after(
        this.race ? this.gatherMs() : this.rules.windowMs,
        () => this.flush(),
      );
      return;
    }
    const copy = this.announced.get(claim.claimId);
    if (copy) {
      // 발표가 먼저 왔다: 지금 견주고 정리한다.
      this.announced.delete(claim.claimId);
      this.compareContent(copy, claim);
      return;
    }
    const entry: Received = {
      claim,
      after: claim.seat === 0 ? (this.lastAsked?.sent ?? null) : null,
      ping: from === null ? this.pingSeq : null,
      heldAt: null,
      due: false,
      overdue: null,
      waiting: false,
      probe: null,
      announced: false,
      // 내 청구는 방장이 나를 다시 맞은 뒤에만 나가므로 방장이 발표해야 한다. 남의 청구는 끊긴 사이에 발표됐을 수 있다.
      excused: from !== null && this.behind,
      // 끊긴 사이에 발표된 청구가 이제야 닿았을 수 있다. 청구와 핑의 답은 보낸 차례대로 온다. 방장의 청구는 발표보다
      // 먼저 보내므로, 이어진 뒤에 닿았으면 발표도 그 뒤에 온다.
      maybeBefore:
        from !== null &&
        claim.seat !== 0 &&
        this.back !== null &&
        claim.seen <= this.back.seen &&
        !this.heardBack.has(from),
      cancel: null,
    };
    entry.cancel = this.options.clock.after(this.rules.graceMs, () => {
      entry.cancel = null;
      if (this.closed || entry.announced || entry.excused)
        this.received.delete(claim.claimId);
      else if (entry.overdue) this.omitted(entry);
      else {
        entry.waiting = true;
        if (from !== null) this.probeOther(entry);
      }
    });
    this.received.set(claim.claimId, entry);
    // 방장이 낸 외침은 받았는지 물을 것이 없다: 내게 닿았으면 방장은 이미 가지고 있다
    if (from !== null && claim.seat === 0)
      this.held(entry, () => this.probeOther(entry));
    this.shoutPing = entry.ping ?? this.shoutPing;
    // 내 청구는 방장이 받았는지, 발표했어야 할 때가 지났는지 핑으로 묻는다(`answered`)
    if (from === null) this.ping();
  }

  /** 방장: 묶음을 닫고 판정해 발표한다 */
  private flush(): void {
    this.windowTimer = null;
    if (this.closed || this.pending.length === 0) return;
    const claims = this.pending.splice(0, this.pending.length);
    const batch = this.batch++;
    const race = this.race;
    if (!race) {
      const at = this.latest ?? 0;
      this.announce({
        v: 1,
        kind: "claims-resolved",
        game: this.options.game,
        batch,
        at,
        entries: this.judgeBatch(claims, at),
      });
      return;
    }
    // 2층: 인정 반응 시간(경계·하한)으로 겨루기 순서를 정해 발표한다. 잡는 사람끼리 동점이면 함께 뽑기를 기다린다
    const items = claims.map((claim) => ({
      claim,
      rt: this.hostAllowed(race, claim),
    }));
    const gameNo = this.options.gameNo();
    const settled = (arranged: RaceItem[]) => {
      // 참가자는 그사이 나온 판을 이미 보았을 수 있다. 판 번호와 판정은 발표하는 때의 판으로 정한다.
      const at = this.latest ?? 0;
      const judged = new Map(
        this.judgeBatch(claims, at).map((e) => [e.claim, e]),
      );
      this.announce({
        v: 1,
        kind: "claims-resolved",
        game: this.options.game,
        batch,
        at,
        entries: arranged.map((i) => judged.get(i.claim) as ResolvedClaim),
        race: { rt: arranged.map((i) => i.rt) },
      });
    };
    this.announcing = this.announcing.then(() =>
      raceSettle(items, race.tieMs, `b${batch}`, {
        isOwner: (claim) => this.isOwner(race, claim),
        gone: () => this.closed || this.options.gameNo() !== gameNo,
        settled,
      }),
    );
  }

  private announce(resolved: ClaimsResolved): void {
    // 발표를 한 사람만 받지 못하면 그 사람은 내가 외침을 빠뜨렸다고 안다. 늦게 다시 보내면 판 번호가 옛것이라 또
    // 짚이므로, 연결을 닫고 다시 이어 끊긴 사이의 일로 다룬다.
    const { transport } = this.options;
    transport.send(resolved, undefined, (peer) => transport.cut?.(peer));
    for (const { claim } of resolved.entries)
      this.landed.set(claim.claimId, claim.seen);
    trim(this.landed, MAX_KEPT_IDS);
    for (const l of this.resolvedListeners) l(resolved);
    this.options.apply?.(resolved);
  }

  /**
   * 참가자: 내가 아는 것과 다를 수 있는 판의 발표는 순서까지 모두 맞춰 본 뒤에 안다. 가릴 수 없는 것이 있으면 그 까닭
   */
  ordered(): Promise<OrderDoubt | null> {
    return this.ordering;
  }

  /** 발표를 다 냈을 때(시험·판 끝이 기다린다) */
  settled(): Promise<void> {
    return this.announcing;
  }

  /** 그 판에서 이 청구를 낸 자리가 본인인가(판을 모르면 아니다) */
  private isOwner(race: ClaimRaceSpec, claim: ClaimMessage): boolean {
    const board = this.boards.get(claim.seen);
    return board !== undefined && race.isOwner(board, claim);
  }

  /** 방장이 인정하는 반응 시간. 내 청구는 보고 그대로(하한만), 손님 청구는 받은 시각과 왕복으로 아래 경계를 씌운다 */
  private hostAllowed(race: ClaimRaceSpec, claim: ClaimMessage): number {
    const arrival = this.arrivals.get(claim.claimId);
    this.arrivals.delete(claim.claimId);
    const shown = this.shownAt.get(claim.seen);
    if (!arrival || arrival.from === null || shown === undefined)
      return allowedRt({
        rtMs: claim.rtMs,
        elapsedMs: null,
        rttMinMs: null,
        spec: race,
      });
    return allowedRt({
      rtMs: claim.rtMs,
      elapsedMs: arrival.at - shown.steady,
      rttMinMs: this.rttOf(arrival.from)?.min ?? null,
      spec: race,
    });
  }

  private judgeBatch(claims: readonly ClaimMessage[], at: number) {
    return resolveClaimBatch({
      claims,
      at,
      rules: this.rules,
      board: (seen) => this.boards.get(seen),
      judge: (board, claim) => this.options.spec.judge(board, claim),
    });
  }

  /**
   * 참가자: 발표의 판 번호가 내가 받은 판과 맞는가. 방장 화면은 내 화면보다 늦을 수 없다. 줄여 말하면 옛 판 청구를 받아
   * 주려는 것이다. 정직한 방장도 새로고침하면 앞 판으로 돌아올 수 있다
   */
  private checkAt({ batch, at }: ClaimsResolved): boolean {
    const shown = this.latest ?? Number.NEGATIVE_INFINITY;
    const mine = this.early
      ? shown
      : Math.max(shown, this.arrivedSeen ?? shown);
    if (mine === Number.NEGATIVE_INFINITY) return true;
    // 끊긴 뒤 화면을 다시 받기 전이면 발표가 그 화면보다 먼저 올 수 있다
    const strict = !this.behind && (this.options.strictAt?.() ?? true);
    if (at >= mine && !(strict && at !== mine)) return true;
    this.raise(
      `batch${batch}:at`,
      0,
      `방장 발표의 판 번호(${at})가 내가 받은 판(${mine})과 달라요.`,
    );
    return false;
  }

  /** 참가자: 방장 발표를 맞춰 본다 */
  private check(
    resolved: ClaimsResolved,
    { current, sameHost }: Told = { current: true, sameHost: true },
  ): void {
    const tag = `batch${resolved.batch}`;
    if (this.judgedAnew(resolved)) this.options.rejudged?.();
    if (current && this.checkAt(resolved)) this.noteAhead(resolved.at);
    const claims = resolved.entries.map((e) => e.claim);
    const ids = new Set(claims.map((c) => c.claimId));
    if (ids.size !== claims.length)
      this.raise(`${tag}:dup`, 0, "방장 발표에 같은 청구가 두 번 있어요.");
    // 1층 순서는 (판, 자리, 아이디). 2층 게임은 겨루기 순서라 따로 맞춰 본다(`checkRace`)
    const ordered = [...claims].sort(compareClaims);
    if (!this.race && ordered.some((c, i) => c !== claims[i]))
      this.raise(
        `${tag}:order`,
        0,
        "방장 발표의 처리 순서가 정해진 순서와 달라요.",
      );
    const me = this.options.mySeat();
    const expected = new Map(
      this.judgeBatch(claims, resolved.at).map((e) => [e.claim.claimId, e]),
    );
    /** 2층 확인 재료: 내가 직접 받은(내 것은 보낸) 청구 */
    const direct = new Map<string, Received>();
    for (const entry of resolved.entries.values()) {
      const id = entry.claim.claimId;
      const sent = this.mine.get(id);
      if (
        entry.claim.seat === me &&
        !(sent ? sameClaim(entry.claim, sent) : this.unknownMine(entry.claim))
      )
        this.raise(
          `fake:${id}`,
          0,
          "방장 발표에 내가 보내지 않은 내 청구가 있어요.",
        );
      const got = this.received.get(id);
      if (got) {
        got.announced = true;
        got.cancel?.();
        got.cancel = null;
        this.received.delete(id);
        direct.set(id, got);
        // 내 자리로 발표된 내 청구는 위에서 보낸 것과 견줬다
        if (!sent || entry.claim.seat !== me)
          this.compareContent(entry.claim, got.claim);
        this.checkStaleDelay(entry, got);
      } else if (!this.seenIds.has(id)) {
        // 직접 받은 것이 오면 견준다(이미 받아 정리한 청구가 다시 발표된 것이면 둘 일이 없다).
        this.announced.set(id, entry.claim);
      }
      this.compareOutcome(tag, entry, expected.get(id));
    }
    if (this.race) {
      const checked = this.checkRace(this.race, resolved, direct, sameHost);
      if (claims.some((c) => this.startUnknown(c.seen, resolved.at)))
        this.ordering = Promise.all([this.ordering, checked]).then(
          ([before, found]) =>
            before === "rejudged" ? before : (found ?? before),
        );
    }
    this.prune();
    for (const l of this.resolvedListeners) l(resolved);
  }

  /** 참가자: 방장이 핑에 답했다. 반응 시간의 두 끝(`hostRtLeast`·`myRtMost`)을 재는 데 쓴다 */
  private noteAsked(
    { sent, ordered, shown }: { sent: Stamp; ordered: boolean; shown: boolean },
    n: number,
    board: number | null,
  ): void {
    // 줄을 선 답은 청구와 다른 줄이라 어느 것을 먼저 보냈는지 모른다.
    if (!ordered && n > (this.lastAsked?.n ?? -1)) this.lastAsked = { n, sent };
    if (board === null) this.boardless ||= shown;
    else if (n > (this.askedOn.get(board)?.n ?? -1)) {
      this.askedOn.delete(board);
      this.askedOn.set(board, { n, sent });
      trim(this.askedOn, MAX_REMEMBERED);
    }
  }

  /**
   * 참가자: 방장이 자기 청구에 적을 수 있는 가장 짧은 반응 시간. 방장은 내가 그 판을 보기 전에 판을 냈고, 청구 앞에 답한
   * 핑을 내가 보낸 뒤에 청구를 보냈다. 모르면 null
   */
  private hostRtLeast(
    { claim, after }: Received,
    race: ClaimRaceSpec,
  ): number | null {
    const shown = this.shownAt.get(claim.seen);
    if (!shown || !after || claim.seen <= (this.seenAtLoss ?? -1)) return null;
    return (
      shortest(shown, after) -
      race.sendDelayMs -
      RACE_SLACK_MS -
      RACE_CHECK_MARGIN_MS
    );
  }

  /**
   * 참가자: 방장이 내 청구에 인정할 수 있는 가장 긴 반응 시간. 방장은 앞 판을 말한 답의 핑을 내가 보낸 뒤에 그 판을 냈고,
   * 청구를 받은 것을 내가 알기 전에 청구를 받았다. 모르면 null
   */
  private myRtMost(
    claim: ClaimMessage,
    heldAt: Stamp,
    race: ClaimRaceSpec,
  ): number | null {
    let asked: { n: number; sent: Stamp } | null = null;
    for (const [board, ping] of this.askedOn)
      if (board < claim.seen && ping.n > (asked?.n ?? -1)) asked = ping;
    if (!asked) return null;
    const held = Math.max(
      0,
      (this.keyWaits.get(claim.seen) ?? 0) - HOST_KEY_LAG_MS,
    );
    const elapsed = longest(asked.sent, heldAt) - held - race.sendDelayMs;
    return (
      Math.max(
        elapsed - RACE_SLACK_MS,
        Math.max(claim.rtMs ?? 0, race.floorMs),
      ) + RACE_SLACK_MS
    );
  }

  /** 참가자: 발표의 반응 시간을 확인하지 못했다 */
  private noteUnsure(): void {
    if (this.objected.has("time")) return;
    this.objected.add("time");
    this.options.unsure?.();
  }

  /**
   * 2층 확인: 인정 반응 시간이 보고·하한보다 짧지 않나, 방장 자기 청구와 내 청구의 반응 시간이 핑으로 잰 두 끝 안에
   * 있나, 순서가 겨루기 순서(동점 본인 우선, 잡는 사람끼리 함께 뽑기)와 같나. 순서를 가릴 수 없으면 그 까닭을
   * 돌려준다
   */
  private async checkRace(
    race: ClaimRaceSpec,
    resolved: ClaimsResolved,
    direct: ReadonlyMap<string, Received>,
    sameHost: boolean,
  ): Promise<OrderDoubt | null> {
    const tag = `batch${resolved.batch}`;
    const info = resolved.race;
    if (!info) {
      this.raise(`${tag}:race`, 0, "방장 발표에 반응 시간이 없어요.");
      return null;
    }
    const me = this.options.mySeat();
    const now = this.stamp();
    const items: RaceItem[] = resolved.entries.map((entry, i) => {
      const claim = entry.claim;
      const rt = info.rt[i] as number;
      const reported = Math.max(claim.rtMs ?? 0, race.floorMs);
      if (rt < reported)
        this.raise(
          `${tag}:rt-low:${claim.claimId}`,
          0,
          `방장이 ${claim.seat}번 자리의 반응 시간을 보고보다 줄였어요.`,
        );
      const got = direct.get(claim.claimId);
      if (claim.seat === me && this.mine.has(claim.claimId)) {
        const most = this.myRtMost(claim, got?.heldAt ?? now, race);
        if (this.boardless || (most !== null && rt > most)) this.noteUnsure();
      }
      if (claim.seat === 0 && got) {
        const least = this.hostRtLeast(got, race);
        if (least !== null && rt < least) this.noteUnsure();
      }
      return { claim, rt, owner: this.isOwner(race, claim) };
    });
    // 내가 모르는 판에서 누가 한 장이었는지에 따라 자리가 바뀔 수 있는 외침 → 그 동점 묶음
    const loose = new Map<RaceItem, RaceItem[]>();
    const redone = new Set<RaceItem>();
    for (const group of raceGroups(items, race.tieMs))
      for (const item of group) {
        const { seen } = item.claim;
        // 그 뒤 새로고침한 방장은 그 판을 다시 뒀을 수 있다
        if (!sameHost || this.startUnknown(seen, resolved.at))
          loose.set(item, group);
        if (!sameHost || this.midway.get(seen) === true) redone.add(item);
      }
    const gameNo = this.options.gameNo();
    const arranged = await raceArrange(items, race.tieMs, `b${resolved.batch}`);
    const moved = arranged.flatMap((item, i) => {
      const told = items[i] as RaceItem;
      return item === told ? [] : [{ item, told }];
    });
    if (moved.length === 0) return null;
    if (moved.every(({ item, told }) => loose.get(item)?.includes(told))) {
      // 판정하지 않는 외침끼리는 어느 것이 먼저여도 같다
      const { staleBoards } = this.rules;
      const counted = moved.filter(
        ({ item }) =>
          boardStatus(item.claim.seen, resolved.at, staleBoards) === "ok",
      );
      if (counted.length === 0) return null;
      const doubt = counted.some(({ item }) => redone.has(item))
        ? "rejudged"
        : "unordered";
      // 그사이 새 게임이 시작됐으면 그 게임의 일이 아니다
      if (gameNo === this.options.gameNo()) this.options[doubt]?.();
      return doubt;
    }
    this.raise(
      `${tag}:race-order`,
      0,
      "방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.",
    );
    return null;
  }

  /** 참가자: `at`번 판에서 발표한 방장이 이 판에서 한 장으로 시작했다고 보는 사람이 내가 아는 것과 다를 수 있는가 */
  private startUnknown(seen: number, at: number): boolean {
    return (
      !this.boards.has(seen) ||
      // 방장도 잊은 판이다(`prune`)
      seen < at - this.keepBoards ||
      // 돌아온 방장의 첫 화면을 기다리는 동안에는 어느 판이든 그렇다
      this.early !== null ||
      this.midway.has(seen) ||
      this.playedAgain(seen)
    );
  }

  /** 참가자: 새로고침한 방장이 이 판을 다시 뒀을 수 있는가 */
  private playedAgain(seen: number): boolean {
    return this.replayedTo !== null && seen < this.replayedTo;
  }

  /**
   * 새로고침 뒤 다시 들어온 기기는 처음 본 판까지의 내 청구를 모른다(새로고침 전에 냈을 수 있다).
   * 판 번호는 줄지 않으므로 처음 본 판보다 뒤의 판에 대한 내 청구는 모두 이 통로가 낸 것이다
   */
  private unknownMine(claim: ClaimMessage): boolean {
    if (!this.resumed) return false;
    return this.first === null || claim.seen <= this.first;
  }

  /**
   * 방장이 발표를 미뤄 내 청구를 "늦음"으로 만들었나. 발표했어야 할 때가 지나 물었을 때(`answered`) 방장 판이 아직
   * 늦음이 되는 판(`seen + staleBoards + 1`)이 아니었으면, 제때 닫은 묶음에서는 늦음일 수 없다.
   * 남의 청구는 방장에게 닿은 때를 몰라 낸 사람에게 맡긴다
   */
  private checkStaleDelay(entry: ResolvedClaim, got: Received): void {
    if (entry.outcome.status !== "ignored" || entry.outcome.reason !== "stale")
      return;
    const { claim } = entry;
    const board = got.overdue?.board ?? null;
    if (board !== null && board <= claim.seen + this.rules.staleBoards)
      this.raise(
        `late:${claim.claimId}`,
        0,
        `방장이 ${claim.seat}번 자리의 청구(${claim.seen}번 판)를 늦게 발표해 늦음으로 버렸어요.`,
      );
  }

  /** 판정 비교. 내가 그 판을 기록하지 못했으면(늦게 들어옴) 판정은 건너뛴다 */
  private compareOutcome(
    tag: string,
    entry: ResolvedClaim,
    mine: ResolvedClaim | undefined,
  ): void {
    if (!mine) return;
    if (
      mine.outcome.status === "ignored" &&
      mine.outcome.reason === "unknown-board"
    )
      return;
    if (JSON.stringify(mine.outcome) !== JSON.stringify(entry.outcome))
      this.raise(
        `${tag}:judge:${entry.claim.claimId}`,
        0,
        `방장이 ${entry.claim.seat}번 자리의 청구(${entry.claim.seen}번 판)를 다르게 판정했어요.`,
      );
  }

  private compareContent(announced: ClaimMessage, direct: ClaimMessage): void {
    if (sameClaim(announced, direct)) return;
    // 방장이 바꿨는지, 청구한 사람이 사람마다 다르게 보냈는지 가릴 수 없다.
    this.raise(
      `content:${direct.claimId}`,
      null,
      `방장 발표 속 ${direct.seat}번 자리 청구가 내가 직접 받은 것과 달라요.`,
    );
  }

  private raise(key: string, seat: number | null, reason: string): void {
    if (this.objected.has(key)) return;
    this.objected.add(key);
    this.options.object(seat, reason);
  }
}
