import { toHex } from "./bytes";
import type { PublicSealFile } from "./public-ledger";
import type { RoundRecord } from "./record";
import { isVoidRound, sealDigest } from "./round";
import { roundTimes, type Schedule } from "./schedule";
import { readTsaTokens, type TsaAuthority } from "./tsa";

/**
 * 앵커 저장소에 올린 관측 전 봉인 사본 하나를 읽고 기록과 견준다(docs/36 11-78, 11-84).
 * 지금 있는 사본과 커밋 기록에 남은 옛 글을 같은 함수로 본다
 */

/** 받지 못했거나(네트워크·한도) 요청 수를 아끼느라 보지 않았다 */
export const UNKNOWN = "unknown" as const;
export type Unknown = typeof UNKNOWN;
/** 받았지만 읽을 수 없는 모양이거나 다른 회차의 것이다 */
export const MALFORMED = "malformed" as const;
export type Malformed = typeof MALFORMED;

/** 관측 전 사본의 경로를 바꾼 커밋 */
export interface EarlySealCommit {
  sha: string;
  /** 커밋 시각(초). 커밋하는 쪽이 정할 수 있다 */
  date: number;
}

export type CopyBranch = "main" | "trial";

/** 저장소에서 받은 사본 글 */
export interface CopyText {
  text: string;
  /** 받은 바이트로 계산한 git blob 해시. 폴더 목록의 해시와 견준다 */
  blob: string;
}

/** 관측 전 사본의 폴더 목록과 커밋 기록 */
export interface CopyArchive {
  /** 그 브랜치에 지금 있는 사본: 회차 → git blob 해시. 목록이 잘렸으면 받지 못한 것이다 */
  list(branch: CopyBranch): Promise<ReadonlyMap<number, string> | Unknown>;
  /** 사본 경로를 바꾼 커밋. 최근 것부터 */
  history(
    branch: CopyBranch,
    round: number,
  ): Promise<readonly EarlySealCommit[] | Unknown>;
  /** 그 브랜치나 커밋에 있는 사본 글. 없으면 null */
  read(ref: string, round: number): Promise<CopyText | null | Unknown>;
  /** 그 글을 직접 열어 볼 수 있는 자리 */
  at(ref: string, round: number): string;
}

/** 커밋 기록을 한 번에 받는 수. 이만큼 차면 더 옛 글은 보지 못한 것으로 둔다 */
export const HISTORY_PAGE = 100;

/** git이 파일에 매기는 해시(blob) */
export async function gitBlobHash(
  content: Uint8Array | string,
): Promise<string> {
  const body =
    typeof content === "string" ? new TextEncoder().encode(content) : content;
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-1", all)));
}

/** 증거로 볼 봉인 파일 글을 읽는다. 칸이 틀린 것도 토큰은 볼 수 있게 그대로 돌려주고, JSON 객체가 아니면 null */
export function readSealEvidence(text: string): PublicSealFile | null {
  try {
    const file: unknown = JSON.parse(text);
    return typeof file === "object" && file !== null
      ? (file as PublicSealFile)
      : null;
  } catch {
    return null;
  }
}

/** 봉인 파일 하나를 기록과 견준 결과 */
export interface SealReading {
  /** 적힌 봉인 값이 기록과 같은지(읽을 수 없는 값이면 null) */
  same: boolean | null;
  /** 제때(마감부터 drand 전까지) 찍힌 맞는 토큰이 기록의 봉인 값에 있는지 */
  record: boolean;
  /** 제때 찍힌 맞는 토큰이, 기록과 다른 파일의 봉인 값에 있는지 */
  other: boolean;
  /** 어느 값에도 맞지 않는 토큰이 있는지 */
  wrong: boolean;
  /** 토큰이 하나도 없는지 */
  none: boolean;
  /** 회차·봉인 값·토큰 칸 가운데 읽을 수 없거나 틀린 것이 있는지 */
  garbled: boolean;
}

/** 봉인 파일 하나를 읽는다. 파일이 적은 이름·시각·회차는 믿지 않고 토큰을 하나씩 직접 확인한다 */
export async function readSealCopy(
  record: RoundRecord,
  schedule: Schedule,
  file: PublicSealFile,
  authorities?: readonly TsaAuthority[],
): Promise<SealReading> {
  const { closesAt } = roundTimes(schedule, record.round);
  const digest = toHex(sealDigest(record));
  const own =
    typeof file.digest === "string" && /^[0-9a-f]{64}$/i.test(file.digest)
      ? file.digest.toLowerCase()
      : null;
  const same = own === null ? null : own === digest;
  const {
    times: [byRecord = [], byFile = []],
    wrong,
    unreadable,
  } = await readTsaTokens(
    file.log,
    own === null || same ? [digest] : [digest, own],
    authorities,
  );
  const timely = (times: number[]) =>
    times.some((t) => !isVoidRound(closesAt, t));
  return {
    same,
    record: timely(byRecord),
    other: timely(byFile),
    wrong,
    none: !wrong && !unreadable && byRecord.length + byFile.length === 0,
    garbled: own === null || file.round !== record.round || unreadable,
  };
}

/** 사본 하나의 커밋 기록을 따라가 본 것 */
export interface CopyPast {
  /** 올린 뒤에 고쳤다 */
  edited: boolean;
  /** 올렸던 것을 지워 지금은 없다 */
  removed: boolean;
  /** 받지 못한 옛 글이 있다 */
  partial: boolean;
  /**
   * 커밋마다 있던 글(최근 것부터). 커밋이 하나뿐이면 지금 글과 같으므로 받지 않는다.
   * `date`는 늦어도 이때는 있던 시각: 그 커밋과 그 뒤 커밋들의 시각 가운데 가장 이른 것
   */
  versions: { where: string; date: number; text: string }[];
}

/** 사본을 고치거나 지운 적이 있는지 커밋 기록으로 보고, 그때마다 있던 글을 받는다 */
export async function copyPast(
  archive: CopyArchive,
  branch: CopyBranch,
  round: number,
): Promise<CopyPast | Unknown> {
  const commits = await archive.history(branch, round);
  if (commits === UNKNOWN) return UNKNOWN;
  const past: CopyPast = {
    edited: false,
    removed: false,
    partial: commits.length >= HISTORY_PAGE,
    versions: [],
  };
  if (commits.length < 2) return past;
  let written = 0;
  let by = Number.POSITIVE_INFINITY;
  for (const [i, commit] of commits.entries()) {
    by = Math.min(by, commit.date);
    const copy = await archive.read(commit.sha, round);
    if (copy === null) {
      if (i === 0) past.removed = true;
      continue;
    }
    written++;
    if (copy === UNKNOWN) past.partial = true;
    else
      past.versions.push({
        where: archive.at(commit.sha, round),
        date: by,
        text: copy.text,
      });
  }
  past.edited = written > 1;
  return past;
}
