import { createHash, createHmac } from "node:crypto";
import type { Clock } from "@game/fair-play";
import { obj, ro } from "@game/mighty-engine/josa";
import {
  acceptFrom,
  activeDirector,
  anchorBranch,
  applyRecordOps,
  checkGate,
  checkNumbers,
  checkRegistration,
  checkScheduleChange,
  checkTicketQualification,
  cloneOpsState,
  closedMessage,
  closeRound,
  decodeOperation,
  decodeRegistration,
  decodeRegistrationProof,
  decodeTicket,
  directorFingerprint,
  drandRoundForClose,
  drandTime,
  earlySealCommitMessage,
  earlySealDeadline,
  earlySealPath,
  entrantId,
  equalBytes,
  everDirector,
  fromBase64Url,
  fromHex,
  GATE_PARAMS,
  genesisHash,
  issuerKeyRequestMessage,
  isVoidRound,
  judgeRound,
  type KeyRegistration,
  ledgerId,
  ledgerMirrorPath,
  liveStart,
  matureOps,
  mirrorCommitMessage,
  newIssuerKey,
  newOpsState,
  OP_NAMES,
  OP_VERSION,
  type Operation,
  type OperationsView,
  type OpsContext,
  type OpsState,
  operationsView,
  opId,
  type PowParams,
  phaseOf,
  type QualInfo,
  qualInfoOf,
  qualLoginNonce,
  RawKeyRejected,
  type Receipt,
  type RoundRecord,
  recordHash,
  registrationContent,
  registrationRoot,
  reissueEmail,
  reissueRequestMessage,
  requiresEarlySeal,
  roundAt,
  roundTimes,
  type Schedule,
  type ScheduleEntry,
  SIGNER_NOT_DIRECTOR,
  type SignatureData,
  STAMP_LENGTH,
  scheduleFromRecords,
  schedulePending,
  sealDesignations,
  sealDigest,
  sealFingerprint,
  sealKeyAt,
  sealLogId,
  sealRoot,
  selectOperations,
  signAsSeal,
  signBlinded,
  signReceipt,
  signSealProof,
  type Ticket,
  ticketContent,
  ticketId,
  toBase64Url,
  toHex,
  verifyEntrantSignature,
  verifyRegistrationProof,
  verifyStamp,
  verifyTicketSignature,
  type WebAuthnPolicy,
} from "@game/stardraw-core";

import { GoogleTokenError, type GoogleTokenVerifier } from "./google";
import {
  BusyError,
  Counters,
  Gate,
  type GateWatch,
  ipPrefix,
  PowFailures,
} from "./limits";
import {
  type Anchor,
  AnchorExists,
  type DrandSource,
  EarlySealExists,
  type LogResult,
  noAnchor,
  type RepoFile,
  type RootLog,
} from "./outside";
import { inlinePowChecker, type PowChecker, type PowJob } from "./pow-pool";
import {
  EntryPressure,
  LATE_WINDOW,
  type PressureRecent,
  type RoundPressure,
} from "./pressure";
import { type MirrorFile, Publisher } from "./publish";
import { EntryRejects, type RejectCode } from "./rejects";
import type { ServerKey } from "./server-key";
import type { Store } from "./store";

/**
 * 회차 서버(docs/36 3절·11-1). 시각은 모두 주입한 `Clock`으로 잰다(시험은 ManualClock).
 * - 응모: 8-1 P1 순서로 싼 확인부터 한다. IP 상한 → 형식 → 앞단 작업 증명(11-31) → 등록된 열쇠 → 서명 → 열쇠당 회차 1장 → 작업 증명(Argon2, 동시 실행 제한)
 * - 봉인: 마감 시각이 지나면 응모권·등록 목록의 봉인 값을 투명성 로그에 올리고 공개한다(기한 안에 못 올리면 그 회차는 무효)
 * - 추첨: 봉인한 회차의 drand 회차 값이 나오면 회차 기록을 닫아 장부에 붙이고, 기록 해시를 앵커에 남긴다
 */

/** 봉인 값 재료(core sealDigest의 입력) */
interface SealParts {
  round: number;
  count: number;
  merkleRoot: Uint8Array;
  registrationCount: number;
  registrationRoot: Uint8Array;
}

/** 공개할 봉인 파일 글(서버 장부 `seals/N.json`과 관측 전 사본이 같은 바이트) */
function sealFileText(
  parts: SealParts,
  digest: Uint8Array,
  loggedAt: number,
  log: unknown,
): string {
  return Publisher.sealText({
    round: parts.round,
    count: parts.count,
    merkleRoot: toHex(parts.merkleRoot),
    registrationCount: parts.registrationCount,
    registrationRoot: toHex(parts.registrationRoot),
    digest: toHex(digest),
    loggedAt,
    log,
  });
}

/** 정식 회차의 관측 전 사본을 올리지 못했을 때 다시 시도하는 간격(초) */
const PENDING_RETRY = 5;

/**
 * 무효로 닫을 시험 회차의 사본을 오래 기다릴 수 없을 때의 읽기 몫(docs/36 11-79): 10분에 실패 세 번, 또는 읽는 데
 * 60초를 쓴 뒤로는 읽지 않고 닫는다(마지막 요청까지 넣으면 70초쯤)
 */
const TRIAL_READ_WINDOW = 600;
const TRIAL_READ_TRIES = 3;
const TRIAL_READ_MS = 60_000;
/** 결과가 이미 정해진 밀린 회차는 다음 회차 마감 이만큼(초) 전까지 사본을 다시 읽는다 */
const TRIAL_WAIT_MARGIN = 60;
/** 그때 다시 읽는 간격의 상한(초). 5초에서 두 배씩 늘린다 */
const TRIAL_RETRY_MAX = 30;
/** 앵커 저장소 읽기 하나의 시간 상한(초, outside.ts) */
const ANCHOR_READ_SECONDS = 10;

export interface EngineOptions {
  store: Store;
  publisher: Publisher;
  clock: Clock;
  /** 처음 일정표(장부가 이미 있으면 장부의 것) */
  schedule: Schedule;
  pow: PowParams;
  policy: WebAuthnPolicy;
  serverKey: ServerKey;
  /** 다음 관인 열쇠(관인 교체, docs/36 11-25). 장부가 정한 효력 회차부터 이 열쇠로 서명한다 */
  nextServerKey?: ServerKey;
  /**
   * 장부가 정한 관인이 지금·다음 열쇠 파일 어느 것과도 다를 때. "refuse"(기본)는 ready()가 거절해 서버가 뜨지 않는다.
   * "log"는 시작 기록에만 남긴다(운영 장부 사본을 새 관인으로 돌리는 리허설 전용, docs/36 11-49)
   */
  sealKeyMismatch?: "refuse" | "log";
  drand: DrandSource;
  rootLog: RootLog;
  anchor: Anchor;
  /** 지난 회차 사본을 채울 때 커밋 하나에 담을 글 크기 상한(바이트, 기본 2MB). 회차 하나가 넘으면 그 회차만 담는다 */
  mirrorCommitBytes?: number;
  limits: {
    entriesPerPrefixPerRound: number;
    registrationsPerPrefixPerDay: number;
    argonConcurrency: number;
    argonQueue: number;
    /** Argon2 줄에서 이보다 오래(ms) 기다리면 503으로 돌려보낸다(기본 5초, 화면이 다시 낸다, D2) */
    argonMaxWaitMs?: number;
  };
  /** 작업 증명을 어디서 계산할지(기본: 같은 스레드. 운영은 작업 스레드, pow-pool.ts) */
  powChecker?: PowChecker;
  /** 응모 앞단 작업 증명(docs/36 11-31). 없으면 받지도 요구하지도 않는다 */
  frontGate?: FrontGateOptions;
  /** 마감 뒤 봉인 값을 로그에 올리는 기한(초) */
  sealDeadline: number;
  /** drand 값을 이만큼(초) 못 받으면 알린다 */
  drandAlertAfter?: number;
  /** 서버 설정의 국장 열쇠(`STARDRAW_DIRECTOR_KEYS`, docs/36 11-12). 장부에 없으면 관인으로 지정을 싣는다 */
  directorKeys?: readonly { credentialId: Uint8Array; pub: Uint8Array }[];
  /** 국장 요청: IP 앞부분 하나당 하루 상한(기본 60) */
  directorRequestsPerPrefixPerDay?: number;
  /** 상품 자격 발급(docs/36 11-13). 없으면 도장을 찍지 않는다(응모권 v2 확인은 늘 한다) */
  qualification?: QualificationOptions;
  log?: (message: string) => void;
}

/**
 * 소속마다 신원 확인 방법(비공개 서버 설정 `STARDRAW_QUAL_AFFILIATIONS`). 장부에는 소속 이름과 방법 이름만 있고,
 * 기관 도메인은 여기에만 둔다. 방법은 소속마다 바꿔 끼운다(지금은 구글 로그인 + hd만, 나중에 신청 + 국장 승인 등)
 */
export type QualMethodConfig = { kind: "google"; domain: string };

export interface QualificationOptions {
  /** 소속 이름 → 확인 방법 */
  affiliations: ReadonlyMap<string, QualMethodConfig>;
  /** 구글 ID 토큰 확인(운영은 google.ts googleTokenVerifier, 시험은 흉내) */
  verifyGoogle?: GoogleTokenVerifier;
  /** 발급 요청: IP 앞부분 하나당 하루 상한(기본 200, 회사 NAT 기준) */
  issuesPerPrefixPerDay?: number;
}

/**
 * 응모 앞단 작업 증명(docs/36 11-31). 응모·등록 요청의 `gate`를 Argon2보다 먼저 확인한다.
 * 문제 값과 응모자 id에 묶여 있어 같은 열쇠·같은 회차의 등록과 응모가 한 답을 같이 쓴다
 */
export interface FrontGateOptions {
  /** 목표값(u32). 화면은 `/api/state`의 `gateTarget`으로 받아 푼다 */
  target: number;
  /** 계산 세기(기본 규칙의 GATE_PARAMS. 시험만 작게) */
  params?: PowParams;
  /**
   * 이 시각(초) 전까지는 `gate`가 없는 요청도 예전처럼 받는다(있으면 확인한다). 배포 직후 이미 열려 있던
   * 옛 화면이 계산한 응모를 잃지 않게 하는 유예다. 없으면 처음부터 요구한다
   */
  optionalUntil?: number;
}

/** 앞단 답이 없을 때(유예가 지난 뒤 옛 화면) */
export const GATE_MISSING_MESSAGE = "화면을 새로 고친 뒤 다시 내 주세요";

/** 요청 본문의 지문(작업 증명 실패 기억에 쓴다, D2) */
function bodyHash(...parts: Uint8Array[]): string {
  const h = createHash("sha256");
  for (const p of parts) h.update(p).update("\0");
  return h.digest("hex");
}

/**
 * 응모자에게 보일 거절. status는 HTTP 응답 번호, code는 예측서 거절 까닭 숫자(rejects.ts)에 셀 까닭
 * (몰림 숫자가 세는 거절과 예측서 밖의 요청에는 달지 않는다)
 */
export class EntryError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code?: RejectCode,
  ) {
    super(message);
  }
}

/** 국장 열쇠로 응모·등록·찾기를 하려 할 때(docs/36 11-12). 화면에 그대로 보인다 */
export const DIRECTOR_KEY_MESSAGE = "국장 패스키로는 예측할 수 없습니다";

/** 등록만 올리기(우주인 등록 직후, docs/36 11-14) */
export interface RegisterInput {
  /** encodeRegistration 바이트 */
  registration: Uint8Array;
  /** encodeRegistrationProof 바이트(그 패스키의 서명, UV) */
  proof: Uint8Array;
  /** 작업 증명에 쓴 문제 값(hex). 지금 문제 값과 다르면 다시 풀라고 409로 알린다 */
  head: string;
  /** 앞단 작업 증명 답(요청 칸 그대로, 엔진이 u32인지 본다) */
  gate?: unknown;
  ip: string;
}

export interface EntryInput {
  /** encodeTicket 바이트 */
  ticket: Uint8Array;
  /** 새 열쇠면 encodeRegistration 바이트 */
  registration?: Uint8Array;
  /** 앞단 작업 증명 답(요청 칸 그대로, 엔진이 u32인지 본다) */
  gate?: unknown;
  ip: string;
}

