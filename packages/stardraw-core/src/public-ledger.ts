import { obj, subj } from "@game/core/josa";
import {
  anchorBranch,
  anchorRound,
  earlySealPath,
  GENESIS_ANCHOR_BRANCH,
  GENESIS_ANCHOR_PATH,
  githubGenesisVerifier,
  githubLedgerBase,
  ledgerId,
  parseGenesisAnchorFile,
  rawFile,
} from "./anchor";
import { type AnchorList, listedAnchorVerifier } from "./anchor-list";
import { ANCHOR_NOTICE_LABEL, anchorNotices } from "./anchor-notice";
import { ANCHOR_PAST_LABEL, anchorPastItem } from "./anchor-past";
import { breather } from "./breathe";
import {
  equalBytes,
  fromBase64Url,
  fromHex,
  taggedHash,
  toBase64Url,
  toHex,
} from "./bytes";
import {
  type BeaconVerifier,
  type DrandBeacon,
  drandRandomness,
  drandRoundForClose,
  fetchQuicknetBeacon,
} from "./drand";
import { drawNumbers, drawSeed, RANKS, type Rank, rankOf } from "./draw";
import {
  ACTIVITY_LABEL,
  EARLY_SEAL_LABEL,
  type EarlySealScope,
  earlySealDeadline,
  earlySealItems,
  FOCUS_API_CALLS,
  type GitHubWitness,
  githubWitness,
  MALFORMED,
  type Malformed,
  requiresEarlySeal,
  UNKNOWN,
  type Unknown,
} from "./early-seal";
import {
  type LightOutcome,
  roundSummary,
  sameSummary,
  surveyLightFiles,
} from "./light";
import { decodeOr, MalformedLedgerFile, readJsonFile } from "./malformed-file";
import {
  type DirectorHistoryLine,
  directorHistory,
  type OperationsView,
  operationsView,
  type QualPeriodView,
  sealKeyAt,
} from "./operations";
import {
  fetchFailure,
  type PoliteFetchOptions,
  politeFetch,
} from "./polite-fetch";
import { decodeRecord, type RoundRecord, recordHash } from "./record";
import { decodeRegistration, type KeyRegistration } from "./registration";
import { sealDigest } from "./round";
import { roundList } from "./round-list";
import { checkSchedule, phaseOf, roundTimes, type Schedule } from "./schedule";
import {
  type CopyArchive,
  copyPast,
  readSealCopy,
  readSealEvidence,
} from "./seal-copy";
import { DEFAULT_WEBAUTHN_POLICY } from "./signature";
import { decodeTicket, type Ticket, ticketId } from "./ticket";
import { TRIAL_COPIES_LABEL, trialCopiesItem } from "./trial-copies";
import {
  DEFAULT_TSA_MIN,
  SERVER_TSA_MIN,
  type TsaAuthority,
  type TsaProof,
  type TsaProofCheck,
  verifyTsaProof,
} from "./tsa";
import {
  type AnchorRounds,
  type LedgerItem,
  type LedgerProblem,
  type Problem,
  proveMembership,
  ROOT_LOG_SKIPPED,
  type VerifyReport,
  verifyLedger,
  verifyMembership,
} from "./verify";

/**
 * 공개 장부 파일 검사(docs/36 7절). 검증하기 페이지(`/stardraw/verify`)의 「장부 전체 검사」와
 * 터미널 검사기(`packages/stardraw-cli`)가 같이 쓴다.
 *
 * 서버의 공개 장부 파일(`/ledger/genesis.json`, `head.json`, `seals/N.json`, `rounds/N.json`)만 받아
 * 처음부터 다시 계산한다(`verifyLedger`). drand 서명(quicknet BLS), 봉인 시각 인증 토큰(TSA),
 * 앵커 저장소(GitHub raw)의 처음 일정표와 회차 기록 해시도 본다. 작업 증명은 회차마다 표본만 계산한다.
 */

/** 앵커 저장소(docs/36 11-7). 시험 단계 회차는 trial, 정식 단계 회차와 처음 일정표는 main 브랜치 */
export const STARDRAW_ANCHOR_REPO = "ybbarng/stardraw-ledger";

/**
 * 검사 항목 상태. warn(주의)은 규칙에 어긋나지 않지만 사람이 꼭 보아야 하는 것(예: 무효 회차).
 * 장부가 통과했는지는 fail만으로 정한다(warn은 통과를 바꾸지 않는다)
 */
export type CheckStatus = "pass" | "fail" | "skip" | "warn";

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail?: string;
}

/** 처음 일정표부터 장부를 따라가며 구한 값 */
export interface WalkedLedger {
  stopped: false;
  /** 서버 장부의 종류(시험/정식). 연습 장부는 practice */
  mode: "trial" | "live" | "practice";
  head: string;
  /** 국장 열쇠 내력(지정·빼기·취소, docs/36 11-12). 서버 설정으로 몰래 바꿔도 여기 드러난다 */
  directors: DirectorHistoryLine[];
  /** 운영 기록·소속·국장 열쇠 */
  operations: OperationsView;
  /** 자격 기간마다 발급 수와 응모권에 쓰인 서로 다른 자격 수(docs/36 11-13) */
  qualification: QualificationSummary[];
}

/**
 * 처음 일정표가 규칙에 맞지 않아 장부를 따라가지 않았다. 따라가야 나오는 값은 구하지 못했으므로 모두 null이다.
 * 회차 파일끼리만 견주는 항목(봉인 파일·가벼운 기록)은 이때도 본다
 */
export type StoppedLedger = { stopped: true } & {
  [K in Exclude<keyof WalkedLedger, "stopped">]: null;
};

export type CheckResult = {
  source: "server" | "practice";
  rounds: number;
  tickets: number;
  registrations: number;
  powChecked: number;
  items: CheckItem[];
  problems: LedgerProblem[];
  skipped: string[];
} & (WalkedLedger | StoppedLedger);

/** 검사 보고에서 장부를 따라가며 구한 값을 뽑는다 */
export function walkedLedger(
  report: VerifyReport,
  records: number,
  mode: (schedule: Schedule) => WalkedLedger["mode"],
): WalkedLedger | StoppedLedger {
  return report.stopped
    ? {
        stopped: true,
        mode: null,
        head: null,
        directors: null,
        operations: null,
        qualification: null,
      }
    : {
        stopped: false,
        mode: mode(report.schedule),
        head: toHex(report.head),
        directors: directorHistory(report.operations),
        operations: operationsView(report.operations, records, report.head),
        qualification: qualificationSummary(report, records),
      };
}

export interface QualificationSummary extends QualPeriodView {
  /** 응모권에 쓰인 서로 다른 자격 수 */
  used: number;
  /** 도장 열쇠 지문(사람이 대조하는 보조 표시) */
  fingerprint: string;
}

/** 검사 결과의 자격 기간 요약: 장부의 기간(효력이 생긴 것)과 쓰인 자격 수 */
export function qualificationSummary(
  report: VerifyReport,
  records: number,
): QualificationSummary[] {
  const view = operationsView(report.operations, records, report.head);
  return view.periods.map((p) => ({
    ...p,
    used: report.qualification.used[p.id] ?? 0,
    fingerprint: toHex(
      taggedHash("stardraw/issuer-fp/v1", fromBase64Url(p.issuerKey)),
    ).slice(0, 16),
  }));
}

/** 「소속과 상품 자격」 항목의 덧말: 기간마다 발급 수와 쓰인 자격 수 */
export function qualificationDetail(
  summary: readonly QualificationSummary[],
): string {
  return summary.length === 0
    ? "열린 자격 기간이 없습니다"
    : summary
        .map(
          (p) =>
            `${p.affiliationName} ${p.number}기 · 발급 ${p.issued} · 쓰인 자격 ${p.used}`,
        )
        .join(" / ");
}

export interface PublicGenesisFile {
  schedule: Schedule;
}
export interface PublicHeadFile {
  rounds: number;
  head: string;
  sealed: number;
  serverKey?: string;
}
export interface PublicSealFile {
  round: number;
  digest: string;
  loggedAt: number;
  /** 봉인 시각 증거(공개 시각 인증 토큰 등) */
  log?: unknown;
}
export interface PublicRoundFile {
  record: string;
  tickets: string[];
  registrations: string[];
}

/** 받아서 풀어 둔 공개 장부 */
export interface PublicLedger {
  genesis: Schedule;
  head: PublicHeadFile;
  records: RoundRecord[];
  tickets: Ticket[][];
  registrations: KeyRegistration[][];
  seals: PublicSealFile[];
}

