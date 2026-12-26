import { ledgerId } from "./anchor";
import {
  EARLY_SEAL_MARGIN,
  earlySealDeadline,
  RAW_GRACE,
  sameSealText,
} from "./early-seal";
import type { CheckItem, CheckStatus, PublicSealFile } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundList } from "./round-list";
import { phaseOf, type Schedule } from "./schedule";
import {
  type CopyArchive,
  copyPast,
  gitBlobHash,
  readSealCopy,
  readSealEvidence,
  UNKNOWN,
} from "./seal-copy";
import type { TsaAuthority } from "./tsa";

/**
 * 시험 단계 유효 회차의 관측 전 봉인 사본(docs/36 11-84).
 * 폴더 목록 하나(요청 1번)로 모든 회차의 사본이 봉인 파일과 같은 바이트인지 보고,
 * 다르거나 없는 회차만 커밋 기록으로 고치거나 지운 적이 있는지 본다. 지금 같은 회차는 고친 적이 있는지 보지 않는다.
 * 무효 회차는 「무효 회차」 항목이, 정식 회차는 「관측 전 봉인 사본」 항목이 본다
 */

export const TRIAL_COPIES_LABEL =
  "시험 회차의 관측 전 봉인 사본(앵커 저장소에 지금 있는 사본이 봉인 파일과 같다)";

/**
 * 사본을 올리기 시작한 회차. 장부마다 정해 둔다: 「목록에 있는 첫 회차부터」로 계산하면 앞쪽을 지웠을 때 시작이 따라 밀린다.
 * 여기 없는 장부는 1회차부터 본다
 */
const FIRST_COPIED_ROUND: Readonly<Record<string, number>> = {
  "28feeb25161a295d": 91,
};

/** 이만큼 해시를 셀 때마다 화면에 차례를 넘긴다(회차가 수천이면 느린 휴대폰 화면이 멈춘다) */
const HASHES_AT_ONCE = 100;

export interface TrialCopiesOptions {
  archive: CopyArchive;
  /** 지금(초). 아직 오르지 않았을 수 있는 최근 회차를 가른다 */
  now?: number;
  tsaAuthorities?: readonly TsaAuthority[];
}