interface ServerStateBase {
  now: number;
  /** 지금 응모받는(또는 곧 받을) 회차. 1회차 전이면 0 */
  round: number;
  /** 닫힌 회차 수 */
  records: number;
  /** 봉인한 회차 수 */
  sealed: number;
  /** 마감이 지났는데 아직 닫지 못한 회차 수. 마감부터 추첨까지는 1, 봉인·추첨이 멈추면 다음 마감에 2가 된다(서버 감시가 본다) */
  behind: number;
  /** 장부에 실렸고 아직 효력이 생기지 않은(예고 중인) 운영 기록 수. 0이 아니면 서버 감시가 국장에게 알린다 */
  pending: number;
  /** 다음 회차 문제 값 */
  head: string;
  /** 이번 회차에 들어온 응모 수 */
  entries: number;
  /** 응모 앞단 작업 증명 목표값(docs/36 11-31). 앞단을 쓰지 않으면 없다 */
  gateTarget?: number;
  serverKey: string;
  /** 지금 회차의 단계(시험 trial, 정식 live). 화면이 시험 띠를 띄운다 */
  mode: "trial" | "live";
  /** 정식 단계 첫 회차(사슬 회차 번호). 아직 예고되지 않았으면 null */
  liveFrom: number | null;
  /**
   * 마감이 QUAL_WIN_WINDOW 안인 회차의 소속 표시가 유효한 1·2등(규칙 패키지 judgeRound 판정). 비어 있지 않으면
   * 서버 감시가 국장에게 알린다(회차와 일련번호 앞부분만, 누구인지는 모른다). 창이 지나면 저절로 빠진다
   */
  qualWins: { round: number; rank: 1 | 2; ticket: string }[];
  /** 마감이 VOID_WINDOW(24시간) 안인 무효 회차. 비어 있지 않으면 서버 감시가 알린다(D10) */
  voidRecent: number[];
  /** 닫은 기록 수 − 앵커에 남긴 수. 앵커를 쓰지 않으면 null. 1보다 크면 앵커가 밀린 것(D10) */
  anchorLag: number | null;
  /** 봉인 수 − 추첨 전 봉인 사본을 올린 수. 앵커를 쓰지 않으면 null(D10) */
  earlySealLag: number | null;
  /** 마감이 VOID_WINDOW(24시간) 안인 시험 회차 가운데 drand 전에 관측 전 사본을 올리지 못한 회차(docs/36 11-51) */
  earlySealMissed: number[];
  /** 마감이 지났는데 아직 봉인하지 못한 시간(초). 정상이면 0, 기한(3분)에 가까워지면 시각 인증이 막힌 것(D10) */
  sealOverdueSeconds: number;
  /** 자격 기간마다 발급한 소속 도장 수와 다시 발급 수(docs/36 11-27). 회사 인원보다 많으면 몰래 찍은 것일 수 있다(D10, P10) */
  qualIssued: { period: string; issued: number; reissued: number }[];
  /** qualIssued 가운데 가장 많은 발급 수 + 다시 발급 수(감시가 숫자 하나로 비교한다, 없으면 0) */
  qualIssuedMax: number;
  /**
   * 예측 몰림 숫자(docs/36 11-43): 지금 회차와 바로 앞 회차(마감이 지난 회차). 메모리에만 있어 서버를 다시 띄우면 0부터다.
   * 개인을 알 수 있는 값(IP·열쇠·예측서 id)은 없다
   */
  pressure: { current: RoundPressure; previous: RoundPressure };
}

/**
 * 감시(gatus)용 최상위 숫자(docs/36 11-43). 지금 회차와 마감이 `PRESSURE_RECENT_SECONDS`(1시간) 안에 지난 회차의 합·최댓값이라
 * 일이 생긴 뒤 적어도 한 시간은 남고(1분 감시가 놓치지 않는다), 그 뒤 저절로 0으로 돌아온다(알림 풀림).
 * 알림 기준 제안: entryBusyRecent == 0(503), entryPrefixRecent == 0(429), entryMaxWaitMsRecent < 2000(503 전 조기 경보),
 * entryLateRecent < 20(늦은 도착 급증)
 */
export type ServerState = ServerStateBase & PressureRecent;

/** 감시용 합에 넣는 지난 회차: 마감이 이 시간(초) 안에 지난 회차 */
export const PRESSURE_RECENT_SECONDS = 3600;

/** 무효 회차를 상태에 남겨 두는 시간(초) */
export const VOID_WINDOW = 24 * 3600;

/** 소속 1·2등 알림을 상태에 남겨 두는 시간(초). 감시는 비어 있다가 생기면 한 번 알리고, 빠지면 풀렸다고 알린다 */
export const QUAL_WIN_WINDOW = 72 * 3600;

export class StardrawServer {
  readonly genesis: Schedule;
  private readonly o: EngineOptions;
  private readonly counters = new Counters();
  private readonly gate: Gate;
  /** 예측 몰림 숫자(회차별, 메모리에만, docs/36 11-43) */
  private readonly pressure = new EntryPressure();
  /** 예측서 거절 까닭 숫자(회차별, 메모리에만, docs/33 11절) */
  private readonly rejects = new EntryRejects();
  /**
   * 작업 증명에서 떨어진 본문·열쇠(회차 동안, D2). 앞단이 켜지면 같은 열쇠는 한 번 떨어지면 막는다:
   * 문제 값이 바뀐 낡은 계산은 앞단에서 먼저 걸러지므로 정상 사용자는 Argon2에서 떨어질 일이 없고,
   * 공격자는 맞힌 앞단 하나로 Argon2를 한 번만 시킨다(docs/36 11-31)
   */
  private readonly powFailures: PowFailures;
  private ticking: Promise<void> = Promise.resolve();
  /**
   * 봉인 값을 계산하기 시작한 가장 늦은 회차. 응모 목록을 읽은 뒤 바깥 로그(시각 인증) 응답을 기다리는 동안
   * 들어온 응모·등록이 봉인 값과 기록을 어긋나게 해 회차가 멈추지 않도록, 이 회차까지는 넣지 않는다.
   * 서버를 다시 띄우면 0부터지만 그때는 봉인이 목록을 처음부터 다시 읽는다
   */
  private sealingFrom = 0;

  /** 작업 증명 하나 확인(운영은 작업 스레드에서, pow-pool.ts) */
  private checkPowJob(job: PowJob): Promise<boolean> {
    return (this.o.powChecker ?? inlinePowChecker).check(job);
  }

  /**
   * 응모 앞단(docs/36 11-31): Argon2보다 먼저, 지금 문제 값과 이 열쇠에 묶인 답인지 본다(한 번 계산, 1ms 안쪽).
   * 실패는 기억하지 않는다(확인이 기억보다 싸다)
   */
  private async checkFrontGate(
    pub: Uint8Array,
    gate: unknown,
    receivedAt: number,
  ): Promise<void> {
    const g = this.o.frontGate;
    if (!g) return;
    if (gate === undefined || gate === null) {
      if (g.optionalUntil !== undefined && receivedAt < g.optionalUntil) return;
      throw new EntryError(GATE_MISSING_MESSAGE, 400, "gate");
    }
    if (
      !(await checkGate(
        this.head(),
        pub,
        gate as number,
        g.target,
        g.params ?? GATE_PARAMS,
      ))
    )
      throw new EntryError("예측 확인 계산이 맞지 않습니다", 400, "gate");
  }

  /** 이 회차 요청의 줄 길이·기다림을 몰림 숫자에 적는다(docs/36 11-43) */
  private watchGate(round: number): GateWatch {
    return {
      queued: (length) => this.pressure.queued(round, length),
      waited: (ms) => this.pressure.waited(round, ms),
    };
  }

  /** Argon2 줄에서 돌려보낸 것을 세고 503 오류로 바꾼다 */
  private busy(round: number, reason: BusyError["reason"]): EntryError {
    this.pressure.add(round, reason === "timeout" ? "queueTimeout" : "busy");
    return new EntryError(new BusyError(reason).message, 503);
  }

  /** `gate.run`의 거절: 줄에서 돌려보낸 것만 세어 503으로, 나머지는 그대로 */
  private busyCatch(round: number) {
    return (err: unknown): never => {
      if (err instanceof BusyError) throw this.busy(round, err.reason);
      throw err;
    };
  }

  /** 마감 뒤 늦게 온 그 회차 예측서를 센다(마감 뒤 LATE_WINDOW초 안 도착만). 셌으면 true */
  private countLate(ticketRound: number, receivedAt: number): boolean {
    if (!Number.isInteger(ticketRound) || ticketRound < 1) return false;
    const { closesAt } = roundTimes(this.schedule(), ticketRound);
    if (receivedAt >= closesAt && receivedAt - closesAt < LATE_WINDOW) {
      this.pressure.add(ticketRound, "late");
      return true;
    }
    return false;
  }

  /** 이 회차는 더 받지 않는다(봉인했거나 봉인 값을 계산하는 중) */
  private closedFor(round: number): boolean {
    return round <= this.sealingFrom || !!this.o.store.seal(round);
  }
  /** 기록에 붙은 일정 변경을 모두 반영한 일정표(기록이 붙을 때마다 고친다) */
  private current: Schedule;
  /** drand 값을 기다리기 시작한 시각과 마지막 알림 시각 */
  private waitingDrand = new Map<number, { since: number; alerted: number }>();
  /** 닫힌 기록의 운영 기록을 모두 반영한 상태(서명까지 다시 확인하므로 띄울 때 비동기로 읽는다) */
  private ops: OpsState;
  private readonly opsReady: Promise<void>;
  /** 띄우기 전 디스크의 head.json에 있던 관인(base64url). 관인 운영 기록이 아직 없는 장부에서 대조한다 */
  private readonly publishedSeal: string | null;

  constructor(options: EngineOptions) {
    this.o = options;
    this.powFailures = new PowFailures(options.frontGate ? 1 : 3);
    this.genesis = options.store.genesis(options.schedule);
    this.current = scheduleFromRecords(this.genesis, this.records());
    this.ops = newOpsState(this.genesis);
    this.publishedSeal = options.publisher.readHead()?.serverKey ?? null;
    // 장부의 관인과 열쇠 파일을 맞춘 뒤에야 head.json을 쓴다(틀린 관인을 공개하지 않게)
    this.opsReady = this.loadOps().then(() => {
      const problem = this.sealKeyProblem();
      if (problem && this.o.sealKeyMismatch !== "log")
        throw new Error(`서버를 띄우지 않는다: ${problem}`);
      this.publishHead();
    });
    // 기다리는 쪽(ready 등)이 거절을 받는다. 아무도 기다리기 전에 거절돼도 처리하지 않은 거절로 죽지 않게
    this.opsReady.catch(() => {});
    this.gate = new Gate(
      options.limits.argonConcurrency,
      options.limits.argonQueue,
      {
        after: (ms, fn) => options.clock.after(ms, fn),
        maxWaitMs: options.limits.argonMaxWaitMs ?? 5000,
        now: () => options.clock.now(),
      },
    );
    options.publisher.genesis(this.genesis);
    this.publishBundles();
  }

  /** 지금 회차의 단계: 설정이 아니라 장부(일정표)가 정한다. 단계가 없는 일정표면 정식으로 본다 */
  get mode(): "trial" | "live" {
    const schedule = this.schedule();
    const round = roundAt(schedule, this.now()) ?? 1;
    return phaseOf(schedule, round) === "trial" ? "trial" : "live";
  }

  private records(): RoundRecord[] {
    const out: RoundRecord[] = [];
    for (let r = 1; r <= this.o.store.recordCount(); r++) {
      const record = this.o.store.record(r);
      if (record) out.push(record);
    }
    return out;
  }

  private opsContext(): OpsContext {
    const { store } = this.o;
    return {
      policy: this.o.policy,
      isEntrant: (pub, credentialId) =>
        store.isRegistered(toHex(entrantId(pub))) ||
        (credentialId !== null && store.credentialTaken(toHex(credentialId))),
    };
  }

  /** 닫힌 기록을 검사기와 같은 규칙으로 다시 읽고, 설정의 국장 열쇠 지문과 장부 상태를 기록에 남긴다(docs/36 11-12 D1) */
  private async loadOps(): Promise<void> {
    const state = newOpsState(this.genesis);
    for (const record of this.records()) {
      const problems = await applyRecordOps(state, record, this.opsContext());
      for (const p of problems)
        this.o.log?.(`${record.round}회차 기록의 운영 기록 문제: ${p.message}`);
    }
    this.ops = state;
    for (const key of this.o.directorKeys ?? []) {
      const fp = directorFingerprint(key.pub);
      const using = state.directors.some(
        (d) => equalBytes(d.pub, key.pub) && d.until === null,
      );
      const pending = state.ops.some(
        (e) =>
          e.status === "pending" &&
          e.op.kind === "director-add" &&
          equalBytes(e.op.pub, key.pub),
      );
      this.o.log?.(
        `국장 열쇠(설정) ${fp}: ${using ? "쓰는 중" : pending ? "지정 예고 중" : "다음 기록에 지정을 싣는다"}`,
      );
    }
    for (const line of this.sealReport()) this.o.log?.(line);
  }

  /** 시험용: 운영 상태를 다 읽을 때까지 */
  async ready(): Promise<void> {
    await this.opsReady;
  }

  /** 지금 시각(초) */
  now(): number {
    return Math.floor(this.o.clock.now() / 1000);
  }

  schedule(): Schedule {
    return this.current;
  }

  /** 다음 회차 문제 값 = 마지막 기록 해시(1회차는 처음 일정표 해시) */
  head(): Uint8Array {
    const n = this.o.store.recordCount();
    const last = n > 0 ? this.o.store.record(n) : null;
    return last ? recordHash(last) : genesisHash(this.genesis);
  }

  state(): ServerState {
    const now = this.now();
    const round = roundAt(this.schedule(), now) ?? 0;
    const records = this.o.store.recordCount();
    return {
      now,
      round,
      records,
      sealed: this.o.store.lastSealed(),
      behind: Math.max(0, round - 1 - records),
      pending: this.ops.ops.filter(
        (e) => e.status === "pending" && e.op.effectiveRound > round,
      ).length,
      head: toHex(this.head()),
      entries: round > 0 ? this.o.store.entryCount(round) : 0,
      ...(this.o.frontGate ? { gateTarget: this.o.frontGate.target } : {}),
      serverKey: toBase64Url(this.sealFor(Math.max(1, round)).publicKey),
      mode: this.mode,
      liveFrom: liveStart(this.schedule()),
      qualWins: this.qualWins(now),
      ...this.health(now, round),
      pressure: {
        current: this.pressure.get(round),
        previous: this.pressure.get(Math.max(0, round - 1)),
      },
      ...this.pressure.recent(
        (r) =>
          r >= round ||
          (r >= 1 &&
            now - roundTimes(this.schedule(), r).closesAt <
              PRESSURE_RECENT_SECONDS),
      ),
    };
  }