export interface PublicCheckOptions {
  /** 서버 주소(예: https://game.byb.kr/stardraw-api). 그 아래 /ledger/… 를 받는다 */
  base: string;
  /** 회차마다 작업 증명을 계산할 표본 수(내 것·당첨 제외). 기본 8, 전부는 Infinity */
  powSample?: number;
  fetch?: typeof fetch;
  /** 시험만 바꿔 끼운다(기본은 quicknet BLS 확인) */
  beaconVerifier?: BeaconVerifier;
  /** 앵커 저장소(기본 STARDRAW_ANCHOR_REPO). null이면 앵커를 보지 않는다 */
  anchorRepo?: string | null;
  /** 시험만 바꿔 끼운다(기본은 core에 열쇠를 고정한 기관 `TSA_AUTHORITIES`) */
  tsaAuthorities?: readonly TsaAuthority[];
  /** 작업 증명까지 늘 전부 검사할 내 응모권 id */
  mine?: readonly Uint8Array[];
  /** 회차 파일을 받을 때마다 부른다(터미널 진행 표시) */
  onProgress?: (done: number, total: number) => void;
  /** 장부를 1회차부터 따라가며 한 회차를 다 볼 때마다 부른다(진행 표시) */
  onRound?: (done: number, total: number) => void;
  /**
   * 회차를 다 따라간 뒤 다음 항목을 보기 시작할 때 그 짧은 이름으로 부른다(진행 표시).
   * 회차마다 서명을 확인해 오래 걸리는 시각 인증은 한 회차를 볼 때마다 몇 회차까지 봤는지도 준다
   */
  onItem?: (name: string, done?: number, total?: number) => void;
  /** 이미 받아 둔 장부(`loadPublicLedger`). 주면 다시 받지 않는다 */
  ledger?: PublicLedger;
  /** 전에 받아 둔 장부다(터미널 검사기의 폴더). 앵커에 뒤 회차가 많이 있어도 주의로 올리지 않는다 */
  saved?: boolean;
  /** 무효 회차의 추첨 전 봉인 증거를 더 찾는 곳(터미널 검사기의 `--evidence` 폴더, docs/36 11-20) */
  earlySeals?: EarlySealSource;
  /** 무효 회차의 drand 값 받기(시험만 바꿔 끼운다. 기본은 drand 중계) */
  voidBeacon?: (drandRound: number) => Promise<DrandBeacon | null>;
  /** 한꺼번에 받는 수·다시 받기(시험은 손으로 옮기는 시계를 넣는다) */
  polite?: PoliteFetchOptions;
  /**
   * 정식 회차의 관측 전 사본 커밋 시각·활동 기록(api.github.com, docs/36 11-51). null이면 보지 않는다.
   * scope 기본 focus(검증 페이지: 고른 회차만, 요청 수 상한), 터미널 검사기는 all
   */
  github?: {
    scope?: EarlySealScope;
    /** api.github.com 인증 토큰(어디에도 찍지 않는다) */
    token?: string;
    /** api.github.com 받기(기본은 fetch 옵션) */
    fetch?: typeof fetch;
    /** 지금(초, 시험만) */
    now?: number;
  } | null;
}

const pad = (n: number) => String(n).padStart(6, "0");

/**
 * 묶음 파일(docs/36 7절 「장부 받기」). 서버는 10회차·100회차가 다 닫히면 그 구간의 회차·봉인 파일을
 * 한 파일로 묶어 함께 낸다(낱개 파일은 그대로 둔다). 끝난 묶음은 바뀌지 않아 오래 캐시된다.
 * 받는 쪽은 맞는 묶음이 있으면 묶음으로, 없으면(옛 서버, 아직 덜 찬 구간) 낱개로 받는다.
 */
export const BUNDLE_SIZES = [100, 10] as const;

export interface PublicBundleFile {
  v: 1;
  /** 묶음의 첫 회차(1, 11, 21… 또는 1, 101…) */
  first: number;
  size: number;
  rounds: PublicRoundFile[];
  seals: PublicSealFile[];
}

export const roundFilePath = (round: number) =>
  `/ledger/rounds/${pad(round)}.json`;
export const sealFilePath = (round: number) =>
  `/ledger/seals/${pad(round)}.json`;
export const bundleFilePath = (size: number, first: number) =>
  `/ledger/bundles/${size}/${pad(first)}.json`;

/** from~to 회차를 받을 조각: 큰 묶음부터, 맞지 않는 곳은 낱개(size 1) */
export function ledgerPieces(
  from: number,
  to: number,
): { first: number; size: number }[] {
  const pieces: { first: number; size: number }[] = [];
  let round = from;
  while (round <= to) {
    const size =
      BUNDLE_SIZES.find((s) => (round - 1) % s === 0 && round + s - 1 <= to) ??
      1;
    pieces.push({ first: round, size });
    round += size;
  }
  return pieces;
}

export interface LoadedRoundFile {
  round: PublicRoundFile;
  /** `seals: true`로 받았을 때만 */
  seal?: PublicSealFile;
}

export interface LoadRoundsOptions {
  /** 봉인 파일도 받는다(공개 장부 검사). 화면은 회차 파일만 쓴다 */
  seals?: boolean;
  onProgress?: ((done: number, total: number) => void) | undefined;
  polite?: PoliteFetchOptions;
}

/**
 * from~to 회차 파일을 받는다. 한꺼번에 몇 개만, 서버가 막으면 기다렸다 다시(`politeFetch`).
 * 닫힌 회차 파일과 묶음은 바뀌지 않으므로 브라우저 캐시를 쓴다
 */