export async function trialCopiesItem(
  records: readonly RoundRecord[],
  seals: readonly PublicSealFile[],
  genesis: Schedule,
  schedule: Schedule,
  options: TrialCopiesOptions,
): Promise<CheckItem> {
  const item = (status: CheckStatus, detail: string): CheckItem => ({
    id: "trial-copies",
    label: TRIAL_COPIES_LABEL,
    status,
    detail,
  });
  const { archive, tsaAuthorities } = options;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const first = FIRST_COPIED_ROUND[ledgerId(genesis)] ?? 1;
  const rounds = records
    .map((record, i) => ({ record, seal: seals[i] as PublicSealFile }))
    .filter(
      ({ record }) =>
        !record.void &&
        record.round >= first &&
        phaseOf(schedule, record.round) === "trial",
    );
  if (rounds.length === 0) return item("skip", "볼 시험 회차가 없습니다");
  const listed = await archive.list("trial");
  if (listed === UNKNOWN)
    return item("skip", "앵커 저장소에서 사본 목록을 받지 못했습니다");

  let same = 0;
  /** 봉인 값이 다르고 제때 토큰이 있는 사본 */
  const fails: string[] = [];
  const differs: number[] = [];
  const restamped: number[] = [];
  const misshapen: number[] = [];
  const unread: number[] = [];
  const edited: number[] = [];
  const removed: number[] = [];
  const missing: number[] = [];
  const pending: number[] = [];
  const unsure: number[] = [];

  const absent: RoundRecord[] = [];
  const changed: { record: RoundRecord; seal: PublicSealFile; blob: string }[] =
    [];
  for (const [i, { record, seal }] of rounds.entries()) {
    if (i % HASHES_AT_ONCE === HASHES_AT_ONCE - 1)
      await new Promise((resolve) => setTimeout(resolve, 0));
    const blob = listed.get(record.round);
    if (blob === undefined) {
      const due = earlySealDeadline(schedule, record.round) + EARLY_SEAL_MARGIN;
      if (now < due + RAW_GRACE) pending.push(record.round);
      else absent.push(record);
    } else if (blob === (await gitBlobHash(`${JSON.stringify(seal)}\n`)))
      same++;
    else changed.push({ record, seal, blob });
  }

  /** 사본 글 하나에 기록과 다른 봉인 값의 제때 토큰이 있으면 실패로 적는다 */
  const caught = new Set<number>();
  const judge = async (record: RoundRecord, text: string, where: string) => {
    const file = readSealEvidence(text);
    if (!file) return null;
    const reading = await readSealCopy(record, schedule, file, tsaAuthorities);
    if (reading.other && !caught.has(record.round)) {
      caught.add(record.round);
      fails.push(
        `${record.round}회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 ${where}).`,
      );
    }
    return reading;
  };
  /** 커밋 기록에서 고치거나 지운 적이 있는지 보고, 있던 글을 모두 견준다. 기록을 받지 못했으면 false */
  const look = async (record: RoundRecord): Promise<boolean> => {
    const past = await copyPast(archive, "trial", record.round);
    if (past === UNKNOWN || past.partial) unsure.push(record.round);
    if (past === UNKNOWN) return false;
    if (past.edited) edited.push(record.round);
    if (past.removed) removed.push(record.round);
    for (const { text, where } of past.versions)
      await judge(record, text, where);
    return true;
  };

  for (const { record, seal, blob } of changed) {
    const { round } = record;
    const copy = await archive.read("trial", round);
    // raw 주소는 캐시라 목록과 다른 때의 글일 수 있다
    if (copy === UNKNOWN || copy === null || copy.blob !== blob)
      unread.push(round);
    else if (sameSealText(copy.text, seal)) same++;
    else {
      const reading = await judge(
        record,
        copy.text,
        archive.at("trial", round),
      );
      if (reading === null || reading.garbled) misshapen.push(round);
      if (reading?.same === false) differs.push(round);
      else if (reading?.same) restamped.push(round);
    }
    await look(record);
  }
  // 최근 회차부터: 요청 수를 아끼는 검사(검증 페이지)는 다 보지 못할 수 있다
  for (const record of absent.reverse()) {
    const known = await look(record);
    if (!known || !removed.includes(record.round)) missing.push(record.round);
  }

  const list = (label: string, found: number[]) =>
    found.length > 0
      ? [`${label}: ${roundList([...found].sort((a, b) => a - b))}`]
      : [];
  /** 실패로 적은 회차는 주의에 거듭 적지 않는다 */
  const warn = (label: string, found: number[]) =>
    list(
      label,
      found.filter((r) => !caught.has(r)),
    );
  const warns = [
    ...warn("봉인 값이 기록과 다른 사본", differs),
    ...warn("봉인 시각이나 시각 인증이 봉인 파일과 다른 사본", restamped),
    ...warn("모양이 맞지 않는 사본", misshapen),
    ...warn("봉인 파일과 다르지만 글을 받지 못한 사본", unread),
    ...warn("고친 기록이 있는 사본", edited),
    ...warn("지운 사본", removed),
  ];
  return item(
    fails.length > 0
      ? "fail"
      : warns.length > 0
        ? "warn"
        : // 다르거나 없는 회차의 커밋 기록을 받지 못했으면 이 항목을 확인한 것이 아니다
          same === 0 || unsure.length > 0
          ? "skip"
          : "pass",
    [
      ...fails,
      ...warns,
      `지금 사본 ${same}회차가 봉인 파일과 같음`,
      ...list("사본 없음", missing),
      ...list("고치거나 지웠는지 확인 못 함", unsure),
      ...list("아직 오르지 않았을 수 있음", pending),
    ].join(" / "),
  );
}