  /** 감시용 칸(D10): 무효 회차, 앵커·추첨 전 사본 밀림, 봉인 늦음, 기간별 발급 수 */
  private health(
    now: number,
    round: number,
  ): Pick<
    ServerState,
    | "voidRecent"
    | "anchorLag"
    | "earlySealLag"
    | "earlySealMissed"
    | "sealOverdueSeconds"
    | "qualIssued"
    | "qualIssuedMax"
  > {
    const { store } = this.o;
    const schedule = this.schedule();
    const voidRecent: number[] = [];
    for (let r = store.recordCount(); r >= 1; r--) {
      if (now - roundTimes(schedule, r).closesAt > VOID_WINDOW) break;
      if (store.record(r)?.void) voidRecent.push(r);
    }
    const anchoring = this.o.anchor !== noAnchor;
    const qualIssued = store.qualIssuedCounts();
    const next = store.lastSealed() + 1;
    const due = round > 0 ? roundTimes(schedule, next).closesAt : now;
    return {
      voidRecent,
      anchorLag: anchoring ? store.recordCount() - store.anchored() : null,
      earlySealLag: anchoring ? store.lastSealed() - store.earlySealed() : null,
      earlySealMissed: store
        .earlySealMissed()
        .filter((r) => now - roundTimes(schedule, r).closesAt <= VOID_WINDOW),
      sealOverdueSeconds: round > next ? Math.max(0, now - due) : 0,
      qualIssued,
      qualIssuedMax: Math.max(
        0,
        ...qualIssued.map((q) => q.issued + q.reissued),
      ),
    };
  }

  /** 닫힌 회차마다 한 번만 계산해 둔 소속 1·2등(회차 → 목록) */
  private readonly qualWinMemo = new Map<
    number,
    { closesAt: number; wins: { rank: 1 | 2; ticket: string }[] }
  >();
  /** 지금 회차에 쓰는 중인 국장 열쇠인지(확인 시작 서명 확인용, 2026-10-31 보안 검토 B3) */
  isActiveDirector(pub: Uint8Array): boolean {
    const round = roundAt(this.schedule(), this.now()) ?? 0;
    return activeDirector(this.ops, pub, round) !== undefined;
  }

  /** 시각 now(초) 기준의 소속 1·2등(state가 부른다, 시험은 창이 지난 시각으로 직접 부른다) */
  qualWins(now: number): ServerState["qualWins"] {
    const out: ServerState["qualWins"] = [];
    for (let r = this.o.store.recordCount(); r >= 1; r--) {
      let memo = this.qualWinMemo.get(r);
      if (!memo) {
        const closesAt = roundTimes(this.schedule(), r).closesAt;
        if (now - closesAt > QUAL_WIN_WINDOW) break;
        const record = this.o.store.record(r);
        const tickets = record ? this.o.store.entries(r) : [];
        const wins: { rank: 1 | 2; ticket: string }[] = [];
        if (record && !record.void && tickets.some((t) => t.qual)) {
          const { results } = judgeRound(
            this.opsAt(r),
            r,
            closesAt,
            tickets,
            tickets.map((t) => ticketId(t)),
            record.winners,
          );
          for (const res of results)
            for (const rank of [1, 2] as const)
              for (const id of res.winners[rank])
                wins.push({ rank, ticket: toHex(id).slice(0, 12) });
        }
        memo = { closesAt, wins };
        this.qualWinMemo.set(r, memo);
      }
      if (now - memo.closesAt > QUAL_WIN_WINDOW) break;
      for (const w of memo.wins) out.push({ round: r, ...w });
    }
    return out;
  }

  /** 회차 round가 열릴 때의 운영 상태(효력이 생긴 기간·소속까지). 닫힌 기록이 바뀔 때만 새로 만든다 */
  private opsCache: { key: string; state: OpsState } | null = null;
  private opsAt(round: number): OpsState {
    const key = `${this.o.store.recordCount()}:${round}:${this.ops.ops.length}`;
    if (this.opsCache?.key === key) return this.opsCache.state;
    const state = cloneOpsState(this.ops);
    matureOps(state, round);
    this.opsCache = { key, state };
    return state;
  }

  isRegistered(pub: Uint8Array): boolean {
    return this.o.store.isRegistered(toHex(entrantId(pub)));
  }

  /** 이 열쇠의 등록 회차(우주인 등록증의 등록 일자). 없으면 null */
  registrationRound(pub: Uint8Array): number | null {
    return this.o.store.registrationRound(toHex(entrantId(pub)));
  }

  /** 패스키 번호 → 공개 열쇠(장부에 공개될 값이라 숨길 것이 없다). 국장 패스키면 그렇다고 알린다 */
  async passkeyPub(credentialId: Uint8Array): Promise<Uint8Array | null> {
    const pub =
      this.o.store.registrationByCredential(toHex(credentialId))?.pub ?? null;
    if (!pub && (await this.isDirectorKey(null, credentialId)))
      throw new EntryError(DIRECTOR_KEY_MESSAGE, 403);
    return pub;
  }

  /**
   * 국장 열쇠와 겹치는 열쇠·패스키 번호인지: 장부에 실렸거나 예고 중인 지정, 받아 두고 아직 싣지 않은 요청,
   * 서버 설정(`STARDRAW_DIRECTOR_KEYS`)까지 본다. 국장 열쇠와 우주인 열쇠는 섞지 않는다(docs/36 11-12)
   */
  private async isDirectorKey(
    pub: Uint8Array | null,
    credentialId: Uint8Array,
  ): Promise<boolean> {
    await this.opsReady;
    const p = pub ?? new Uint8Array(0);
    return (
      everDirector(this.ops, p, credentialId) ||
      this.submittedDirectorKey(p, credentialId) ||
      (this.o.directorKeys ?? []).some(
        (k) =>
          (pub !== null && equalBytes(k.pub, pub)) ||
          equalBytes(k.credentialId, credentialId),
      )
    );
  }

  // ── 우주인 등록(응모 없이 등록만) ──

  /**
   * 우주인 등록 직후 등록만 올린다. 응모와 같은 확인을 같은 순서로 한다: IP 상한 → 형식 → 받는 때 → 앞단 작업 증명 →
   * 국장 열쇠 거절 → 패스키 서명(UV) → 작업 증명. 장부에 싣는 등록 형식은 응모와 함께 오는 것과 같다.
   * 이미 등록된 열쇠면 그 회차를 그대로 돌려준다(다시 보내도 같다)
   */
  async register(input: RegisterInput): Promise<{ round: number }> {
    const { store } = this.o;
    const receivedAt = this.now();
    const schedule = this.schedule();
    const round = roundAt(schedule, receivedAt);
    if (round === null) throw new EntryError("아직 1회차가 열리지 않았습니다");
    const prefix = ipPrefix(input.ip);
    const day = String(Math.floor(receivedAt / 86400));

    // 1. IP 상한
    if (
      this.counters.count("register", day, prefix) >=
      this.o.limits.registrationsPerPrefixPerDay
    ) {
      this.pressure.add(round, "prefixRegister");
      throw new EntryError(
        "같은 곳에서 오늘 새로 등록한 열쇠가 너무 많습니다",
        429,
      );
    }

    // 2. 형식
    let registration: KeyRegistration;
    let proof: ReturnType<typeof decodeRegistrationProof>;
    try {
      registration = decodeRegistration(input.registration);
      proof = decodeRegistrationProof(input.proof);
    } catch (err) {
      if (err instanceof RawKeyRejected)
        throw new EntryError(
          "패스키로만 등록할 수 있습니다. 직접 만든 열쇠는 받지 않습니다",
        );
      throw new EntryError("등록 형식이 맞지 않습니다");
    }
    const who = toHex(entrantId(registration.pub));
    const known = store.registrationRound(who);
    if (known !== null) return { round: known };

    // 3. 받는 때: 응모를 받는 동안만(등록은 그 회차 기록에 실린다). 앞 회차 관측 1분 동안은 받지 않는다
    const times = roundTimes(schedule, round);
    if (
      store.recordCount() < round - 1 ||
      receivedAt < acceptFrom(schedule, round) ||
      receivedAt >= times.closesAt ||
      this.closedFor(round)
    )
      throw new EntryError("다음 회차가 열리면 등록됩니다", 409);
    if (input.head !== toHex(this.head()))
      throw new EntryError("회차가 바뀌었습니다. 다시 계산해 주세요", 409);

    // 3-1. 앞단 작업 증명(싸다, docs/36 11-31). 문제 값 비교(409, 화면이 다시 계산)보다 뒤에 둔다
    await this.checkFrontGate(registration.pub, input.gate, receivedAt);
    // 3-2. Argon2 줄이 가득하면 서명 확인 전에 바로 503(화면이 흔들어 다시 낸다, docs/36 11-30)
    if (this.gate.full()) throw this.busy(round, "full");

    // 4. 국장 열쇠와 섞지 않는다, 패스키 번호는 한 번만
    if (await this.isDirectorKey(registration.pub, registration.credentialId))
      throw new EntryError(DIRECTOR_KEY_MESSAGE, 403);
    const credentialHex = toHex(registration.credentialId);
    if (store.credentialTaken(credentialHex))
      throw new EntryError("이미 다른 열쇠로 등록된 패스키입니다");

    // 5. 패스키 서명(본인 확인 UV까지)
    if (!(await verifyRegistrationProof(registration, proof, this.o.policy)))
      throw new EntryError("등록 서명이 맞지 않습니다");

    // 6. 작업 증명(떨어진 본문·열쇠는 회차 동안 다시 계산하지 않는다, D2)
    const challenge = this.head();
    // 등록과 응모는 한 회차 칸에서 센다(한 열쇠의 앞단 답 하나로 시킬 수 있는 Argon2를 묶는다, 11-31)
    const window = `pow|${round}`;
    const body = bodyHash(input.registration, input.proof);
    const blocked = this.powFailures.blocked(window, body, who);
    if (blocked) throw new EntryError(blocked, 429);
    const ok = await this.gate
      .run(
        () =>
          this.checkPowJob({
            challenge,
            content: registrationContent(registration),
            nonce: registration.nonce,
            target: times.entry.registerPowTarget,
            params: this.o.pow,
          }),
        { watch: this.watchGate(round) },
      )
      .catch(this.busyCatch(round));
    if (!ok) {
      this.powFailures.failed(window, body, who);
      throw new EntryError("열쇠 등록 계산이 맞지 않습니다");
    }

    let at = round;
    store.transaction(() => {
      if (this.closedFor(round))
        throw new EntryError("다음 회차가 열리면 등록됩니다", 409);
      const again = store.registrationRound(who);
      if (again !== null) {
        at = again;
        return;
      }
      if (store.credentialTaken(credentialHex))
        throw new EntryError("이미 다른 열쇠로 등록된 패스키입니다");
      store.addRegistration(round, who, credentialHex, registration);
      this.counters.add("register", day, prefix);
    });
    return { round: at };
  }

  // ── 응모 ──

  /**
   * 예측서 받기. 거절하면 까닭(code가 있는 거절만, 몰림 숫자가 세는 것은 빼고)을 회차별로 센다(docs/33 11절)
   */
  async submit(input: EntryInput): Promise<Receipt> {
    const round = roundAt(this.schedule(), this.now());
    try {
      return await this.submitEntry(input);
    } catch (err) {
      if (round !== null && err instanceof EntryError && err.code)
        this.rejects.add(round, err.code);
      throw err;
    }
  }