export async function loadRoundFiles(
  base: string,
  fetchFn: typeof fetch,
  from: number,
  to: number,
  options: LoadRoundsOptions = {},
): Promise<LoadedRoundFile[]> {
  const f = politeFetch(fetchFn, options.polite);
  const total = Math.max(0, to - from + 1);
  const out: LoadedRoundFile[] = new Array(total);
  let done = 0;
  const finished = (n: number) => {
    done += n;
    options.onProgress?.(done, total);
  };
  const json = async <T>(path: string, what = path): Promise<T | null> => {
    const res = await f(`${base}${path}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(fetchFailure(what, res.status));
    return readJsonFile<T>(res, path);
  };
  const need = async <T>(path: string): Promise<T> => {
    const body = await json<T>(path);
    if (body === null) throw new Error(fetchFailure(path, 404));
    return body;
  };
  const single = async (round: number) => {
    const [file, seal] = await Promise.all([
      need<PublicRoundFile>(roundFilePath(round)),
      options.seals ? need<PublicSealFile>(sealFilePath(round)) : undefined,
    ]);
    out[round - from] = seal ? { round: file, seal } : { round: file };
    finished(1);
  };
  const bundle = async (first: number, size: number) => {
    const path = bundleFilePath(size, first);
    const body = await json<PublicBundleFile>(path);
    // 묶음을 내지 않는 서버(옛 판)면 낱개로
    if (body === null) {
      await Promise.all(
        Array.from({ length: size }, (_, i) => single(first + i)),
      );
      return;
    }
    if (
      body.first !== first ||
      body.size !== size ||
      body.rounds?.length !== size ||
      body.seals?.length !== size ||
      !Array.isArray(body.seals) ||
      body.seals.some((s, i) => s?.round !== first + i)
    )
      throw new MalformedLedgerFile(`${path}의 모양이 맞지 않습니다`);
    for (let i = 0; i < size; i++) {
      const round = body.rounds[i] as PublicRoundFile;
      const seal = body.seals[i] as PublicSealFile;
      out[first + i - from] = options.seals ? { round, seal } : { round };
    }
    finished(size);
  };
  await Promise.all(
    ledgerPieces(from, to).map((p) =>
      p.size === 1 ? single(p.first) : bundle(p.first, p.size),
    ),
  );
  return out;
}

/** 앵커 저장소에 올라간 장부 사본(docs/36 11-16) */
export interface GitHubLedgerSource {
  repo: string;
  /** 사본이 있는 브랜치: 정식 단계가 시작됐으면 main(지난 시험 회차까지 모두), 아니면 trial */
  branch: string;
  ledger: string;
  /** `loadPublicLedger`·`loadRoundFiles`에 넘기는 기준 주소 */
  base: string;
  /** 그 브랜치의 head.json(앵커에 오른 마지막 회차까지). raw 주소는 약 5분 캐시된다 */
  head: PublicHeadFile;
}

/**
 * 앵커 저장소에서 장부 사본을 찾는다. 장부 id는 주지 않으면 main의 genesis.txt에서 읽고,
 * 브랜치는 main → trial 순으로 head.json이 있는 곳을 쓴다. 없으면 던진다
 */
export async function findGitHubLedger(
  options: { repo?: string; ledger?: string; fetch?: typeof fetch } = {},
): Promise<GitHubLedgerSource> {
  const repo = options.repo ?? STARDRAW_ANCHOR_REPO;
  const fetchFn = options.fetch ?? ((...args) => fetch(...args));
  let ledger = options.ledger;
  if (!ledger) {
    const file = await rawFile(
      fetchFn,
      repo,
      GENESIS_ANCHOR_BRANCH,
      GENESIS_ANCHOR_PATH,
    );
    if (file === "missing")
      throw new Error(
        `앵커 저장소(${repo})에 ${subj(GENESIS_ANCHOR_PATH)} 없습니다`,
      );
    if (file === "unreachable")
      throw new Error(
        `앵커 저장소(${repo})의 ${obj(GENESIS_ANCHOR_PATH)} 받지 못했습니다`,
      );
    const hash = parseGenesisAnchorFile(file.text);
    if (!hash)
      throw new MalformedLedgerFile(
        `앵커 저장소(${repo})의 ${GENESIS_ANCHOR_PATH} 모양이 맞지 않습니다`,
      );
    ledger = hash.slice(0, 16);
  }
  for (const branch of ["main", "trial"]) {
    const base = githubLedgerBase(repo, branch, ledger);
    const res = await fetchFn(`${base}/ledger/head.json`, {
      cache: "no-store",
    });
    if (res.status === 404) continue;
    if (!res.ok)
      throw new Error(fetchFailure(`${branch}의 head.json`, res.status));
    const head = await readJsonFile<PublicHeadFile>(
      res,
      `${branch}의 head.json`,
    );
    return { repo, branch, ledger, base, head };
  }
  throw new Error(
    `앵커 저장소(${repo})에 장부 ${ledger}의 JSON 사본이 아직 없습니다`,
  );
}

/** 공개 장부 파일을 처음부터 받아 푼다 */
export async function loadPublicLedger(
  base: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
  onProgress?: (done: number, total: number) => void,
  polite?: PoliteFetchOptions,
): Promise<PublicLedger> {
  const f = politeFetch(fetchFn, polite);
  const get = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const res = await f(`${base}${path}`, init);
    if (!res.ok) throw new Error(fetchFailure(path, res.status));
    return readJsonFile<T>(res, path);
  };
  const genesis = await get<PublicGenesisFile>("/ledger/genesis.json");
  const head = await get<PublicHeadFile>("/ledger/head.json", {
    cache: "no-store",
  });
  if (!Number.isSafeInteger(head.rounds) || head.rounds < 0)
    throw new MalformedLedgerFile("/ledger/head.json의 모양이 맞지 않습니다");
  const files = await loadRoundFiles(base, f, 1, head.rounds, {
    seals: true,
    onProgress,
  });
  return {
    genesis: genesis.schedule,
    head,
    records: files.map((x, i) =>
      decodeOr(`${i + 1}회차 기록을`, () =>
        decodeRecord(fromBase64Url(x.round.record)),
      ),
    ),
    tickets: files.map((x, i) =>
      decodeOr(`${i + 1}회차 예측서 목록을`, () =>
        x.round.tickets.map((t) => decodeTicket(fromBase64Url(t))),
      ),
    ),
    registrations: files.map((x, i) =>
      decodeOr(`${i + 1}회차 열쇠 등록 목록을`, () =>
        x.round.registrations.map((r) => decodeRegistration(fromBase64Url(r))),
      ),
    ),
    seals: files.map((x) => x.seal as PublicSealFile),
  };
}

/** 장부 검사 항목의 이름(보이는 차례). 문제가 어느 항목인지는 문제를 내는 자리(verify.ts)가 정한다 */
const LEDGER_ITEMS: Record<LedgerItem, string> = {
  "anchor-genesis": "앵커의 처음 일정표",
  anchor: "앵커의 기록 해시",
  genesis: "처음 일정표",
  chain: "기록 사슬",
  registration: "열쇠 등록",
  pow: "작업 증명",
  nickname: "별명",
  qualification: "소속(증서·도장·발급 수)",
  ticket: "예측서 서명·한 사람 한 장",
  merkle: "예측 수·머클 루트",
  drand: "drand 순번·서명",
  void: "무효 회차 규칙",
  draw: "빛난 별·등수",
  schedule: "일정 변경",
  operations: "운영 기록(국장·관인 서명, 3회차 예고)",
  "seal-time": "봉인 시각 증거",
};

type ItemState = Pick<CheckItem, "status" | "detail">;
const skipped = (detail: string): ItemState => ({ status: "skip", detail });

const NO_ANCHOR = "앵커 저장소를 정하지 않았습니다";

/** 앵커의 처음 일정표가 어긋나지 않았을 때의 상태. 견주지 못했으면 건너뜀 */
function anchorGenesisState(
  anchor: VerifyReport["anchors"]["genesis"],
): ItemState {
  if (!anchor) return skipped(NO_ANCHOR);
  if (anchor.match === null)
    return skipped("앵커 저장소에 처음 일정표가 아직 없습니다");
  if (anchor.match === "unreachable")
    return skipped("앵커 저장소에서 처음 일정표를 받지 못했습니다");
  return { status: "pass" };
}

/**
 * 장부와 앵커의 끝이 이만큼까지 다른 것은 정상으로 본다. 앵커는 회차가 닫힌 뒤에 오르고, 장부를 받아 검사하는 사이에도
 * 회차가 닫힌다. 회차는 짧아도 10분이라(`MIN_ROUND_LENGTH`) 30분치다
 */
export const ANCHOR_LAG = 3;

/** 앵커 저장소에는 있는데 이 장부에는 없는 뒤 회차 */
export interface AnchorsBeyond {
  /** 받은 앵커 폴더 목록에서 본 회차 */
  rounds: readonly number[];
  /** 받지 못한 목록이 있어 더 있는지 모른다 */
  partial: boolean;
  /** 전에 받아 둔 장부다. 그 뒤에 닫힌 회차가 많아도 정상이다 */
  saved: boolean;
}

/**
 * 앵커의 기록 해시가 어긋나지 않았을 때의 상태: 하나도 견주지 못했으면 건너뜀, 일부만 견줬으면 통과에 나머지를 적는다.
 * 뒤 회차는 올라와 있는데 앞 회차가 없으면 빠진 것이라 주의로 올린다. 끝 회차가 `ANCHOR_LAG`보다 많이 없거나,
 * 이 장부에 없는 뒤 회차가 앵커에 그보다 많이 있어도 주의다
 */
function anchorState(
  anchor: AnchorRounds | null,
  beyond: AnchorsBeyond,
): ItemState {
  if (!anchor) return skipped(NO_ANCHOR);
  const { compared, missing, unreachable } = anchor;
  const total = compared.length + missing.length + unreachable.length;
  const list = (label: string, rounds: readonly number[]) =>
    rounds.length > 0 ? [`${label}: ${roundList(rounds, "회차")}`] : [];
  const after = [
    ...list("앵커에는 있는데 이 장부에 없음", beyond.rounds),
    ...(beyond.partial ? ["뒤 회차가 더 있는지 확인 못 함"] : []),
  ];
  const ahead = beyond.rounds.length;
  const cut = ahead > ANCHOR_LAG && !beyond.saved;
  if (total === 0) {
    const detail = ["닫힌 회차가 없습니다", ...after].join(" / ");
    return cut ? { status: "warn", detail } : skipped(detail);
  }
  if (missing.length === total && ahead === 0)
    return skipped("앵커 저장소에 이 장부의 기록이 아직 없습니다");
  if (unreachable.length === total && ahead === 0)
    return skipped("앵커 저장소에서 기록을 받지 못했습니다");
  // 이 장부보다 뒤의 회차가 올라와 있으면 없는 회차는 모두 중간에 빠진 것이다
  const last = ahead > 0 ? Infinity : (compared.at(-1) ?? 0);
  const gaps = missing.filter((r) => r < last);
  const tail = missing.filter((r) => r > last);
  const rest = [
    ...list("중간에 빠진 기록", gaps),
    ...list("기록 없음", tail),
    ...list("받지 못함", unreachable),
    ...after,
  ];
  if (compared.length === 0 && gaps.length === 0 && !cut)
    return skipped(rest.join(" / "));
  const odd = gaps.length > 0 || tail.length > ANCHOR_LAG || cut;
  if (rest.length === 0) return { status: "pass" };
  return {
    status: odd ? "warn" : "pass",
    detail: [`${total}개 가운데 ${compared.length}개 확인`, ...rest].join(
      " / ",
    ),
  };
}

/** 통과한 항목에 적는 덧말: 실제로 계산한 작업 증명 수, 지운 회차에서 남긴 것만 본 수 */
function passDetail(id: LedgerItem, report: VerifyReport): string | null {
  const { rounds, tickets, registrations } = report.pruned;
  const keptTickets =
    rounds > 0
      ? `예측서를 지운 지난 회차 ${rounds}개는 남긴 예측서 ${tickets}장만 확인`
      : null;
  switch (id) {
    case "pow":
      return [
        `${report.powChecked}장 계산${report.powUnchecked > 0 ? `, ${report.powUnchecked}장은 표본 밖` : ""}`,
        ...(keptTickets ? [keptTickets] : []),
      ].join(" / ");
    case "registration":
      return rounds > 0
        ? `등록을 지운 지난 회차 ${rounds}개는 남긴 등록 ${registrations}개만 확인`
        : null;
    case "qualification":
    case "ticket":
    case "merkle":
    case "draw":
      return keptTickets;
    default:
      return null;
  }
}

/**
 * 장부 검사의 결과를 항목별 통과·실패·건너뜀으로 묶는다. 보지 않은 것을 통과로 적지 않는다
 */
export function checkItemsFrom(
  report: VerifyReport,
  extra: CheckItem[],
  skips: Partial<Record<LedgerItem, string>>,
  beyond: AnchorsBeyond = { rounds: [], partial: true, saved: false },
): CheckItem[] {
  const { problems } = report;
  const items: CheckItem[] = [];
  for (const [id, label] of Object.entries(LEDGER_ITEMS) as [
    LedgerItem,
    string,
  ][]) {
    const found = problems.filter((p) => p.item === id);
    const skip = skips[id];
    if (found.length > 0)
      items.push({
        id,
        label,
        status: "fail",
        detail: found.map(problemText).join(" / "),
      });
    // 봉인 시각은 extra의 토큰 항목이 보므로 여기서 통과로 적지 않는다
    else if (id === "seal-time") continue;
    // 처음 일정표가 틀려 보지 않은 항목. 까닭은 실패한 「처음 일정표」에 한 번만 적는다
    else if (report.stopped) items.push({ id, label, status: "skip" });
    else if (skip) items.push({ id, label, ...skipped(skip) });
    else if (id === "anchor-genesis")
      items.push({ id, label, ...anchorGenesisState(report.anchors.genesis) });
    else if (id === "anchor")
      items.push({ id, label, ...anchorState(report.anchors.rounds, beyond) });
    else {
      const detail = passDetail(id, report);
      items.push({ id, label, status: "pass", ...(detail ? { detail } : {}) });
    }
  }
  return [...items, ...extra];
}

const HEAD_LABEL = "장부 끝 해시(head.json)";
const SEAL_KEY_LABEL = "관인 열쇠(운영 기록과 접수증이 같은 우주국)";

/** "3회차: 서명이 맞지 않습니다."처럼 회차를 붙인 문장 */
export const problemText = (p: Problem) =>
  p.round === 0 ? p.message : `${p.round}회차: ${p.message}`;

/** 서버의 공개 장부 파일을 처음부터 받아 검사한다 */
export async function checkPublicLedger(
  options: PublicCheckOptions,
): Promise<CheckResult & { ledger: PublicLedger }> {
  const f = politeFetch(
    options.fetch ?? ((...args) => fetch(...args)),
    options.polite,
  );
  const anchorRepo =
    options.anchorRepo === undefined
      ? STARDRAW_ANCHOR_REPO
      : options.anchorRepo;
  const ledger =
    options.ledger ??
    (await loadPublicLedger(options.base, f, options.onProgress));
  const { genesis, head, records, tickets, registrations, seals } = ledger;
  const github =
    options.github === null || !anchorRepo ? null : (options.github ?? {});
  const scope = github?.scope ?? "focus";
  // 처음 일정표가 틀리면 장부 id를 정하지 못해 앵커 저장소에서 볼 것도 없다
  const followable = checkSchedule(genesis) === null;
  const witness =
    github && anchorRepo && followable
      ? githubWitness({
          repo: anchorRepo,
          ledger: ledgerId(genesis),
          rawFetch: f,
          apiFetch:
            github.fetch ?? options.fetch ?? ((...args) => fetch(...args)),
          ...(github.token ? { token: github.token } : {}),
          ...(scope === "focus" ? { maxApiCalls: FOCUS_API_CALLS } : {}),
        })
      : null;
  /**
   * 무효 회차의 앵커 저장소 사본(docs/36 11-20).
   * 정식 회차의 main 사본은 커밋 시각과 함께 증인(witness)이 본다(docs/36 11-51)
   */
  const voidCopies = (schedule: Schedule): AnchorCopySource => {
    if (!anchorRepo) return async () => [];
    const copies = githubEarlySealSource({
      repo: anchorRepo,
      genesis,
      fetchFn: f,
    });
    return async (round) =>
      witness && requiresEarlySeal(schedule, round) ? [] : copies(round);
  };

  const copyOptions = {
    ...(github?.now !== undefined ? { now: github.now } : {}),
    ...(options.tsaAuthorities
      ? { tsaAuthorities: options.tsaAuthorities }
      : {}),
  };
  /** 정식 회차의 지금 확인. 무효 회차의 커밋 기록보다 먼저 묻고, 결과는 제 차례에 적는다 */
  let liveCheck: Promise<CheckItem[]> | null = null;
  let notices: ReturnType<typeof anchorNotices> | null = null;
  const noticesOf = (from: NonNullable<typeof witness>, schedule: Schedule) => {
    notices ??= anchorNotices(records, schedule, from, github?.now);
    return notices;
  };
  const liveItems = (schedule: Schedule): Promise<CheckItem[]> => {
    liveCheck ??= (async () => {
      if (!witness) return [];
      const { count } = noticesOf(witness, schedule);
      // 터미널 검사기는 정식 회차마다 커밋을 물어 GitHub 한도에 걸릴 수 있어, 몇 번이면 되는 이 커밋 수를 먼저 센다
      if (scope === "all") await count();
      return earlySealItems(records, seals, schedule, {
        witness,
        archive: witness,
        beforePushes: count,
        scope,
        ...copyOptions,
      });
    })();
    return liveCheck;
  };

  /**
   * 회차마다 커밋을 묻다 요청 상한이나 GitHub 한도에 걸릴 수 있어, 회차 수와 상관없이 몇 번이면 되는 것부터 받는다:
   * 상한을 두지 않는 검사(터미널)는 시험 회차 목록, 그다음 강제 push·브랜치 삭제 기록, 그다음 앵커 폴더 목록
   */
  let fewCalls: Promise<unknown> | null = null;
  const askFewCalls = (from: NonNullable<typeof witness>) => {
    fewCalls ??= (async () => {
      if (scope === "all") await from.list("trial");
      await from.rewrites();
    })();
    return fewCalls;
  };
  /** 브랜치마다 앵커 폴더의 지금 목록. 받지 못한 것도 기억해 다시 묻지 않는다 */
  const anchorLists = new Map<string, Promise<AnchorList | Unknown>>();
  const listAnchors = (branch: string) => {
    const known =
      anchorLists.get(branch) ??
      (async () => {
        if (!witness) return UNKNOWN;
        await askFewCalls(witness);
        return witness.anchors(branch);
      })();
    anchorLists.set(branch, known);
    return known;
  };
  /** 앵커에는 있는데 이 장부에 없는 뒤 회차. 다음 회차가 오를 브랜치까지 본다 */
  const anchorsBeyond = async (schedule: Schedule) => {
    await listAnchors(anchorBranch(schedule, records.length + 1));
    const rounds = new Set<number>();
    let partial = false;
    for (const files of await Promise.all(anchorLists.values())) {
      if (files === UNKNOWN) {
        partial = true;
        continue;
      }
      for (const name of files.keys()) {
        const round = anchorRound(name);
        if (round !== null && round > records.length) rounds.add(round);
      }
    }
    return { rounds: [...rounds].sort((a, b) => a - b), partial };
  };

  const report = await verifyLedger(genesis, records, tickets, registrations, {
    powSample: options.powSample ?? 8,
    webauthnPolicy: DEFAULT_WEBAUTHN_POLICY,
    ...(options.mine ? { mine: options.mine } : {}),
    // 바깥 앵커(GitHub): 장부를 다시 시작하지 않았는지(main의 genesis.txt), 회차 기록 해시가 같은지
    ...(anchorRepo && followable
      ? {
          genesisAnchorVerifier: githubGenesisVerifier({
            repo: anchorRepo,
            fetchFn: f,
          }),
          anchorVerifier: listedAnchorVerifier({
            repo: anchorRepo,
            genesis,
            records,
            seals,
            list: listAnchors,
            fetchFn: f,
          }),
        }
      : {}),
    ...(options.beaconVerifier
      ? { beaconVerifier: options.beaconVerifier }
      : {}),
    ...(options.onRound ? { onRound: options.onRound } : {}),
  });
  const beyond: AnchorsBeyond = {
    ...(report.stopped
      ? { rounds: [], partial: true }
      : await anchorsBeyond(report.schedule)),
    saved: options.saved ?? false,
  };

  // 봉인 파일: 마감 직후 공개한 봉인 값이 닫힌 회차 기록과 같은지
  const sealProblems: string[] = [];
  const breathe = breather();
  for (const [i, record] of records.entries()) {
    await breathe();
    const seal = seals[i] as PublicSealFile;
    if (seal.digest !== toHex(sealDigest(record)))
      sealProblems.push(`${record.round}회차: 봉인 값이 기록과 다릅니다.`);
    if (seal.loggedAt !== record.rootLoggedAt)
      sealProblems.push(`${record.round}회차: 봉인 시각이 기록과 다릅니다.`);
  }
  const headOk = head.head === toHex(report.head);
  // 처음 일정표가 틀리면 장부를 따라가지 않아, 일정표나 끝 해시로 보는 항목은 견줄 것이 없다
  const unlessStopped = async (
    labels: readonly (readonly [id: string, label: string])[],
    check: () => Promise<CheckItem[]>,
  ): Promise<CheckItem[]> =>
    report.stopped
      ? labels.map(([id, label]) => ({ id, label, status: "skip" }))
      : check();
  /** 이름을 알린 뒤에 본다 */
  const named = <T>(name: string, check: () => T): T => {
    options.onItem?.(name);
    return check();
  };
  // 정식 회차의 커밋 시각보다 먼저 묻는다. 뒤에 꼭 물을 것의 몫은 남긴다(`anchorsSince`)
  const pastItems =
    witness && !report.stopped
      ? await named("지난 앵커 목록", async () => [
          await anchorPastItem(records, report.schedule, {
            history: witness,
            scope,
          }),
        ])
      : [];
  const extra: CheckItem[] = [
    sealProblems.length > 0
      ? {
          id: "seal",
          label: "봉인 파일(seals)",
          status: "fail",
          detail: sealProblems.join(" / "),
        }
      : { id: "seal", label: "봉인 파일(seals)", status: "pass" },
    ...(await unlessStopped(
      [
        ["head", HEAD_LABEL],
        ["seal-key", SEAL_KEY_LABEL],
        ["void-rounds", VOID_ROUNDS_LABEL],
        ["timestamp", TIMESTAMP_LABEL],
      ],
      async () => [
        headOk
          ? { id: "head", label: HEAD_LABEL, status: "pass" }
          : {
              id: "head",
              label: HEAD_LABEL,
              status: "fail",
              detail: `계산 ${toHex(report.head)}, 파일 ${head.head}`,
            },
        sealKeyItem(report, head, records.length),
        await named("무효 회차", () =>
          voidRoundsItem(records, tickets, report.schedule, {
            anchorCopies: voidCopies(report.schedule),
            ...(options.earlySeals ? { earlySeals: options.earlySeals } : {}),
            ...(witness
              ? {
                  witness,
                  archive: witness,
                  // 무효 회차가 많아도 정식 회차의 지금 확인과 시험 회차의 사본 목록이 요청 수를 먼저 쓴다
                  beforePast: async () => {
                    await liveItems(report.schedule);
                    await witness.list("trial");
                  },
                }
              : {}),
            beacon:
              options.voidBeacon ??
              ((round) => fetchQuicknetBeacon(round, { fetchFn: f })),
            ...(options.tsaAuthorities
              ? { tsaAuthorities: options.tsaAuthorities }
              : {}),
          }),
        ),
        await timestampItem(
          records,
          seals,
          report.schedule,
          options.tsaAuthorities,
          (done) => options.onItem?.("시각 인증", done, records.length),
        ),
      ],
    )),
    await named("가벼운 기록", () =>
      lightItem(options.base, f, records, tickets),
    ),
    ...(github
      ? await unlessStopped(
          [
            ["anchor-past", ANCHOR_PAST_LABEL],
            ["early-seal", EARLY_SEAL_LABEL],
            ["github-activity", ACTIVITY_LABEL],
            ["trial-copies", TRIAL_COPIES_LABEL],
            ["anchor-notice", ANCHOR_NOTICE_LABEL],
          ],
          async () =>
            witness
              ? named("관측 전 사본", async () => [
                  ...pastItems,
                  ...(await liveItems(report.schedule)),
                  await trialCopiesItem(
                    records,
                    seals,
                    genesis,
                    report.schedule,
                    { archive: witness, ...copyOptions },
                  ),
                  // 시험 단계의 활동 기록은 여러 쪽일 수 있어 다른 항목이 다 물은 뒤에 묻는다
                  await noticesOf(witness, report.schedule).item(),
                ])
              : [],
        )
      : []),
  ];
  const nowRound = Math.max(1, records.length);
  const walked = walkedLedger(report, records.length, (schedule) =>
    phaseOf(schedule, nowRound) === "trial" ? "trial" : "live",
  );
  return {
    source: "server",
    rounds: records.length,
    tickets: tickets.reduce((n, t) => n + t.length, 0),
    registrations: registrations.reduce((n, r) => n + r.length, 0),
    powChecked: report.powChecked,
    items: withQualDetail(
      checkItemsFrom(report, extra, {}, beyond),
      walked.qualification,
    ),
    problems: report.problems,
    // 봉인 시각은 아래 「바깥 증명」 항목(timestampItem)이 seals의 토큰으로 따로 본다
    skipped: report.skipped.filter((s) => !s.endsWith(ROOT_LOG_SKIPPED)),
    ...walked,
    ledger,
  };
}

/**
 * 관인(서버 서명 열쇠): 다음 회차에 쓰는 관인(관인 내력, docs/36 11-25)이 head.json의 서버 공개 열쇠(영수증 확인용)와 같은지.
 * 관인 기록이 없으면 건너뜀(docs/36 11-12)
 */
function sealKeyItem(
  report: VerifyReport,
  head: PublicHeadFile,
  records: number,
): CheckItem {
  const label = SEAL_KEY_LABEL;
  const seal = sealKeyAt(report.operations, records + 1);
  if (!seal)
    return {
      id: "seal-key",
      label,
      status: "skip",
      detail: "관인 운영 기록이 아직 없습니다",
    };
  if (head.serverKey !== toBase64Url(seal))
    return {
      id: "seal-key",
      label,
      status: "fail",
      detail:
        "장부가 정한 지금 관인 열쇠가 head.json의 서버 공개 열쇠와 다릅니다.",
    };
  return { id: "seal-key", label, status: "pass" };
}

export const VOID_ROUNDS_LABEL =
  "무효 회차(봉인 증명 없이 닫혀 입상자가 없는 회차)";

/**
 * 추첨 전에 받아 둔 봉인 파일을 찾는 곳(docs/36 11-20). 그 회차에서 찾은 파일을 모두 돌려준다(없으면 빈 목록).
 * 터미널 검사기가 받아 둔 증거 폴더 등.
 * 받지 못한 자리가 있으면 `UNKNOWN`을, 받았지만 읽을 수 없는 파일이 있으면 `MALFORMED`를 함께 돌려준다
 */
export type EarlySealSource = (
  round: number,
) => Promise<(PublicSealFile | Unknown | Malformed)[]>;

/** 앵커 저장소의 관측 전 사본을 찾는 곳. `where`는 직접 열어 볼 수 있는 자리(브랜치와 경로)다 */
export type AnchorCopySource = (
  round: number,
) => Promise<{ where: string; file: PublicSealFile | Unknown | Malformed }[]>;

/** 앵커 저장소의 추첨 전 봉인 사본(`early-seals/`). 브랜치는 main, trial 순으로 본다 */
export function githubEarlySealSource(opts: {
  repo: string;
  genesis: Schedule;
  fetchFn?: typeof fetch;
}): AnchorCopySource {
  const ledger = ledgerId(opts.genesis);
  const f = opts.fetchFn ?? ((...args) => fetch(...args));
  return async (round) => {
    const found: Awaited<ReturnType<AnchorCopySource>> = [];
    const path = earlySealPath(ledger, round);
    for (const branch of [GENESIS_ANCHOR_BRANCH, "trial"]) {
      const raw = await rawFile(f, opts.repo, branch, path);
      if (raw === "missing") continue;
      found.push({
        where: `${branch}/${path}`,
        file:
          raw === "unreachable"
            ? UNKNOWN
            : (readSealEvidence(raw.text) ?? MALFORMED),
      });
    }
    return found;
  };
}

/** 봉인 파일 글을 읽는다. 모양이 아니거나 다른 회차면 null */
export function parseSealFile(
  text: string,
  round?: number,
): PublicSealFile | null {
  try {
    const file = JSON.parse(text) as PublicSealFile;
    if (
      typeof file?.round !== "number" ||
      typeof file.digest !== "string" ||
      (round !== undefined && file.round !== round)
    )
      return null;
    return file;
  } catch {
    return null;
  }
}

export interface VoidRoundsOptions {
  /** 받아 둔 봉인 파일(누구나 만들 수 있다). 없으면 보지 않는다 */
  earlySeals?: EarlySealSource;
  /** 앵커 저장소의 관측 전 사본(우주국만 올린다). 없으면 보지 않는다 */
  anchorCopies?: AnchorCopySource;
  /** 무효 회차의 drand 값을 받는다(있었을 결과 계산). 없으면 계산하지 않는다 */
  beacon?: (drandRound: number) => Promise<DrandBeacon | null>;
  tsaAuthorities?: readonly TsaAuthority[];
  /**
   * 정식 회차의 공개 증인(앵커 저장소 main, docs/36 11-51). 정식 무효 회차는 여기 사본이 커밋 시각 기한 안이고
   * drand 전 토큰이 들어 있으면 실패, 커밋 시각이 늦으면 규칙대로 무효로 본다
   */
  witness?: GitHubWitness;
  /** 사본을 고치거나 지운 적이 있는지 보는 커밋 기록(docs/36 11-84). 없으면 보지 않는다 */
  archive?: CopyArchive;
  /** 커밋 기록을 보기 바로 앞에 부른다. 요청 수 상한이 있으면 먼저 물어야 할 것을 여기서 묻는다 */
  beforePast?: () => Promise<void>;
}

/**
 * 무효 회차(docs/36 11-20, 보안 표 O10). 무효는 규칙상 허용되지만 운영자가 결과를 본 뒤 봉인 증거를 숨겨
 * 남의 당첨을 지우는 데 쓰일 수 있다. 그래서 무효 회차마다
 * ① 그 봉인 값의 맞는 시각 인증 토큰이 drand 전에 있었다는 증거(추첨 전 봉인 사본, 받아 둔 파일)가 하나라도 나오면
 *    **실패**. 앵커 저장소의 사본은 봉인 값이 기록과 달라도 제 봉인 값에 맞는 제때 토큰이 있으면 **실패**(docs/36 11-78),
 * ② drand 값을 받아 "무효가 아니었다면 나왔을 결과"를 계산해, 1~3등이 있었으면 맨 앞에 적는다(주의).
 * 무효 회차가 없으면 통과
 */
export async function voidRoundsItem(
  records: readonly RoundRecord[],
  tickets: readonly (readonly Ticket[])[],
  schedule: Schedule,
  options: VoidRoundsOptions = {},
): Promise<CheckItem> {
  const item = (status: CheckStatus, detail: string): CheckItem => ({
    id: "void-rounds",
    label: VOID_ROUNDS_LABEL,
    status,
    detail,
  });
  const voids = records
    .map((r, i) => ({ record: r, tickets: tickets[i] ?? [] }))
    .filter((v) => v.record.void);
  if (voids.length === 0) return item("pass", "없음");

  const hidden: string[] = [];
  const prized: string[] = [];
  const unknown: number[] = [];
  /** 정식 무효 회차: 사본이 늦게 올라 규칙대로 무효인 회차, 사본 시각을 확인하지 못한 회차 */
  const lateCopies: number[] = [];
  const unsure: number[] = [];
  /** 관측 전 사본을 받지 못해, 봉인 증거가 있었는지 보지 못한 회차 */
  const uncopied: number[] = [];
  /** 관측 전 사본이나 받아 둔 파일은 있지만 읽을 수 없는 모양인 회차 */
  const misshapen: number[] = [];
  const keptMisshapen: number[] = [];
  /** 기록에 마감 전 봉인 시각이 있어 무효인데, 제때 찍힌 맞는 토큰도 있는 회차 */
  const alsoTimely: number[] = [];
  /** 봉인 값은 기록과 같지만 시각 인증 토큰이 맞지 않거나 하나도 없는 앵커 저장소 사본이 있는 회차 */
  const misstamped: number[] = [];
  const unstamped: number[] = [];
  /** 봉인 값이 기록과 다른 앵커 저장소 사본이 있는 회차, 받아 둔 파일이 그런 회차 */
  const differing: number[] = [];
  const keptDiffering: number[] = [];
  /** 앵커 저장소의 사본을 고치거나 지운 기록이 있는 회차, 그런 기록이 있는지 다 보지 못한 회차 */
  const edited: number[] = [];
  const removed: number[] = [];
  const pastUnknown: number[] = [];
  const pasts: {
    round: number;
    judge: (text: string, where: string, date: number) => Promise<boolean>;
  }[] = [];
  for (const { record, tickets: list } of voids) {
    const { closesAt } = roundTimes(schedule, record.round);
    const drandRound = drandRoundForClose(closesAt);
    const live = requiresEarlySeal(schedule, record.round);
    let missed = false;
    let malformed = false;
    let keptMalformed = false;
    let copyDiffers = false;
    let keptDiffers = false;
    let wrongStamp = false;
    let noStamp = false;
    let excused = false;
    /** 기록에 마감 전 봉인 시각이 있다. 가장 이른 토큰이 봉인 시각이라, 제때 토큰이 더 있어도 규칙대로 무효다 */
    const premature = record.rootLoggedAt > 0 && record.rootLoggedAt < closesAt;
    /** 봉인 파일 하나를 읽고, 제때 찍힌 맞는 토큰이 기록의 봉인 값("record")이나 파일이 적은 값("file")에 있는지 가린다 */
    const readSeal = async (file: PublicSealFile) => {
      const reading = await readSealCopy(
        record,
        schedule,
        file,
        options.tsaAuthorities,
      );
      if (reading.record && premature) excused = true;
      const proof: "record" | "file" | null =
        reading.record && !premature ? "record" : reading.other ? "file" : null;
      return { ...reading, proof };
    };
    /** 앵커 저장소 사본 하나를 읽고, 주의에 적을 것을 표시한다 */
    const readAnchored = async (file: PublicSealFile) => {
      const { same, proof, wrong, none, garbled } = await readSeal(file);
      if (garbled) malformed = true;
      if (same === false) copyDiffers = true;
      else if (wrong) wrongStamp = true;
      // 서버는 토큰을 받은 뒤에만 사본을 올린다
      else if (none) noStamp = true;
      return proof;
    };
    /** 앵커 저장소 사본의 실패 한 줄. 직접 열어 볼 수 있게 자리를 적는다 */
    const hide = (proof: "record" | "file", where: string) => {
      hidden.push(
        `${record.round}회: ${
          proof === "record"
            ? "결과 결정 전에 봉인 증거(시각 인증)가 있었는데 무효로 닫혔습니다"
            : "결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다"
        }(앵커 저장소 ${where}).`,
      );
      caught = true;
    };
    let caught = false;
    // 받아 둔 파일은 누구나 만들 수 있어, 기록의 봉인 값에 맞는 토큰만 증거로 본다
    for (const file of (await options.earlySeals?.(record.round)) ?? []) {
      if (file === UNKNOWN) missed = true;
      else if (file === MALFORMED) keptMalformed = true;
      else {
        const { same, proof, garbled } = await readSeal(file);
        if (proof === "record") {
          // 무효를 공개한 뒤 관측 전까지는 남도 같은 봉인 값으로 토큰을 받을 수 있어, 누가 받았는지 말하지 않는다
          hidden.push(
            `${record.round}회: 결과 결정 전에 찍힌 맞는 시각 인증이 있는데 무효로 닫혔습니다.`,
          );
          caught = true;
          break;
        }
        if (garbled) keptMalformed = true;
        if (same === false) keptDiffers = true;
      }
    }
    // 앵커 저장소의 사본은 우주국만 올린다
    if (!caught)
      for (const { where, file } of (await options.anchorCopies?.(
        record.round,
      )) ?? []) {
        if (file === UNKNOWN) missed = true;
        else if (file === MALFORMED) malformed = true;
        else {
          const proof = await readAnchored(file);
          // 정식 회차의 사본은 올린 시각을 알아야 견준 결과를 실패로 볼 수 있다(아래 증인)
          if (proof === "record" || (proof && !live)) {
            hide(proof, where);
            break;
          }
        }
      }
    // 정식 회차(docs/36 11-51): main 사본은 커밋 시각이 기한 안일 때만 「제때 올린 사본」이다
    if (!caught && options.witness && live) {
      const text = await options.witness.copy(record.round);
      if (text === UNKNOWN) missed = true;
      const file =
        typeof text === "string" && text !== UNKNOWN
          ? readSealEvidence(text)
          : null;
      if (text !== UNKNOWN && text !== null && !file) malformed = true;
      if (file) {
        const proof = await readAnchored(file);
        if (proof) {
          const commit = await options.witness.commit(record.round);
          if (commit === UNKNOWN || commit === null) unsure.push(record.round);
          else if (commit.date <= earlySealDeadline(schedule, record.round))
            hide(proof, options.witness.where(record.round));
          else lateCopies.push(record.round);
        }
      }
    }
    // 지금 사본으로 이미 실패한 회차는 옛 글을 더 보지 않는다
    if (!caught)
      pasts.push({
        round: record.round,
        // 있던 글을 모두 지금 사본과 같은 기준으로 본다
        judge: async (text, where, date) => {
          const file = readSealEvidence(text);
          const proof = file && (await readSeal(file)).proof;
          if (!proof) return false;
          if (live && date > earlySealDeadline(schedule, record.round)) {
            if (!lateCopies.includes(record.round))
              lateCopies.push(record.round);
            return false;
          }
          hide(proof, where);
          return true;
        },
      });
    // 실패로 적은 회차는 같은 파일을 주의에 거듭 적지 않는다
    if (!caught) {
      if (missed) uncopied.push(record.round);
      if (malformed) misshapen.push(record.round);
      if (keptMalformed) keptMisshapen.push(record.round);
      if (excused) alsoTimely.push(record.round);
      if (wrongStamp) misstamped.push(record.round);
      if (noStamp) unstamped.push(record.round);
      if (copyDiffers) differing.push(record.round);
      if (keptDiffers) keptDiffering.push(record.round);
    }
    if (options.beacon) {
      const beacon = await options.beacon(drandRound);
      if (!beacon) {
        unknown.push(record.round);
        continue;
      }
      const draw = drawNumbers(drawSeed(record.round, drandRandomness(beacon)));
      const counts = new Map<Rank, number>();
      for (const t of list) {
        const rank = rankOf(draw, t.numbers);
        if (rank !== null && rank <= 3)
          counts.set(rank, (counts.get(rank) ?? 0) + 1);
      }
      if (counts.size > 0)
        prized.push(
          `${record.round}회: 무효가 아니었다면 ${[...counts]
            .sort((a, b) => a[0] - b[0])
            .map(([rank, n]) => `${rank}등 ${n}장`)
            .join(" · ")}`,
        );
    }
  }
  if (options.archive) {
    await options.beforePast?.();
    // 최근 회차부터: 요청 수를 아끼는 검사(검증 페이지)는 다 보지 못할 수 있다
    for (const { round, judge } of pasts.reverse()) {
      const past = await copyPast(
        options.archive,
        requiresEarlySeal(schedule, round) ? "main" : "trial",
        round,
      );
      if (past === UNKNOWN || past.partial) pastUnknown.push(round);
      if (past === UNKNOWN) continue;
      if (past.edited) edited.push(round);
      if (past.removed) removed.push(round);
      for (const { text, where, date } of past.versions)
        if (await judge(text, where, date)) break;
    }
  }
  const ascending = (found: number[]) => [...found].sort((a, b) => a - b);
  const rounds = voids.map((v) => v.record.round);
  const live = rounds.filter((n) => phaseOf(schedule, n) !== "trial");
  const list = (label: string, found: number[]) =>
    found.length > 0 ? [`${label}: ${roundList(ascending(found))}`] : [];
  return item(
    hidden.length > 0 ? "fail" : "warn",
    [
      ...hidden,
      ...prized,
      // 무효 회차는 이 항목이 알리는 것이라 줄이지 않고 모두 적는다
      `무효 ${rounds.length}회: ${rounds.join(", ")}${live.length > 0 ? ` · 정식 단계 ${live.length}회: ${live.join(", ")}` : ""}`,
      ...list("있었을 결과를 계산하지 못한 회차(drand를 받지 못함)", unknown),
      ...list("관측 전 사본이 기한보다 늦게 올라 규칙대로 무효", lateCopies),
      ...list(
        "관측 전 사본이 있으나 올린 시각을 확인하지 못한 무효 회차",
        unsure,
      ),
      ...list("관측 전 사본을 받지 못한 무효 회차", uncopied),
      ...list("제때 찍힌 시각 인증도 있는 무효 회차", alsoTimely),
      ...list("관측 전 사본의 모양이 맞지 않는 무효 회차", misshapen),
      ...list("관측 전 사본의 시각 인증이 맞지 않는 무효 회차", misstamped),
      ...list("관측 전 사본에 시각 인증이 없는 무효 회차", unstamped),
      ...list("관측 전 사본이 기록과 다른 무효 회차", differing),
      ...list("관측 전 사본을 고친 기록이 있는 무효 회차", edited),
      ...list("관측 전 사본을 지운 무효 회차", removed),
      ...list(
        "관측 전 사본을 고치거나 지웠는지 확인하지 못한 무효 회차",
        pastUnknown,
      ),
      ...list("받아 둔 봉인 파일의 모양이 맞지 않는 무효 회차", keptMisshapen),
      ...list("받아 둔 봉인 파일이 기록과 다른 무효 회차", keptDiffering),
    ].join(" / "),
  );
}

export const LIGHT_LABEL =
  "가벼운 기록(요약이 회차 파일로 다시 계산한 값과 같다)";

/**
 * 가벼운 기록(docs/36 11-30): 보통 기기는 회차 파일 대신 가벼운 기록(기록 + 요약)만 받아 쓴다.
 * 그래서 전체 검사가 가벼운 기록의 기록이 회차 파일의 기록과 같은지, 요약이 회차 파일의 응모권으로 다시 계산한 값과 같은지 본다.
 * 하나도 없으면(가벼운 기록을 내기 전 서버·사본) 건너뜀, 일부만 없거나 다르면 실패.
 * 받지 못한 것(연결 실패·서버 오류)은 규칙을 어긴 것이 아니라서 통과나 건너뜀에 그 회차를 적는다
 */
export async function lightItem(
  base: string,
  fetchFn: typeof fetch,
  records: readonly RoundRecord[],
  tickets: readonly (readonly Ticket[])[],
): Promise<CheckItem> {
  const item = (status: CheckStatus, detail: string): CheckItem => ({
    id: "light",
    label: LIGHT_LABEL,
    status,
    detail,
  });
  if (records.length === 0) return item("skip", "닫힌 회차가 없습니다");
  const files = await surveyLightFiles(base, fetchFn, records.length);
  const problems: string[] = [];
  const missing: number[] = [];
  const unreachable: number[] = [];
  const breathe = breather();
  for (const [i, record] of records.entries()) {
    await breathe();
    const file = files[i] as LightOutcome;
    if ("why" in file) {
      if (file.why === "missing") missing.push(i + 1);
      else if (file.why === "unreachable") unreachable.push(i + 1);
      // 묶음 하나의 모양이 틀리면 든 회차마다 같은 글이라 한 번만
      else if (!problems.includes(`${file.message}.`))
        problems.push(`${file.message}.`);
      continue;
    }
    const { light } = file;
    if (!equalBytes(recordHash(light.record), recordHash(record)))
      problems.push(
        `${record.round}회차: 가벼운 기록의 기록이 회차 파일과 다릅니다.`,
      );
    if (!sameSummary(light.summary, roundSummary(tickets[i] ?? [])))
      problems.push(
        `${record.round}회차: 요약이 회차 파일로 다시 계산한 값과 다릅니다.`,
      );
  }
  const unseen = missing.length + unreachable.length;
  // 하나라도 냈다면 없는 회차는 빠진 것이다
  if (missing.length > 0 && unseen < records.length)
    problems.push(`${roundList(missing, "회차")} 가벼운 기록 파일이 없습니다.`);
  if (problems.length > 0) return item("fail", problems.join(" / "));
  const notReceived = `받지 못함: ${roundList(unreachable, "회차")}`;
  if (unreachable.length === 0)
    return missing.length > 0
      ? item("skip", "가벼운 기록 파일을 아직 내지 않습니다")
      : item("pass", `${records.length}회차 대조`);
  if (unseen < records.length)
    return item(
      "pass",
      `${records.length}회차 가운데 ${records.length - unseen}회차 대조 / ${notReceived}`,
    );
  return item(
    "skip",
    missing.length > 0
      ? `파일 없음: ${roundList(missing, "회차")} / ${notReceived}`
      : "가벼운 기록 파일을 받지 못했습니다",
  );
}

export const TIMESTAMP_LABEL =
  "봉인이 drand보다 먼저였다는 바깥 증명(공개 시각 인증)";

/** 시각 인증이 아닌 다른 이름의 증거(서버 시계 등). 이름이 없으면 증거가 아니라 모양이 틀린 것이다 */
const isOtherProof = (log: { kind?: unknown }) =>
  typeof log.kind === "string" && log.kind !== "tsa";

/**
 * 봉인 시각 증명(docs/36 11-1, tsa.ts): 회차마다 seals/N의 시각 인증 토큰을 확인한다.
 * 통과 규칙: 실린 토큰이 모두 맞고 서로 다른 기관 DEFAULT_TSA_MIN곳 이상이며, 가장 이른 시각이 기록의 rootLoggedAt과 같다.
 * 그 시각이 drand 시각보다 앞서는지는 「무효 회차 규칙」 항목이 본다. 무효 회차(rootLoggedAt 0)는 볼 것이 없다.
 * 시험 단계에서 증거가 없는 회차(서버 시계로 봉인)는 건너뜀, 정식 단계면 실패다
 */
async function timestampItem(
  records: readonly RoundRecord[],
  seals: readonly PublicSealFile[],
  schedule: Schedule,
  authorities: readonly TsaAuthority[] | undefined,
  onRound: (done: number) => void,
): Promise<CheckItem> {
  const failed: string[] = [];
  const missing: number[] = [];
  let missingLive = false;
  const names = new Set<string>();
  /** 기관이 서버 기본(SERVER_TSA_MIN)보다 적게 실린 유효 회차(docs/36 11-20: 통과 규칙은 그대로, 주의) */
  const single: number[] = [];
  let proved = 0;
  let voided = 0;
  const breathe = breather();
  for (const [i, record] of records.entries()) {
    // 지금 보는 회차를 센다. 화면에 차례를 넘기기 전에 알려야 그 숫자가 그려진다
    onRound(i + 1);
    await breathe();
    if (record.rootLoggedAt === 0) {
      voided++;
      continue;
    }
    const log = seals[i]?.log as TsaProof | null | undefined;
    if (log === null || log === undefined || isOtherProof(log)) {
      missing.push(record.round);
      if (phaseOf(schedule, record.round) !== "trial") missingLive = true;
      continue;
    }
    let check: TsaProofCheck;
    try {
      if (log.kind !== "tsa") throw new Error("모르는 모양");
      check = await verifyTsaProof(log, {
        digest: sealDigest(record),
        minValid: DEFAULT_TSA_MIN,
        ...(authorities ? { authorities } : {}),
      });
    } catch {
      failed.push(
        `${record.round}회차: 시각 인증 토큰의 모양이 맞지 않습니다.`,
      );
      continue;
    }
    if (!check.ok)
      failed.push(`${record.round}회차: ${check.problems.join(", ")}`);
    else if (check.loggedAt !== record.rootLoggedAt)
      failed.push(
        `${record.round}회차: 봉인 시각이 가장 이른 토큰 시각과 다릅니다.`,
      );
    else {
      proved++;
      for (const s of check.stamps) names.add(s.tsa);
      const ok = new Set(check.stamps.filter((s) => s.ok).map((s) => s.tsa));
      if (ok.size < SERVER_TSA_MIN) single.push(record.round);
    }
  }
  const item = (status: CheckStatus, detail: string): CheckItem => ({
    id: "timestamp",
    label: TIMESTAMP_LABEL,
    status,
    detail,
  });
  if (failed.length > 0) return item("fail", failed.join(" / "));
  const noProof = "시각 인증 없이 서버 시계로 봉인한 회차";
  if (missing.length > 0)
    return missingLive
      ? item("fail", `${noProof}: ${missing.join(", ")}`)
      : item("skip", `${noProof}: ${roundList(missing)}`);
  if (proved === 0)
    return item(
      "skip",
      voided > 0
        ? "모든 회차가 무효라 볼 토큰이 없습니다"
        : "닫힌 회차가 없습니다",
    );
  const done = `${proved}회차 확인(${[...names].join(", ")})${voided > 0 ? `, 무효 ${voided}회차` : ""}`;
  if (single.length > 0)
    return item(
      "warn",
      `${done} / 시각 인증 기관이 한 곳뿐인 회차: ${roundList(single)}`,
    );
  return item(
    "pass",
    `${proved}회차 확인(${[...names].join(", ")})${voided > 0 ? `, 무효 ${voided}회차` : ""}`,
  );
}

/** 「소속과 상품 자격」 항목이 통과면 기간마다 발급 수와 쓰인 자격 수를 적는다. 쓰인 수를 남긴 예측서로만 셌으면 그 덧말도 잇는다 */
export function withQualDetail(
  items: CheckItem[],
  summary: readonly QualificationSummary[] | null,
): CheckItem[] {
  if (!summary) return items;
  return items.map((item) =>
    item.id === "qualification" && item.status === "pass"
      ? {
          ...item,
          detail: [
            qualificationDetail(summary),
            ...(summary.length > 0 && item.detail ? [item.detail] : []),
          ].join(" / "),
        }
      : item,
  );
}

// ── 내 응모권 찾기 ──

/** 응모권을 가리키는 말: 회차와 일련번호(응모권 id hex 64자리, 또는 영수증의 앞자리) */
export interface TicketQuery {
  round: number;
  /** 소문자 hex. 64자리면 정확히, 짧으면 앞자리로 찾는다 */
  id: string;
}

/**
 * "12-abcd…", "12 abcd ef01 2345", 공유 주소 "https://game.byb.kr/stardraw/ticket#12-abcd…"를 읽는다.
 * 일련번호는 영수증에 보이는 앞 12자리처럼 8자리 이상이면 된다. 모양이 틀리면 null
 */
export function parseTicketQuery(text: string): TicketQuery | null {
  const tail = text.includes("#") ? text.slice(text.indexOf("#") + 1) : text;
  const m = /^\s*(\d+)\s*[-: ]\s*([0-9a-fA-F][0-9a-fA-F\s]*)$/.exec(tail);
  if (!m) return null;
  const id = (m[2] as string).replace(/\s+/g, "").toLowerCase();
  const round = Number(m[1]);
  if (round < 1 || id.length < 8 || id.length > 64) return null;
  return { round, id };
}

export type TicketFinding =
  | { found: false; reason: string }
  | {
      found: true;
      round: number;
      id: string;
      ticket: Ticket;
      /** 머클 증명으로 그 회차 기록의 응모권 루트에 들어 있는지 */
      included: boolean;
      /** 당첨 등수(없으면 null). 무효 회차도 null */
      rank: Rank | null;
      void: boolean;
      numbers: readonly number[];
      bonus: number;
    };

/** 공개 장부에서 내 응모권을 찾고, 머클 증명과 등수를 확인한다 */
export function findTicket(
  ledger: PublicLedger,
  query: TicketQuery,
): TicketFinding {
  const record = ledger.records[query.round - 1];
  if (!record)
    return {
      found: false,
      reason: `${query.round}회차는 아직 닫히지 않았습니다(닫힌 회차 ${ledger.records.length}개)`,
    };
  const list = ledger.tickets[query.round - 1] ?? [];
  const matches = list.filter((t) => toHex(ticketId(t)).startsWith(query.id));
  if (matches.length === 0)
    return {
      found: false,
      reason: `${query.round}회차 예측서 ${list.length}장 가운데 이 일련번호가 없습니다`,
    };
  if (matches.length > 1)
    return {
      found: false,
      reason: `일련번호 앞자리가 ${matches.length}장과 겹칩니다. 더 길게 적어 주세요`,
    };
  const ticket = matches[0] as Ticket;
  const id = ticketId(ticket);
  const membership = proveMembership(list, id);
  const included =
    membership !== null && verifyMembership(id, membership, record.merkleRoot);
  const rank =
    RANKS.find((r) => record.winners[r].some((w) => equalBytes(w, id))) ?? null;
  return {
    found: true,
    round: query.round,
    id: toHex(id),
    ticket,
    included,
    rank,
    void: record.void,
    numbers: record.numbers,
    bonus: record.bonus,
  };
}

/** 64자리 hex 일련번호를 응모권 id 바이트로(검사기 `mine`에 넣는다) */
export function ticketIdFromHex(hex: string): Uint8Array | null {
  return /^[0-9a-f]{64}$/.test(hex) ? fromHex(hex) : null;
}