  private async submitEntry(input: EntryInput): Promise<Receipt> {
    const { store } = this.o;
    const receivedAt = this.now();
    const schedule = this.schedule();
    const round = roundAt(schedule, receivedAt);
    if (round === null) throw new EntryError("아직 1회차가 열리지 않았습니다");
    const prefix = ipPrefix(input.ip);

    // 1. IP 상한(가장 싸다)
    if (
      this.counters.count("entry", String(round), prefix) >=
      this.o.limits.entriesPerPrefixPerRound
    ) {
      this.pressure.add(round, "prefixEntry");
      throw new EntryError(
        "같은 곳에서 이번 회차에 낸 예측이 너무 많습니다",
        429,
      );
    }

    // 2. 형식
    let ticket: Ticket;
    let registration: KeyRegistration | undefined;
    try {
      ticket = decodeTicket(input.ticket);
      if (input.registration)
        registration = decodeRegistration(input.registration);
    } catch (err) {
      // 원시 열쇠(직접 만든 열쇠 쌍)는 본인 확인(UV) 없이 서명할 수 있어 받지 않는다(docs/36 11-11)
      if (err instanceof RawKeyRejected)
        throw new EntryError(
          "패스키로만 예측할 수 있습니다. 직접 만든 열쇠는 받지 않습니다",
          400,
          "raw-key",
        );
      throw new EntryError("예측서 형식이 맞지 않습니다", 400, "format");
    }
    const numbersProblem = checkNumbers(ticket.numbers);
    if (numbersProblem) throw new EntryError(numbersProblem, 400, "format");
    // 마감 직후 도착한 앞 회차 응모권은 늦었다고 분명히 알린다(받은 서버 시각을 함께)
    if (ticket.round < round) {
      const counted = this.countLate(ticket.round, receivedAt);
      throw new EntryError(
        closedMessage(receivedAt),
        409,
        counted ? undefined : "stale",
      );
    }
    if (ticket.round !== round)
      throw new EntryError("이번 회차 예측서가 아닙니다", 400, "wrong-round");
    const times = roundTimes(schedule, round);
    // 관측 1분은 모두의 의무 시간: 앞 회차 기록이 있어도 관측이 끝나야 받는다(2026-11-02 사용자)
    if (
      store.recordCount() < round - 1 ||
      receivedAt < acceptFrom(schedule, round)
    )
      throw new EntryError(
        "앞 회차 관측이 끝난 뒤에 예측할 수 있습니다",
        409,
        "early",
      );
    if (receivedAt >= times.closesAt || this.closedFor(round)) {
      const counted = this.countLate(round, receivedAt);
      throw new EntryError(
        closedMessage(receivedAt),
        409,
        counted ? undefined : "stale",
      );
    }
    const who = toHex(entrantId(ticket.pub));

    // 2-1. 앞단 작업 증명(형식 다음으로 싸다, docs/36 11-31). 없거나 틀리면 Argon2·서명 전에 버린다
    await this.checkFrontGate(ticket.pub, input.gate, receivedAt);
    // 2-2. Argon2 줄이 가득하면 서명 확인 같은 비싼 일 전에 바로 503(화면이 흔들어 다시 낸다, docs/36 11-30).
    // 소속 증서를 단 응모는 앞줄을 본다(증서는 아래에서 확인한다. 거짓이면 Argon2 전에 떨어진다)
    if (this.gate.full({ priority: !!ticket.qual }))
      throw this.busy(round, "full");

    // 3. 등록된 열쇠(새 열쇠면 함께 온 등록을 본다)
    const known = store.isRegistered(who);
    let credentialHex: string | null = null;
    if (!known) {
      if (!registration)
        throw new EntryError("등록되지 않은 열쇠입니다", 400, "unregistered");
      if (!equalBytes(entrantId(registration.pub), entrantId(ticket.pub)))
        throw new EntryError(
          "예측서와 다른 열쇠의 등록입니다",
          400,
          "registration",
        );
      const problem = checkRegistration(registration);
      if (problem) throw new EntryError(problem, 400, "registration");
      // 국장 열쇠와 우주인 열쇠는 섞지 않는다(docs/36 11-12)
      if (await this.isDirectorKey(registration.pub, registration.credentialId))
        throw new EntryError(DIRECTOR_KEY_MESSAGE, 403, "director");
      credentialHex = toHex(registration.credentialId);
      if (store.credentialTaken(credentialHex))
        throw new EntryError(
          "이미 다른 열쇠로 등록된 패스키입니다",
          400,
          "credential-taken",
        );
      const day = String(Math.floor(receivedAt / 86400));
      if (
        this.counters.count("register", day, prefix) >=
        this.o.limits.registrationsPerPrefixPerDay
      ) {
        this.pressure.add(round, "prefixRegister");
        throw new EntryError(
          "같은 곳에서 오늘 새로 등록한 열쇠가 너무 많습니다",
          429,
        );
      }
    }

    // 4. 서명(ECDSA라 싸다)
    if (!(await verifyTicketSignature(ticket, this.o.policy)))
      throw new EntryError("예측서 서명이 맞지 않습니다", 400, "signature");

    // 4-1. 상품 자격 증서(v2): 쓸 수 있는 기간, 자격 서명, 도장. 같은 자격이 이 회차에 이미 있어도 받는다
    // (먼저 낸 쪽만 받으면 증서를 훔친 사람이 주인을 밀어낼 수 있다. 둘 다 상품 대상에서 빠진다, docs/36 11-13)
    if (ticket.qual) {
      await this.opsReady;
      const state = this.opsAt(round);
      const problem = checkTicketQualification(state, ticket, times.closesAt);
      if (problem) throw new EntryError(`소속 증서: ${problem}`, 400, "qual");
      const period = state.periods.find((p) =>
        equalBytes(p.id, ticket.qual?.cert.periodId ?? new Uint8Array()),
      );
      const cert = ticket.qual.cert;
      if (
        !period ||
        !verifyStamp(period.issuerKey, cert.periodId, cert.qualPub, cert.stamp)
      )
        throw new EntryError("소속 증서: 도장이 맞지 않습니다", 400, "qual");
    }

    // 5. 열쇠당 회차 1장
    if (store.hasEntry(round, who))
      throw new EntryError("이번 회차에는 이미 예측했습니다", 409, "duplicate");

    // 6. 작업 증명(가장 비싸다, 동시 실행 제한). 떨어진 본문·열쇠는 회차 동안 다시 계산하지 않고,
    // 소속 증서까지 확인된 응모는 앞줄에 세운다(익명 홍수에 상품 대상 응모가 밀리지 않게, D2)
    const challenge = this.head();
    const window = `pow|${round}`;
    const body = bodyHash(input.ticket, input.registration ?? new Uint8Array());
    const blocked = this.powFailures.blocked(window, body, who);
    if (blocked) throw new EntryError(blocked, 429, "pow-blocked");
    const powOk = await this.gate
      .run(
        async () => {
          if (!known && registration) {
            const regOk = await this.checkPowJob({
              challenge,
              content: registrationContent(registration),
              nonce: registration.nonce,
              target: times.entry.registerPowTarget,
              params: this.o.pow,
            });
            if (!regOk) return "열쇠 등록 계산이 맞지 않습니다";
          }
          const ok = await this.checkPowJob({
            challenge,
            content: ticketContent(ticket),
            nonce: ticket.nonce,
            target: times.entry.powTarget,
            params: this.o.pow,
          });
          return ok ? null : "예측 계산이 맞지 않습니다";
        },
        { priority: !!ticket.qual, watch: this.watchGate(round) },
      )
      .catch(this.busyCatch(round));
    if (powOk) {
      this.powFailures.failed(window, body, who);
      throw new EntryError(powOk, 400, "pow");
    }

    // 기다리는 사이 봉인(또는 봉인 값 계산)이 시작됐거나 같은 열쇠가 먼저 들어왔을 수 있다. 확인과 넣기를 한 번에(동기) 한다
    store.transaction(() => {
      if (this.closedFor(round)) {
        // 마감 전에 받았지만 줄에서 기다리는 사이 봉인이 시작됐다. 몰림으로 놓친 것이라 늦은 도착으로 센다
        this.pressure.add(round, "late");
        throw new EntryError(closedMessage(receivedAt), 409);
      }
      if (store.hasEntry(round, who))
        throw new EntryError(
          "이번 회차에는 이미 예측했습니다",
          409,
          "duplicate",
        );
      if (!known && registration) {
        if (store.isRegistered(who))
          throw new EntryError(
            "이미 등록된 열쇠입니다. 다시 내 주세요",
            409,
            "race-registered",
          );
        if (credentialHex && store.credentialTaken(credentialHex))
          throw new EntryError(
            "이미 다른 열쇠로 등록된 패스키입니다",
            400,
            "credential-taken",
          );
        store.addRegistration(round, who, credentialHex, registration);
      }
      store.addEntry(round, toHex(ticketId(ticket)), who, ticket, receivedAt);
    });
    this.counters.add("entry", String(round), prefix);
    if (!known)
      this.counters.add(
        "register",
        String(Math.floor(receivedAt / 86400)),
        prefix,
      );
    return signReceipt(this.sealFor(round), {
      round,
      ticketId: ticketId(ticket),
      receivedAt,
    });
  }

  // ── 봉인과 추첨 ──

  /** 할 일을 한다(겹쳐 돌지 않게 차례로). 운영은 1초마다, 시험은 시계를 옮긴 뒤 부른다 */
  tick(): Promise<void> {
    const run = this.ticking.then(() => this.tickNow());
    this.ticking = run.catch((err) =>
      this.o.log?.(`회차 진행 오류: ${String(err)}`),
    );
    return run;
  }

  private async tickNow(): Promise<void> {
    await this.sealDue();
    this.startEarlySeal();
    await this.drawDue();
    this.startAnchoring();
  }

  private async sealDue(): Promise<void> {
    const { store } = this.o;
    for (;;) {
      const round = store.lastSealed() + 1;
      const schedule = this.schedule();
      const { closesAt } = roundTimes(schedule, round);
      if (this.now() < closesAt) return;
      await this.logAhead(round);
      const now = this.now();
      // 목록을 읽기 전에 이 회차를 닫는다(아래 await 사이에 들어오는 응모를 막는다)
      this.sealingFrom = Math.max(this.sealingFrom, round);
      const parts = this.sealParts(round);
      const digest = sealDigest(parts);
      // 정식 회차: 관측 전 사본을 확인한 뒤에야 공개한다(docs/36 11-51)
      if (this.earlySealRequired(schedule, round)) {
        if (await this.sealLive(round, closesAt, parts, digest)) continue;
        return;
      }
      let token = this.aheadToken(round, digest);
      if (!token)
        // 결과가 정해진 뒤에 받는 토큰은 무효를 되돌리지 못하므로, 새로 묻지 않고 그 전에 받아 둔 것만 쓴다(docs/36 11-83)
        token =
          this.trialVoid === round || now >= this.drawAt(round)
            ? this.o.rootLog.held(digest)
            : // 기한 30초 전부터는 시각 인증을 최소 수만큼 못 채워도 받은 만큼으로 봉인한다(D8)
              await this.o.rootLog.log(digest, {
                closesAt,
                lastChance: now >= closesAt + this.o.sealDeadline - 30,
              });
      if (!token && now < closesAt + this.o.sealDeadline) return; // 다음 번에 다시
      // 무효 회차는 언제 닫아도 같은 봉인 파일이 되게, 쓸 수 없는 토큰은 싣지 않는다
      const logged =
        token && !isVoidRound(closesAt, token.loggedAt) ? token : null;
      if (!logged) {
        // 무효로 닫기 전에, 되살리기 전에 올려 둔 제때 사본이 있는지 본다(docs/36 11-79)
        const copy = await this.trialCopy(round, parts);
        if (copy === "retry") {
          this.trialVoid = round;
          return;
        }
        this.trialVoid = null;
        if (copy !== null) {
          this.o.log?.(`${round}회차를 관측 전 사본으로 봉인한다`);
          this.copiedSeals.add(round);
          this.publishLive(round, copy.text, digest);
          continue;
        }
      }
      if (!logged)
        this.o.log?.(
          token
            ? `${round}회차 시각 인증이 마감과 결과 결정 사이의 시각이 아니라 쓰지 않고 무효로 닫는다`
            : `${round}회차 봉인 값을 기한 안에 로그에 올리지 못해 무효로 닫는다`,
        );
      const loggedAt = logged?.loggedAt ?? 0;
      store.addSeal({ round, digest, loggedAt, log: logged?.proof ?? null });
      this.o.publisher.sealRaw(
        round,
        sealFileText(parts, digest, loggedAt, logged?.proof ?? null),
      );
      this.aheadTokens.delete(round);
      this.publishHead();
    }
  }

  /** 앞 회차가 밀려 있는 동안 먼저 받아 둔 새 시험 회차의 로그 결과와 그때의 봉인 값 */
  private readonly aheadTokens = new Map<
    number,
    { digest: string; logged: LogResult }
  >();

  /** 먼저 받아 둔 로그 결과. 봉인 값이 그때와 다르면 버리고 null(새로 받는다) */
  private aheadToken(round: number, digest: Uint8Array): LogResult | null {
    const kept = this.aheadTokens.get(round);
    if (kept?.digest === toHex(digest)) return kept.logged;
    this.aheadTokens.delete(round);
    return null;
  }

  /**
   * 앞 회차(`round`부터)가 밀려 있으면, 마감했고 결과가 아직 정해지지 않은 새 시험 회차의 토큰부터 받는다(docs/36 11-79).
   * 봉인은 회차 차례로만 싣지만 토큰은 앞 회차와 상관없이 받을 수 있어, 밀린 회차가 오래 걸린다고 새 회차까지 무효가 되지는 않는다.
   * 회차 길이(10분 이상)가 마감에서 결과 결정까지보다 길어 그런 회차는 많아야 하나다
   */
  private async logAhead(round: number): Promise<void> {
    const schedule = this.schedule();
    const now = this.now();
    const ahead = (roundAt(schedule, now) ?? 0) - 1;
    if (
      ahead <= round ||
      this.aheadTokens.has(ahead) ||
      this.earlySealRequired(schedule, ahead)
    )
      return;
    const { closesAt } = roundTimes(schedule, ahead);
    if (now >= drandTime(drandRoundForClose(closesAt))) return;
    // 앞 회차가 밀린 동안에는 예측을 받지 않아 목록이 바뀔 일이 없지만, 토큰을 받은 목록은 확실히 닫아 둔다
    this.sealingFrom = Math.max(this.sealingFrom, ahead);
    const digest = sealDigest(this.sealParts(ahead));
    const logged = await this.o.rootLog.log(digest, {
      closesAt,
      lastChance: now >= closesAt + this.o.sealDeadline - 30,
    });
    if (logged) this.aheadTokens.set(ahead, { digest: toHex(digest), logged });
  }

  /** 사본을 다시 읽으려고 기다리는 무효 시험 회차(기관에 다시 묻지 않게) */
  private trialVoid: number | null = null;
  /** 관측 전 사본으로 봉인한 시험 회차. 사본이 이미 있으니 「놓침」으로 세지 않는다 */
  private readonly copiedSeals = new Set<number>();
  /** 지금 창(`TRIAL_READ_WINDOW`)에서 시험 회차 사본 읽기에 쓴 몫 */
  private trialReads = { since: 0, failures: 0, ms: 0 };
  /** 결과가 정해진 밀린 회차의 사본을 기다리는 끝(`until`). `before`회차 앞의 회차가 함께 쓴다 */
  private trialWait = { until: 0, before: 0 };
  /** 사본 읽기가 이어서 실패한 횟수와 다시 읽을 때 */
  private trialRetry = { failed: 0, at: 0 };

  /**
   * 무효로 닫을 시험 회차의 관측 전 사본. 쓸 수 있으면 그 글, 없거나 쓸 수 없거나 더 읽지 않기로 했으면 null,
   * 잠시 뒤 다시 읽을 것이면 "retry".
   * - 결과가 이미 정해진 회차: 다음 회차 마감 60초 전까지 다시 읽는다. 그때까지 못 읽으면 남은 밀린 회차를 읽지 않고 닫는다
   * - 결과가 아직 정해지지 않았거나 그 시각까지 남은 시간이 없는 회차: 모든 회차가 함께 쓰는 짧은 몫만 쓴다. 무효인지가
   *   결과보다 먼저 정해지게, 결과가 정해지기 전에 끝날 읽기만 시작한다
   */
  private async trialCopy(
    round: number,
    parts: SealParts,
  ): Promise<{ text: string } | null | "retry"> {
    const now = this.now();
    if (round < this.trialWait.before && now >= this.trialWait.until)
      return null;
    const until = this.trialWaitUntil(now);
    if (now >= this.trialReads.since + TRIAL_READ_WINDOW)
      this.trialReads = { since: now, failures: 0, ms: 0 };
    const reads = this.trialReads;
    // 결과가 아직 정해지지 않은 회차는, 그 시각에 시작한 읽기가 결과보다 먼저 끝날 수 있을 때만 읽는다
    const drawAt = this.drawAt(round);
    const inTime = (start: number) =>
      now >= drawAt || start + ANCHOR_READ_SECONDS < drawAt;
    if (until !== null) this.trialWait = until;
    else {
      if (!inTime(now)) return null;
      if (reads.failures >= TRIAL_READ_TRIES || reads.ms >= TRIAL_READ_MS)
        return null;
    }
    if (now < this.trialRetry.at) return "retry";
    const started = this.o.clock.now();
    try {
      const text = await this.o.anchor.earlySealText(
        anchorBranch(this.schedule(), round),
        earlySealPath(ledgerId(this.genesis), round),
      );
      this.trialRetry = { failed: 0, at: 0 };
      if (text === null) return null;
      return (await this.validCopy(text, parts)) ? { text } : null;
    } catch (err) {
      const failed = this.trialRetry.failed + 1;
      if (until === null) reads.failures++;
      const again =
        until !== null
          ? this.now() < until.until
          : reads.failures < TRIAL_READ_TRIES &&
            inTime(this.now() + PENDING_RETRY);
      const gap = Math.min(TRIAL_RETRY_MAX, PENDING_RETRY * 2 ** (failed - 1));
      const wait = until === null ? PENDING_RETRY : gap;
      this.trialRetry = { failed, at: again ? this.now() + wait : 0 };
      this.o.log?.(
        `${round}회차 관측 전 사본을 읽지 못했다(${again ? `${wait}초 뒤 다시` : "더 읽지 않고 닫는다"}): ${String(err)}`,
      );
      return again ? "retry" : null;
    } finally {
      if (until === null) reads.ms += this.o.clock.now() - started;
    }
  }

  /** 그 회차의 결과가 결정되는 때 */
  private drawAt(round: number): number {
    const { closesAt } = roundTimes(this.schedule(), round);
    return drandTime(drandRoundForClose(closesAt));
  }

  /** 결과가 정해진 밀린 회차의 사본을 언제까지 다시 읽을지. 짧은 몫만 쓸 회차면 null */
  private trialWaitUntil(
    now: number,
  ): { until: number; before: number } | null {
    // 마감했지만 결과가 아직 정해지지 않은 회차가 있으면(이 회차일 수도 있다) 짧게만 읽는다
    const open = roundAt(this.schedule(), now) ?? 1;
    if (now < this.drawAt(open - 1)) return null;
    const { closesAt } = roundTimes(this.schedule(), open);
    const until = closesAt - TRIAL_WAIT_MARGIN;
    return now < until ? { until, before: open } : null;
  }

  /** 그 회차의 응모권·등록 목록으로 만든 봉인 값 재료(마감 뒤에는 바뀌지 않는다) */
  private sealParts(round: number): SealParts {
    const tickets = this.o.store.entries(round);
    const registrations = this.o.store.registrations(round);
    return {
      round,
      count: tickets.length,
      merkleRoot: sealRoot(tickets),
      registrationCount: registrations.length,
      registrationRoot: registrationRoot(registrations),
    };
  }

  /** 관측 전 사본이 있어야 유효한 회차인지: 정식 단계이고 앵커를 쓰는 서버(docs/36 11-51) */
  private earlySealRequired(schedule: Schedule, round: number): boolean {
    return this.o.anchor !== noAnchor && requiresEarlySeal(schedule, round);
  }

  /**
   * 정식 회차 봉인(docs/36 11-51): 토큰 받기 → 봉인 파일 글을 DB에만 남김 → (earlySealDue가) main에 사본 올리고 다시 읽어 확인
   * → 확인되면 같은 바이트로 공개. 기한(drand − 60초)까지 확인하지 못하면 토큰을 버리고 무효로 봉인한다.
   * 봉인했으면 true(다음 회차로), 아직이면 false(다음 진행 때 다시)
   */
  private async sealLive(
    round: number,
    closesAt: number,
    parts: SealParts,
    digest: Uint8Array,
  ): Promise<boolean> {
    const { store } = this.o;
    const schedule = this.schedule();
    const deadline = earlySealDeadline(schedule, round);
    const now = this.now();
    let pending = store.pendingSeal();
    if (pending && pending.round !== round) {
      this.o.log?.(
        `${pending.round}회차 공개 전 봉인이 남아 있어 지운다(지금 봉인할 회차는 ${round}회차)`,
      );
      store.setPendingSeal(null);
      pending = null;
    }
    if (!pending) {
      const tokenDeadline = closesAt + this.o.sealDeadline;
      if (now < tokenDeadline && now < deadline) {
        const logged = await this.o.rootLog.log(digest, {
          closesAt,
          lastChance: now >= tokenDeadline - 30,
        });
        if (!logged) return false;
        store.setPendingSeal({
          round,
          text: sealFileText(parts, digest, logged.loggedAt, logged.proof),
          pushed: false,
          confirmed: false,
        });
        this.startEarlySeal();
        return false;
      }
      // 기한 안에 토큰을 받지 못했다. 되살린 DB처럼 남긴 글이 없을 수 있어, 사본이 이미 있는지 읽어 보고 정한다
      const found = await this.readEarlySeal(round);
      if (found === "error") return false;
      if (found && (await this.usableCopy(found, deadline, parts))) {
        this.publishLive(round, found.text, digest);
        return true;
      }
      this.sealLiveVoid(
        round,
        parts,
        digest,
        found
          ? "관측 전 사본이 기한보다 늦게 올랐거나 내용이 다르다"
          : "기한 안에 시각 인증 토큰을 받지 못했다",
      );
      return true;
    }
    if (pending.confirmed) {
      this.publishLive(round, pending.text, digest);
      return true;
    }
    if (now < deadline) {
      this.startEarlySeal();
      return false;
    }
    // GitHub에 있을 수 있다(올리기를 시작했거나, 올리기 전에 뜬 백업으로 되살렸다). 읽어 보고 정한다(읽지 못하면 무효로 닫지 않고 다시)
    const found = await this.readEarlySeal(round);
    if (found === "error") return false;
    if (found && (await this.usableCopy(found, deadline, parts))) {
      this.publishLive(round, found.text, digest);
      return true;
    }
    this.sealLiveVoid(
      round,
      parts,
      digest,
      found
        ? "관측 전 사본이 기한보다 늦게 올랐거나 내용이 다르다"
        : "기한까지 관측 전 사본을 확인하지 못했다",
    );
    return true;
  }

  /** main의 관측 전 사본. 없으면 null, 읽지 못하면 "error"(기록을 남긴다) */
  private async readEarlySeal(
    round: number,
  ): Promise<{ text: string; commitDate: number | null } | null | "error"> {
    const path = earlySealPath(ledgerId(this.genesis), round);
    try {
      return await this.o.anchor.earlySealStatus(
        anchorBranch(this.schedule(), round),
        path,
      );
    } catch (err) {
      this.o.log?.(
        `${round}회차 관측 전 사본을 읽지 못해 다시 시도한다: ${String(err)}`,
      );
      return "error";
    }
  }

  /**
   * 올라 있는 사본으로 이 회차를 봉인해도 되는지. 셋을 모두 지켜야 한다.
   * - 커밋 시각이 기한 안이다
   * - 지금 DB의 목록으로 다시 만든 봉인 파일과 글자까지 같다(봉인 시각과 증명 칸만 사본에서 읽는다)
   * - 그 증명이 유효 회차의 기준을 지킨다
   */
  private async usableCopy(
    found: { text: string; commitDate: number | null },
    deadline: number,
    parts: SealParts,
  ): Promise<boolean> {
    if (found.commitDate === null || found.commitDate > deadline) return false;
    return this.validCopy(found.text, parts);
  }

  /**
   * 사본 글이 지금 DB의 목록으로 만든 유효한 봉인 파일인지(커밋 시각은 보지 않는다).
   * 봉인 시각이 마감부터 결과 결정 전 사이여야 한다: 결과를 안 뒤에 만든 봉인은 어떤 경우에도 쓰지 않는다
   */
  private async validCopy(text: string, parts: SealParts): Promise<boolean> {
    const digest = sealDigest(parts);
    const { closesAt } = roundTimes(this.schedule(), parts.round);
    try {
      const { loggedAt, log } = JSON.parse(text) as {
        loggedAt: number;
        log: unknown;
      };
      return (
        !isVoidRound(closesAt, loggedAt) &&
        text === sealFileText(parts, digest, loggedAt, log) &&
        (await this.o.rootLog.verify(digest, { loggedAt, proof: log }))
      );
    } catch {
      return false;
    }
  }

  /** 확인한 사본 글을 같은 바이트로 공개한다 */
  private publishLive(round: number, text: string, digest: Uint8Array): void {
    const { store } = this.o;
    const file = JSON.parse(text) as { loggedAt: number; log: unknown };
    store.addSeal({ round, digest, loggedAt: file.loggedAt, log: file.log });
    this.o.publisher.sealRaw(round, text);
    store.setPendingSeal(null);
    if (store.earlySealed() === round - 1) store.setEarlySealed(round);
    this.publishHead();
  }

  /** 정식 회차를 무효로 봉인한다(받은 토큰은 어디에도 싣지 않는다) */
  private sealLiveVoid(
    round: number,
    parts: SealParts,
    digest: Uint8Array,
    why: string,
  ): void {
    const { store } = this.o;
    this.o.log?.(`${round}회차를 무효로 닫는다: ${why}`);
    store.addSeal({ round, digest, loggedAt: 0, log: null });
    this.o.publisher.sealRaw(round, sealFileText(parts, digest, 0, null));
    store.setPendingSeal(null);
    this.publishHead();
  }

  private async drawDue(): Promise<void> {
    const { store } = this.o;
    await this.opsReady;
    for (;;) {
      const round = store.recordCount() + 1;
      const seal = store.seal(round);
      if (!seal) return;
      const schedule = this.schedule();
      const { closesAt } = roundTimes(schedule, round);
      const drandRound = drandRoundForClose(closesAt);
      let beacon = null;
      if (!isVoidRound(closesAt, seal.loggedAt)) {
        if (this.now() < drandTime(drandRound)) return;
        beacon = await this.o.drand.get(drandRound);
        if (!beacon) {
          this.alertDrand(round);
          return;
        }
      }
      this.waitingDrand.delete(round);
      const tickets = store.entries(round);
      const registrations = store.registrations(round);
      const scheduleChanges = this.dueChanges(schedule, round);
      const prev = this.head();
      const { operations, submittedIds } = await this.dueOperations(
        round,
        prev,
        scheduleChanges,
      );
      const record = closeRound({
        schedule,
        round,
        prev,
        tickets,
        registrations,
        rootLoggedAt: seal.loggedAt,
        beacon,
        scheduleChanges,
        operations,
      });
      // 봉인 뒤에는 목록이 바뀌지 않으므로 기록의 루트가 봉인 값과 같아야 한다
      if (!equalBytes(sealDigest(record), seal.digest))
        throw new Error(`${round}회차 기록이 봉인 값과 다르다`);
      store.addRecord(record);
      // 예측 몰림 숫자 한 줄(감시·사후 확인용 JSON, docs/36 11-43). 숫자만 있다
      this.o.log?.(
        `예측 몰림 ${JSON.stringify({ ...this.pressure.get(round), entries: tickets.length, void: record.void })}`,
      );
      // 거절 까닭과 소속 발급 수도 같은 꼴로 한 줄씩(docs/33 11절). 숫자와 자격 기간 id(공개 장부의 값)만 있다
      this.o.log?.(
        `예측 거절 ${JSON.stringify({ round, ...this.rejects.get(round) })}`,
      );
      const qualIssued = store.qualIssuedCounts();
      if (qualIssued.length > 0)
        this.o.log?.(
          `소속 발급 ${JSON.stringify({ round, periods: qualIssued })}`,
        );
      if (scheduleChanges.length > 0) {
        store.setPendingChange(null);
        this.o.log?.(
          `${round}회차 기록에 일정 바꾸기를 실었다: ${scheduleChanges.map(describeEntry).join(", ")}`,
        );
      }
      store.removeDirectorOps(submittedIds);
      const problems = await applyRecordOps(
        this.ops,
        record,
        this.opsContext(),
      );
      for (const p of problems)
        this.o.log?.(`${round}회차 기록의 운영 기록 문제: ${p.message}`);
      for (const op of operations)
        this.o.log?.(
          `${round}회차 기록에 운영 기록을 실었다: ${describeOp(op)}`,
        );
      this.current = this.ops.schedule;
      this.o.publisher.round(record, tickets, registrations);
      this.publishBundles();
      this.publishHead();
    }
  }

  /**
   * 예약해 둔 일정 바꾸기(`schedule-live`)를 이번 기록에 실을 수 있으면 싣는다.
   * 그사이 예고 규칙에 늦어졌으면 싣지 않고 지운 뒤 기록을 남긴다(다시 예약해야 한다)
   */
  private dueChanges(schedule: Schedule, round: number): ScheduleEntry[] {
    const pending = this.o.store.pendingChange();
    if (!pending) return [];
    const problem = this.ops.pendingSchedule
      ? "국장이 예고한 일정 바꾸기가 있다"
      : schedulePending(schedule, round)
        ? "예고 중인 일정 바꾸기가 있다"
        : checkScheduleChange(schedule, pending, round);
    if (!problem) return [pending];
    this.o.store.setPendingChange(null);
    this.o.log?.(
      `예약한 일정 바꾸기를 ${round}회차 기록에 싣지 못해 지웠다(${problem.replace(/\.$/, "")}): ${describeEntry(pending)}`,
    );
    return [];
  }

  /**
   * 이번 기록에 실을 운영 기록: 설정의 국장 열쇠 지정(관인 서명)과 받아 둔 국장 요청을 검사기와 같은 규칙으로 고른다.
   * 맞지 않게 된 요청(그사이 기록이 바뀌었거나 효력 규칙에 늦음)은 싣지 않고 지운다
   */
  private async dueOperations(
    round: number,
    prev: Uint8Array,
    scheduleChanges: readonly ScheduleEntry[],
  ): Promise<{ operations: Operation[]; submittedIds: string[] }> {
    const ctx = this.opsContext();
    const designations = sealDesignations(
      this.ops,
      round,
      prev,
      this.o.directorKeys ?? [],
      ctx,
    );
    for (const s of designations.skipped)
      this.o.log?.(
        `설정의 국장 열쇠 ${obj(directorFingerprint(s.pub))} 싣지 않는다: ${s.reason}`,
      );
    const sealOps = await Promise.all(
      designations.bodies.map((b) => signAsSeal(b, this.sealFor(round))),
    );
    // 발급 수(kind 9): 효력이 생긴 기간마다 이 서버가 찍은 도장 수가 장부의 수보다 많으면 관인으로 싣는다
    const matured = cloneOpsState(this.ops);
    matureOps(matured, round);
    const issuedOps = await Promise.all(
      matured.periods.flatMap((p) => {
        const count = this.o.store.qualIssuedCount(toHex(p.id));
        if (count <= p.issued) return [];
        return [
          signAsSeal(
            {
              v: OP_VERSION,
              kind: "qual-issued",
              after: prev,
              effectiveRound: 0,
              period: p.id,
              issued: count,
            },
            this.sealFor(round),
          ),
        ];
      }),
    );
    // 다시 발급 수(kind 11, docs/36 11-27): 발급 수와 같은 규칙
    const reissuedOps = await Promise.all(
      matured.periods.flatMap((p) => {
        const count = this.o.store.qualReissuedCount(toHex(p.id));
        if (count <= p.reissued) return [];
        return [
          signAsSeal(
            {
              v: OP_VERSION,
              kind: "qual-reissued",
              after: prev,
              effectiveRound: 0,
              period: p.id,
              reissued: count,
            },
            this.sealFor(round),
          ),
        ];
      }),
    );
    const submitted = this.o.store.directorOps();
    const { accepted, rejected } = await selectOperations(
      this.ops,
      round,
      prev,
      [...sealOps, ...issuedOps, ...reissuedOps, ...submitted.map((x) => x.op)],
      ctx,
      scheduleChanges,
    );
    for (const r of rejected)
      this.o.log?.(
        `운영 기록을 싣지 않았다(${r.problem.replace(/\.$/, "")}): ${describeOp(r.op)}`,
      );
    return { operations: accepted, submittedIds: submitted.map((x) => x.id) };
  }

  // ── 국장 요청(docs/36 11-12) ──

  private submittedDirectorKey(
    pub: Uint8Array,
    credentialId: Uint8Array,
  ): boolean {
    return this.o.store
      .directorOps()
      .some(
        ({ op }) =>
          op.kind === "director-add" &&
          (equalBytes(op.pub, pub) ||
            equalBytes(op.credentialId, credentialId)),
      );
  }

  /** 관리 화면이 보는 상태: 장부의 운영 기록과 받아 두고 아직 싣지 않은 요청 */
  async directorState(): Promise<{
    now: number;
    records: number;
    schedule: Schedule;
    view: OperationsView;
    submitted: { id: string; summary: string; effectiveRound: number }[];
    /** 서버에 다음 관인 열쇠가 있으면: 관리 화면이 관인 교체 기록을 만들 재료(지금 장부 끝 해시에 대한 보유 증명) */
    nextSeal: { pub: string; fingerprint: string; proof: string } | null;
  }> {
    await this.opsReady;
    const records = this.o.store.recordCount();
    const view = operationsView(this.ops, records, this.head());
    return {
      now: this.now(),
      records,
      schedule: this.schedule(),
      view,
      submitted: this.o.store.directorOps().map(({ id, op }) => ({
        id,
        summary: describeOp(op),
        effectiveRound: op.effectiveRound,
      })),
      nextSeal: await this.nextSealView(),
    };
  }

  private async nextSealView(): Promise<{
    pub: string;
    fingerprint: string;
    proof: string;
  } | null> {
    const next = this.o.nextServerKey;
    if (!next) return null;
    // 이미 관인이거나 교체가 실린 열쇠면 더 쓸 데가 없다
    const used =
      this.ops.seals.some((x) => equalBytes(x.pub, next.publicKey)) ||
      this.ops.ops.some(
        (e) =>
          e.op.kind === "seal-rotate" &&
          e.status !== "cancelled" &&
          equalBytes(e.op.pub, next.publicKey),
      );
    if (used) return null;
    return {
      pub: toBase64Url(next.publicKey),
      fingerprint: sealFingerprint(next.publicKey),
      proof: toBase64Url(await signSealProof(next, this.head())),
    };
  }

  /**
   * 국장 운영 기록 받기: 다음 기록(지금 닫힌 기록 수 + 1)에 실렸다고 치고 검사기와 같은 규칙으로 확인한 뒤 받아 둔다.
   * 실제로 싣는 것은 그 기록을 닫을 때다(다시 확인한다)
   */
  async submitDirectorOp(
    bytes: Uint8Array,
    ip: string,
  ): Promise<{ id: string; round: number; effectiveRound: number }> {
    const { store } = this.o;
    const prefix = ipPrefix(ip);
    const day = String(Math.floor(this.now() / 86400));
    if (
      this.counters.count("director", day, prefix) >=
      (this.o.directorRequestsPerPrefixPerDay ?? 60)
    )
      throw new EntryError(
        "같은 곳에서 오늘 보낸 국장 요청이 너무 많습니다",
        429,
      );
    this.counters.add("director", day, prefix);
    let op: Operation;
    try {
      op = decodeOperation(bytes);
    } catch {
      throw new EntryError("운영 기록 형식이 맞지 않습니다");
    }
    if (op.signer.role !== "director")
      throw new EntryError("국장 패스키로 서명한 요청만 받습니다", 403);
    await this.opsReady;
    // 이 기록이 실릴 회차(닫힌 기록 수 + 1)에 효력이 있는 국장 열쇠인지부터 본다(싸다, 예고가 익은 상태로).
    // 아니면 장부를 훑는 확인(지난 기록 해시 계산)까지 가지 않는다(D9). 자세한 판정은 아래 selectOperations가 한다
    const signerPub = op.signer.pub;
    if (
      activeDirector(
        this.opsAt(store.recordCount() + 1),
        signerPub,
        store.recordCount() + 1,
      ) === undefined
    )
      throw new EntryError(
        "국장 패스키가 아닙니다. 우주국이 지정한 국장 패스키로 서명해 주세요",
        403,
      );
    const submitted = store.directorOps();
    if (submitted.length >= 20)
      throw new EntryError(
        "받아 둔 요청이 많습니다. 다음 기록이 닫힌 뒤에 보내 주세요",
        429,
      );
    const round = store.recordCount() + 1;
    const head = this.head();
    if (!equalBytes(op.after, head)) {
      const older =
        this.records().some((r) => equalBytes(recordHash(r), op.after)) ||
        equalBytes(genesisHash(this.genesis), op.after);
      throw older
        ? new EntryError(
            "그사이 장부에 기록이 하나 더 닫혔습니다. 다시 서명해 주세요",
            409,
          )
        : new EntryError("이 장부의 자리에서 서명한 요청이 아닙니다");
    }
    const id = toHex(opId(op));
    if (submitted.some((x) => x.id === id))
      throw new EntryError("이미 받은 요청입니다", 409);
    const { rejected } = await selectOperations(
      this.ops,
      round,
      head,
      [...submitted.map((x) => x.op), op],
      this.opsContext(),
    );
    const mine = rejected.find((r) => toHex(opId(r.op)) === id);
    if (mine) {
      if (mine.problem === SIGNER_NOT_DIRECTOR)
        throw new EntryError(
          "국장 패스키가 아닙니다. 우주국이 지정한 국장 패스키로 서명해 주세요",
          403,
        );
      throw new EntryError(mine.problem);
    }
    store.addDirectorOp(id, op, this.now());
    return { id, round, effectiveRound: op.effectiveRound };
  }

  // ── 상품 자격(docs/36 11-13) ──

  /**
   * 국장이 자격 기간을 열기 전에: 새 도장 열쇠를 만들어 비밀은 서버에 두고 공개 열쇠를 돌려준다.
   * 국장은 이 공개 열쇠를 kind 8에 넣어 서명한다. 쓰이지 않은 열쇠는 그냥 남는다(장부에 실린 열쇠만 쓴다)
   */
  async createIssuerKey(
    ip: string,
    /** 국장 패스키로 issuerKeyRequestMessage(장부 끝 해시)에 한 서명(2026-10-31 보안 검토 B9) */
    auth: { pub: Uint8Array; signature: SignatureData },
  ): Promise<{ issuerKey: string }> {
    const ok =
      this.isActiveDirector(auth.pub) &&
      (await verifyEntrantSignature(
        auth.pub,
        issuerKeyRequestMessage(this.head()),
        auth.signature,
        this.o.policy,
      ));
    if (!ok) throw new EntryError("우주국장의 서명이 아닙니다", 403);
    const prefix = ipPrefix(ip);
    const day = String(Math.floor(this.now() / 86400));
    if (
      this.counters.count("director", day, prefix) >=
      (this.o.directorRequestsPerPrefixPerDay ?? 60)
    )
      throw new EntryError(
        "같은 곳에서 오늘 보낸 국장 요청이 너무 많습니다",
        429,
      );
    this.counters.add("director", day, prefix);
    const key = newIssuerKey();
    this.o.store.qualKeyAdd(toHex(key.publicKey), key.secretKey);
    return { issuerKey: toBase64Url(key.publicKey) };
  }

  /** 화면이 보는 자격 기간: 지금 회차에 효력이 생긴 기간과, 이 서버에서 받을 수 있는지 */
  async qualInfo(): Promise<QualInfo> {
    await this.opsReady;
    const now = this.now();
    const round = roundAt(this.schedule(), now) ?? 0;
    return qualInfoOf(
      this.opsAt(Math.max(round, 1)),
      round,
      now,
      (name) => this.o.qualification?.affiliations.get(name)?.kind ?? null,
    );
  }

  /**
   * 소속 다시 발급 허락(docs/36 11-27): 국장 서명을 확인하고, 그 회사 계정(HMAC)이 이 기간에 이미 받았고
   * 다시 발급을 허락받은 적이 없으면 한 번 허락해 둔다. 이메일은 HMAC을 계산한 뒤 버리고 어디에도 남기지 않는다
   */
  async allowReissue(
    ip: string,
    input: {
      periodId: string;
      email: string;
      auth: { pub: Uint8Array; signature: SignatureData };
    },
  ): Promise<{ allowed: true }> {
    const q = this.o.qualification;
    if (!q) throw new EntryError("지금은 소속을 발급하지 않습니다", 404);
    const email = reissueEmail(input.email);
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254)
      throw new EntryError("이메일 형식이 맞지 않습니다");
    if (!/^[0-9a-f]{64}$/.test(input.periodId))
      throw new EntryError("자격 기간 형식이 맞지 않습니다");
    const ok =
      this.isActiveDirector(input.auth.pub) &&
      (await verifyEntrantSignature(
        input.auth.pub,
        reissueRequestMessage(this.head(), fromHex(input.periodId), email),
        input.auth.signature,
        this.o.policy,
      ));
    if (!ok) throw new EntryError("우주국장의 서명이 아닙니다", 403);
    const prefix = ipPrefix(ip);
    const day = String(Math.floor(this.now() / 86400));
    if (
      this.counters.count("director", day, prefix) >=
      (this.o.directorRequestsPerPrefixPerDay ?? 60)
    )
      throw new EntryError(
        "같은 곳에서 오늘 보낸 국장 요청이 너무 많습니다",
        429,
      );
    this.counters.add("director", day, prefix);

    const info = (await this.qualInfo()).periods.find(
      (p) => p.id === input.periodId,
    );
    const state = this.opsAt(
      Math.max(1, roundAt(this.schedule(), this.now()) ?? 1),
    );
    const period = state.periods.find((p) => toHex(p.id) === input.periodId);
    const affiliation = period
      ? state.affiliations.find((a) => equalBytes(a.id, period.affiliation))
      : undefined;
    const config = affiliation
      ? q.affiliations.get(affiliation.fields.name)
      : undefined;
    if (!info || !period || !info.open || !config)
      throw new EntryError("지금 받을 수 있는 자격 기간이 아닙니다", 409);
    if (config.kind !== "google")
      throw new EntryError(
        "회사 계정으로 받는 소속만 다시 발급할 수 있습니다",
        409,
      );
    const domain = config.domain.toLowerCase();
    if (!email.endsWith(`@${domain}`))
      throw new EntryError("이 소속의 회사 이메일이 아닙니다", 409);
    const account = createHmac("sha256", this.o.store.qualAccountKey())
      .update(email)
      .digest("hex");
    this.o.store.transaction(() => {
      if (this.o.store.qualIssue(input.periodId, account) === null)
        throw new EntryError(
          "이 계정은 이번 기간 소속을 아직 받지 않았습니다. 다시 발급 없이 그냥 받으면 됩니다",
          409,
        );
      if (this.o.store.qualReissue(input.periodId, account) !== null)
        throw new EntryError(
          "이 계정은 이번 기간에 이미 다시 발급을 허락받았습니다",
          409,
        );
      this.o.store.qualReissueAllow(input.periodId, account, this.now());
    });
    this.o.log?.(
      `소속 다시 발급 허락: 기간 ${input.periodId.slice(0, 12)}(누구인지는 남기지 않는다)`,
    );
    return { allowed: true };
  }

  /**
   * 도장 받기: 기관 계정을 확인하고, 이번 기간에 처음이면 가린 값에 도장을 찍어 돌려준다.
   * 서버가 아는 것은 "이 계정(HMAC)이 이 기간에 받았다"뿐이다. 무엇에 찍었는지는 모른다(블라인드).
   * 같은 계정이 같은 가린 값을 다시 보내면(응답을 못 받은 경우) 같은 도장을 다시 준다
   */
  async issueStamp(input: {
    periodId: string;
    idToken: string;
    blinded: Uint8Array;
    ip: string;
  }): Promise<{ blindStamp: Uint8Array }> {
    const q = this.o.qualification;
    if (!q) throw new EntryError("지금은 소속을 발급하지 않습니다", 404);
    const prefix = ipPrefix(input.ip);
    const day = String(Math.floor(this.now() / 86400));
    if (
      this.counters.count("qual", day, prefix) >=
      (q.issuesPerPrefixPerDay ?? 200)
    )
      throw new EntryError(
        "같은 곳에서 오늘 보낸 자격 요청이 너무 많습니다",
        429,
      );
    // 횟수는 신원 확인까지 통과한 요청만 센다(2026-11-01 별도 검토 7번). 엉터리 요청으로 같은 곳 동료들의 몫을
    // 다 쓰지 못하게. 실패한 요청은 구글 공개 열쇠로 서명만 확인하고(캐시) 끝난다
    if (input.blinded.length !== STAMP_LENGTH)
      throw new EntryError("가린 값은 48바이트입니다");
    const info = (await this.qualInfo()).periods.find(
      (p) => p.id === input.periodId,
    );
    if (!info) throw new EntryError("효력이 생긴 자격 기간이 아닙니다", 404);
    const state = this.opsAt(
      Math.max(1, roundAt(this.schedule(), this.now()) ?? 1),
    );
    const period = state.periods.find((p) => toHex(p.id) === input.periodId);
    const affiliation = period
      ? state.affiliations.find((a) => equalBytes(a.id, period.affiliation))
      : undefined;
    const config = affiliation
      ? q.affiliations.get(affiliation.fields.name)
      : undefined;
    if (!period || !info.open || !config)
      throw new EntryError("지금은 받을 수 없는 자격입니다", 409);

    // 신원 확인(방법마다). 화면이 보낸 이메일·도메인은 믿지 않는다
    let account: string;
    if (config.kind === "google") {
      if (!q.verifyGoogle)
        throw new EntryError("구글 로그인을 준비 중입니다", 503);
      let who: Awaited<ReturnType<GoogleTokenVerifier>>;
      try {
        who = await q.verifyGoogle(input.idToken);
      } catch (err) {
        if (err instanceof GoogleTokenError)
          throw new EntryError(err.message, 401);
        throw new EntryError("구글 로그인을 확인하지 못했습니다", 502);
      }
      // ID 토큰이 이 가린 값을 위해 받은 것인지(새어 나간 토큰으로 남의 몫을 먼저 받지 못하게, 2026-10-31 보안 검토 B7)
      if (who.nonce !== qualLoginNonce(input.blinded))
        throw new EntryError(
          "로그인과 요청이 맞지 않습니다. 다시 로그인해 주세요",
          401,
        );
      const domain = config.domain.toLowerCase();
      const email = who.email.toLowerCase();
      if (
        !who.emailVerified ||
        who.hd?.toLowerCase() !== domain ||
        !email.endsWith(`@${domain}`)
      )
        throw new EntryError(
          `${ro(affiliation?.fields.method ?? "기관 계정")} 로그인해 주세요`,
          403,
        );
      account = createHmac("sha256", this.o.store.qualAccountKey())
        .update(email)
        .digest("hex");
    } else {
      throw new EntryError("모르는 확인 방법입니다", 500);
    }
    this.counters.add("qual", day, prefix);

    const secret = this.o.store.qualKeySecret(toHex(period.issuerKey));
    if (!secret) {
      this.o.log?.(
        `자격 기간 ${input.periodId.slice(0, 12)}의 도장 비밀 열쇠가 이 서버에 없다`,
      );
      throw new EntryError(
        "지금은 이 기간의 소속 도장을 찍을 수 없습니다. 잠시 뒤 다시 해 주세요",
        500,
      );
    }
    const blindedHex = toHex(input.blinded);
    let blindStamp: Uint8Array;
    try {
      blindStamp = signBlinded(secret, input.blinded);
    } catch {
      throw new EntryError("가린 값이 곡선 위 점이 아닙니다");
    }
    this.o.store.transaction(() => {
      const before = this.o.store.qualIssue(input.periodId, account);
      if (before === null) {
        this.o.store.qualIssueAdd(input.periodId, account, blindedHex);
        return;
      }
      if (before === blindedHex) return;
      // 국장이 허락한 다시 발급(docs/36 11-27): 쓰지 않은 허락이면 새 가린 값에 한 번 더 찍는다
      const reissue = this.o.store.qualReissue(input.periodId, account);
      if (reissue?.blinded === null) {
        this.o.store.qualReissueUse(input.periodId, account, blindedHex);
        return;
      }
      if (reissue?.blinded === blindedHex) return;
      throw new EntryError("이번 기간 자격을 이미 받았습니다", 409);
    });
    return { blindStamp };
  }

  /**
   * 앵커: 장부를 처음 만들 때 처음 일정표를 main에 한 번 남기고, 닫힌 회차를 차례대로 바깥에 남긴다. 회차 진행(봉인 기한)을 막지 않게 tick과 따로 돈다.
   * 한 번에 하나만 돌고, 실패하면 1분 쉰 뒤 그 회차부터 다시 보낸다(재시작해도 저장소의 표시로 이어진다).
   * 장부 JSON 사본(docs/36 11-16): 그 브랜치에 바로 앞 회차까지 사본이 있으면 회차 사본을 앵커와 같은 커밋에 싣는다.
   * 빠진 지난 회차는 먼저 몇 커밋으로 묶어 채운다. 사본을 올리지 못해도 앵커 파일은 따로 남기고, 사본은 10분 뒤 다시 채운다
   */
  /**
   * 관측 전 봉인 사본(docs/36 11-20·11-51, 보안 표 O10): drand가 나오기 전에 봉인 파일을 앵커 저장소에 올린다.
   * - 정식 회차: 사본이 유효의 조건이다. 공개 전 봉인(`pendingSeal`)을 main에 올리고 다시 읽어 확인하면 표시해 두고,
   *   sealDue가 그 글을 공개한다. 실패하면 기한(drand − 60초)까지 5초마다 다시
   * - 시험 회차: 공개한 봉인 파일을 뒤따라 올린다. 나중에 그 회차를 무효로 닫으면 검사가 실패로 잡는다.
   *   drand가 지난 회차는 올려도 증거가 못 되므로 건너뛰고 「놓침」으로 센다. 실패하면 15초 뒤 다시
   * 회차 앵커와 한 줄로 차례대로 돈다(둘이 겹치면 브랜치 옮기기가 한쪽 실패해 사본이 밀린다). 앵커를 보내는 중이면
   * 앵커 흐름이 커밋마다 먼저 이것을 처리한다(관측 전에 올려야 하므로 앞세운다).
   */
  private earlySealing: Promise<void> | null = null;
  private nextEarlySealTry = 0;
  private nextPendingTry = 0;

  private startEarlySeal(): void {
    const { store } = this.o;
    if (this.earlySealing || this.anchoring) return;
    const pending = store.pendingSeal();
    const pendingDue =
      pending !== null &&
      !pending.confirmed &&
      this.now() >= this.nextPendingTry;
    const trialDue =
      store.earlySealed() < store.lastSealed() &&
      this.now() >= this.nextEarlySealTry;
    // 처음 일정표 앵커(main 브랜치를 만든다)가 먼저다. 그 뒤로는 앵커 흐름이 처음에 이것을 처리한다
    if (!store.genesisAnchored() || (!pendingDue && !trialDue)) return;
    this.earlySealing = this.earlySealDue().finally(() => {
      this.earlySealing = null;
    });
  }

  /** 정식 회차의 공개 전 봉인을 main에 올리고 다시 읽어 확인한다(docs/36 11-51) */
  private async pushPendingSeal(): Promise<void> {
    const { store } = this.o;
    const pending = store.pendingSeal();
    if (!pending || pending.confirmed || this.now() < this.nextPendingTry)
      return;
    const { round } = pending;
    const schedule = this.schedule();
    const deadline = earlySealDeadline(schedule, round);
    if (this.now() >= deadline) return; // 그 뒤는 sealDue가 GitHub를 읽어 정한다
    const ledger = ledgerId(this.genesis);
    const branch = anchorBranch(schedule, round);
    const path = earlySealPath(ledger, round);
    // 보내기 전에 표시한다: 응답을 잃어도 올라갔을 수 있다
    if (!pending.pushed) store.setPendingSeal({ ...pending, pushed: true });
    try {
      await this.o.anchor.earlySeal(
        branch,
        { path, text: pending.text },
        earlySealCommitMessage(ledger, round),
      );
      const found = await this.o.anchor.earlySealStatus(branch, path);
      if (!found || found.text !== pending.text)
        throw new Error("다시 읽은 사본이 올린 글과 다르다");
      if (found.commitDate === null || found.commitDate > deadline) {
        // 다시 올려도 커밋 시각은 그대로다. 기한이 지나면 sealDue가 무효로 닫는다
        this.nextPendingTry = deadline;
        this.o.log?.(
          `${round}회차 관측 전 사본의 커밋 시각이 기한보다 늦거나 없다(${found.commitDate})`,
        );
        return;
      }
      store.setPendingSeal({ ...pending, pushed: true, confirmed: true });
    } catch (err) {
      if (err instanceof EarlySealExists) {
        // 되살린 DB처럼 남긴 글을 잃어 토큰을 새로 받은 회차다. 먼저 올라 있는 사본은 고치지 않고, 쓸 수 있으면 그것으로 봉인한다
        const parts = this.sealParts(round);
        const found = await this.readEarlySeal(round);
        if (found !== "error") {
          if (found && (await this.usableCopy(found, deadline, parts)))
            store.setPendingSeal({
              round,
              text: found.text,
              pushed: true,
              confirmed: true,
            });
          else {
            // 쓸 수 없는 사본은 다시 봐도 그대로다. 기한이 지나면 sealDue가 무효로 닫는다
            this.nextPendingTry = deadline;
            this.o.log?.(
              `${round}회차 관측 전 사본이 이미 있지만 이 회차의 봉인으로 쓸 수 없다`,
            );
          }
          return;
        }
      }
      this.nextPendingTry = this.now() + PENDING_RETRY;
      this.o.log?.(
        `${round}회차 관측 전 사본을 올리지 못해 ${PENDING_RETRY}초 뒤 다시 시도한다: ${String(err)}`,
      );
    }
  }

  private async earlySealDue(): Promise<void> {
    const { store } = this.o;
    if (!store.genesisAnchored()) return;
    await this.pushPendingSeal();
    if (this.now() < this.nextEarlySealTry) return;
    const ledger = ledgerId(this.genesis);
    for (
      let round = store.earlySealed() + 1;
      round <= store.lastSealed();
      round++
    ) {
      const schedule = this.schedule();
      const { closesAt } = roundTimes(schedule, round);
      const late = this.now() >= drandTime(drandRoundForClose(closesAt));
      // 정식 회차는 공개 전에 올렸고(pushPendingSeal), 무효로 닫힌 봉인(증거 없음)은 올릴 까닭이 없다
      if (
        this.earlySealRequired(schedule, round) ||
        !store.seal(round)?.log ||
        this.copiedSeals.has(round)
      ) {
        store.setEarlySealed(round);
        continue;
      }
      // 시험 회차인데 drand가 지났다: 올려도 증거가 못 된다. 올린 것으로 세지 않고 놓침으로 남긴다
      if (late) {
        store.addEarlySealMissed(round);
        store.setEarlySealed(round);
        this.o.log?.(
          `${round}회차 관측 전 사본을 drand 전에 올리지 못했다(놓침)`,
        );
        continue;
      }
      try {
        await this.o.anchor.earlySeal(
          anchorBranch(schedule, round),
          {
            path: earlySealPath(ledger, round),
            text: this.o.publisher.sealFile(round).text,
          },
          earlySealCommitMessage(ledger, round),
        );
        store.setEarlySealed(round);
      } catch (err) {
        this.nextEarlySealTry = this.now() + 15;
        this.o.log?.(
          `${round}회차 결과 결정 전 봉인 사본을 올리지 못해 15초 뒤 다시 시도한다: ${String(err)}`,
        );
        return;
      }
    }
  }

  /** 시험용: 돌고 있는 추첨 전 봉인 사본 보내기가 끝날 때까지 */
  async earlySealIdle(): Promise<void> {
    await this.earlySealing;
  }

  private anchoring: Promise<void> | null = null;
  private nextAnchorTry = 0;
  private nextMirrorTry = 0;
  /**
   * 앵커 파일이 이미 다른 내용으로 있어 앵커를 멈췄다(docs/36 11-83). 다시 보내도 같으므로 다시 띄울 때까지 보내지 않는다.
   * 회차 진행과 관측 전 사본은 따로 돌아 이어지고, `anchorLag`가 늘어 감시가 알린다
   */
  private anchorStopped = false;

  /** 앵커를 남기지 못했다: 다른 내용이 있으면 멈추고, 그 밖에는 1분 뒤 다시 */
  private anchorFailed(what: string, err: unknown): void {
    if (err instanceof AnchorExists) {
      this.anchorStopped = true;
      this.o.log?.(
        `${what} 앵커를 멈춘다. 장부와 앵커가 어긋나 사람이 봐야 한다: ${String(err)}`,
      );
      return;
    }
    this.nextAnchorTry = this.now() + 60;
    this.o.log?.(
      `${what} 앵커를 남기지 못해 1분 뒤 다시 시도한다: ${String(err)}`,
    );
  }

  private startAnchoring(): void {
    if (this.anchoring || this.anchorStopped || this.now() < this.nextAnchorTry)
      return;
    const { store } = this.o;
    const anchored = store.anchored();
    const branchNow =
      anchored > 0 ? anchorBranch(this.schedule(), anchored) : "";
    const mirrorBehind =
      anchored > 0 &&
      this.now() >= this.nextMirrorTry &&
      (store.mirrored(branchNow) < anchored ||
        store.lightMirrored(branchNow) < store.mirrored(branchNow));
    if (
      store.genesisAnchored() &&
      anchored >= store.recordCount() &&
      !mirrorBehind
    )
      return;
    // 추첨 전 봉인 사본을 보내는 중이면 그것이 끝난 뒤에(브랜치를 한 줄로 옮긴다)
    const early = this.earlySealing ?? Promise.resolve();
    this.anchoring = early
      .then(() => this.anchorDue())
      .finally(() => {
        this.anchoring = null;
      });
  }

  private async anchorDue(): Promise<void> {
    const { store } = this.o;
    const ledger = ledgerId(this.genesis);
    if (!store.genesisAnchored()) {
      try {
        await this.o.anchor.anchorGenesis(this.genesis);
        store.setGenesisAnchored();
      } catch (err) {
        this.anchorFailed("처음 일정표", err);
        return;
      }
    }
    await this.earlySealDue();
    // 이미 앵커를 남긴 회차의 사본이 빠졌으면(사본을 올리기 전 판에서 남긴 회차 등) 먼저 채운다
    const anchored = store.anchored();
    if (anchored > 0) {
      const branch = anchorBranch(this.schedule(), anchored);
      // 채울 것이 있을 때만 기다린다(없으면 앵커 흐름이 예전과 같은 차례로 돈다)
      if (store.lightMirrored(branch) < store.mirrored(branch))
        await this.fillLightMirror(ledger, branch);
      await this.fillMirror(ledger, branch, anchored);
    }
    for (
      let round = store.anchored() + 1;
      round <= store.recordCount();
      round++
    ) {
      const record = store.record(round);
      if (!record) return;
      const entry = {
        ledger,
        round,
        record: toHex(recordHash(record)),
        seal: sealLogId(store.seal(round)?.log),
      };
      await this.earlySealDue();
      const branch = anchorBranch(this.schedule(), round);
      await this.fillMirror(ledger, branch, round - 1);
      let files: RepoFile[] = [];
      if (store.mirrored(branch) === round - 1)
        try {
          files = this.mirrorFiles(ledger, round, round);
        } catch (err) {
          this.mirrorFailed(`${round}회차 장부 사본을 만들지`, err);
        }
      try {
        if (files.length > 0)
          try {
            await this.o.anchor.anchor(entry, branch, files);
            this.setMirrored(branch, round, round);
          } catch (err) {
            if (err instanceof AnchorExists) throw err;
            // 사본 때문에 앵커가 밀리지 않게 앵커 파일만 따로 남긴다
            this.mirrorFailed(`${round}회차 장부 사본을 올리지`, err);
            await this.o.anchor.anchor(entry, branch);
          }
        else await this.o.anchor.anchor(entry, branch);
        store.setAnchored(round);
      } catch (err) {
        this.anchorFailed(`${round}회차`, err);
        return;
      }
    }
  }

  private mirrorFailed(what: string, err: unknown): void {
    this.nextMirrorTry = this.now() + 600;
    this.o.log?.(`${what} 못해 10분 뒤 다시 시도한다: ${String(err)}`);
  }

  /**
   * 그 브랜치의 사본을 to회차까지 채운다. 커밋 하나에 글 크기 상한(`mirrorCommitBytes`)만큼 회차를 묶는다.
   * 실패하면 기록만 남기고 10분 뒤 다시(회차 진행·앵커는 막지 않는다)
   */
  private async fillMirror(
    ledger: string,
    branch: string,
    to: number,
  ): Promise<void> {
    const { store } = this.o;
    const limit = this.o.mirrorCommitBytes ?? 2_000_000;
    while (store.mirrored(branch) < to && this.now() >= this.nextMirrorTry) {
      const from = store.mirrored(branch) + 1;
      await this.earlySealDue();
      try {
        let last = from;
        let bytes = 0;
        for (let round = from; round <= to; round++) {
          const size = this.o.publisher
            .roundFiles(round)
            .reduce((n, f) => n + f.text.length, 0);
          if (round > from && bytes + size > limit) break;
          bytes += size;
          last = round;
        }
        await this.o.anchor.mirror(
          branch,
          this.mirrorFiles(ledger, from, last),
          mirrorCommitMessage(ledger, from, last),
        );
        this.setMirrored(branch, from, last);
        this.o.log?.(
          `앵커 저장소 ${branch}에 ${obj(mirrorCommitMessage(ledger, from, last))} 올렸다`,
        );
      } catch (err) {
        this.mirrorFailed(
          `${branch}에 ${from}회차부터 장부 사본을 채우지`,
          err,
        );
      }
    }
  }

  /** from~to 회차 사본을 올렸다. 회차 파일과 함께 가벼운 기록도 올라가므로 빈틈이 없으면 그 진행도 옮긴다 */
  private setMirrored(branch: string, from: number, to: number): void {
    const { store } = this.o;
    store.setMirrored(branch, to);
    if (store.lightMirrored(branch) >= from - 1)
      store.setLightMirrored(branch, to);
  }

  /**
   * 가벼운 기록을 내기 전에 사본에 오른 회차(운영 장부의 지난 회차)의 가벼운 기록 파일·묶음을 채운다(docs/36 11-30).
   * 커밋 하나에 글 크기 상한만큼. 실패하면 기록만 남기고 10분 뒤 다시
   */
  private async fillLightMirror(ledger: string, branch: string): Promise<void> {
    const { store, publisher } = this.o;
    const limit = this.o.mirrorCommitBytes ?? 2_000_000;
    while (
      store.lightMirrored(branch) < store.mirrored(branch) &&
      this.now() >= this.nextMirrorTry
    ) {
      const from = store.lightMirrored(branch) + 1;
      const to = store.mirrored(branch);
      await this.earlySealDue();
      try {
        let last = from;
        let bytes = 0;
        for (let round = from; round <= to; round++) {
          const size = publisher
            .lightFiles(round, round)
            .reduce((n, f) => n + f.text.length, 0);
          if (round > from && bytes + size > limit) break;
          bytes += size;
          last = round;
        }
        const files = publisher.lightFiles(from, last);
        const message = mirrorCommitMessage(ledger, from, last).replace(
          "장부 파일",
          "가벼운 기록 파일",
        );
        if (files.length > 0)
          await this.o.anchor.mirror(
            branch,
            files.map((f) => ({
              path: ledgerMirrorPath(ledger, f.path),
              text: f.text,
            })),
            message,
          );
        store.setLightMirrored(branch, last);
        this.o.log?.(`앵커 저장소 ${branch}에 ${obj(message)} 올렸다`);
      } catch (err) {
        this.mirrorFailed(
          `${branch}에 ${from}회차부터 가벼운 기록 사본을 채우지`,
          err,
        );
      }
    }
  }

  /** from~to 회차 사본(1회차부터면 genesis.json 포함)과 to회차까지를 가리키는 head.json */
  private mirrorFiles(ledger: string, from: number, to: number): RepoFile[] {
    const { store, publisher } = this.o;
    const record = store.record(to);
    if (!record) throw new Error(`${to}회차 기록이 없다`);
    const files: MirrorFile[] = [];
    if (from === 1) files.push(publisher.genesisFile());
    for (let round = from; round <= to; round++)
      files.push(...publisher.roundFiles(round));
    files.push(
      Publisher.headFile({
        rounds: to,
        head: toHex(recordHash(record)),
        sealed: to,
        serverKey: toBase64Url(this.sealFor(to + 1).publicKey),
      }),
    );
    return files.map((f) => ({
      path: ledgerMirrorPath(ledger, f.path),
      text: f.text,
    }));
  }

  /** 시험용: 돌고 있는 앵커 보내기가 끝날 때까지 */
  async anchorIdle(): Promise<void> {
    await this.anchoring;
  }

  private alertDrand(round: number): void {
    const now = this.now();
    const wait = this.waitingDrand.get(round) ?? { since: now, alerted: 0 };
    this.waitingDrand.set(round, wait);
    // 대체 난수를 쓰지 않고 기다린다. 오래 걸리면 10분마다 운영자에게 알린다(docs/36 3절)
    if (
      now - wait.since >= (this.o.drandAlertAfter ?? 30 * 60) &&
      now - wait.alerted >= 600
    ) {
      wait.alerted = now;
      this.o.log?.(
        `${round}회차 drand 값을 ${Math.floor((now - wait.since) / 60)}분째 받지 못했다`,
      );
    }
  }

  /** 다 찬 10·100회차 묶음 파일(받는 요청 수 줄이기). 못 써도 낱개 파일이 있으니 회차는 그대로 닫는다 */
  private publishBundles(): void {
    try {
      this.o.publisher.bundles(this.o.store.recordCount());
    } catch (err) {
      this.o.log?.(
        `장부 묶음 파일을 쓰지 못했다: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    // 가벼운 기록 파일(docs/36 11-30): 띄울 때 지난 회차도 채운다. 못 써도 회차는 닫는다(화면은 회차 파일로 돌아가지 않으니 기록에 남긴다)
    try {
      this.o.publisher.lights(this.o.store.recordCount());
    } catch (err) {
      this.o.log?.(
        `가벼운 기록 파일을 쓰지 못했다: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private publishHead(): void {
    this.o.publisher.head({
      rounds: this.o.store.recordCount(),
      head: toHex(this.head()),
      sealed: this.o.store.lastSealed(),
      serverKey: toBase64Url(
        this.sealFor(this.o.store.recordCount() + 1).publicKey,
      ),
    });
  }

  /**
   * 회차 round에 쓰는 관인 열쇠(docs/36 11-25): 장부의 관인 내력이 다음 관인 열쇠를 가리키면 그것, 아니면 지금 열쇠.
   * 효력 회차가 열리면 다시 띄우지 않아도 저절로 바뀐다
   */
  private sealFor(round: number): ServerKey {
    const next = this.o.nextServerKey;
    if (!next) return this.o.serverKey;
    const key = sealKeyAt(this.ops, round);
    return key && equalBytes(key, next.publicKey) ? next : this.o.serverKey;
  }

  /**
   * 장부가 정한 관인(관인 내력, 없으면 관인으로 서명한 것이 있을 때 지난번 head.json의 관인)이 지금·다음 열쇠 파일과 다르면 그 까닭.
   * 장부가 비었거나 맞으면 null
   */
  sealKeyProblem(): string | null {
    const round = this.o.store.recordCount() + 1;
    const current = this.o.serverKey.publicKey;
    const next = this.o.nextServerKey?.publicKey ?? null;
    const matches = (key: Uint8Array) =>
      equalBytes(key, current) || (next !== null && equalBytes(key, next));
    const ledger = sealKeyAt(this.ops, round);
    if (ledger)
      return matches(ledger)
        ? null
        : `장부가 정한 ${round}회차 관인 ${sealFingerprint(ledger)}의 열쇠 파일이 없다(지금 열쇠 파일 ${sealFingerprint(current)})`;
    if (!this.publishedSeal || !this.o.store.hasSignedData()) return null;
    let published: Uint8Array;
    try {
      published = fromBase64Url(this.publishedSeal);
    } catch {
      return "지난번 head.json의 관인을 읽지 못했다";
    }
    return matches(published)
      ? null
      : `지난번 공개한 관인 ${sealFingerprint(published)}의 열쇠 파일이 없다(지금 열쇠 파일 ${sealFingerprint(current)})`;
  }

  /** 시작 기록에 찍을 관인 상태: 지금·다음 관인 지문과 장부가 정한 관인과 맞는지(운영 상태를 읽은 뒤) */
  sealReport(): string[] {
    const round = this.o.store.recordCount() + 1;
    const current = this.o.serverKey.publicKey;
    const next = this.o.nextServerKey?.publicKey ?? null;
    const lines = [`관인 지문(지금 열쇠 파일) ${sealFingerprint(current)}`];
    if (next) lines.push(`관인 지문(다음 열쇠 파일) ${sealFingerprint(next)}`);
    const ledger = sealKeyAt(this.ops, round);
    const pending = this.ops.ops.find(
      (e) => e.status === "pending" && e.op.kind === "seal-rotate",
    );
    if (pending && pending.op.kind === "seal-rotate")
      lines.push(
        `관인 교체 예고 중: ${pending.op.effectiveRound}회차부터 ${sealFingerprint(pending.op.pub)}${next && equalBytes(next, pending.op.pub) ? "(다음 열쇠 파일과 같다)" : "(다음 열쇠 파일과 다르다! 그 회차부터 서명하지 못한다)"}`,
      );
    if (
      ledger &&
      !equalBytes(ledger, current) &&
      !(next && equalBytes(ledger, next))
    )
      lines.push(
        `오류: 장부가 정한 ${round}회차 관인 ${sealFingerprint(ledger)}의 열쇠 파일이 없다. 접수증·관인 기록 서명이 검사에서 틀린다`,
      );
    return lines;
  }
}

function describeOp(op: Operation): string {
  const kind = OP_NAMES[op.kind];
  const who =
    op.signer.role === "seal" ? "관인" : directorFingerprint(op.signer.pub);
  const what =
    op.kind === "director-add" || op.kind === "director-remove"
      ? ` ${directorFingerprint(op.pub)}`
      : op.kind === "affiliation-add" || op.kind === "affiliation-update"
        ? ` ${op.fields.name}`
        : "";
  const when = op.kind === "cancel" ? "바로" : `${op.effectiveRound}회차부터`;
  return `${kind}${what}(서명 ${who}, ${when})`;
}

function describeEntry(e: ScheduleEntry): string {
  return `${e.fromRound}회차부터 ${e.phase === "live" ? "정식" : e.phase === "trial" ? "시험" : ""} ${e.length / 60}분 회차`;
}
