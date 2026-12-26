import {
  type BeaconVerifier,
  type CheckResult,
  checkItemsFrom,
  checkPublicLedger,
  type RoundRecord,
  STARDRAW_ANCHOR_REPO,
  TIMESTAMP_LABEL,
  type Ticket,
  type TsaAuthority,
  type VerifyReport,
  VOID_ROUNDS_LABEL,
  voidRoundsItem,
  walkedLedger,
  withQualDetail,
} from "@game/stardraw-core";

import { computeStats } from "../stats";

export type { CheckItem, CheckStatus } from "@game/stardraw-core";

/** 검사 결과 + 마지막 drand 회차(관측 기록 화면에서 옮겨 왔다, docs/36 11-47) */
export type LedgerCheckResult = CheckResult & {
  /** 무효가 아닌 마지막 회차가 쓴 drand 회차. 그런 회차가 없거나 장부를 따라가지 않았으면 null */
  latestDrand: number | null;
  /** 별 45개가 고르게 빛나는지의 카이제곱 값(자유도 44, 무효가 아닌 회차 전체). 그런 회차가 없거나 장부를 따라가지 않았으면 null. 관측 기록 화면에서 옮겨 왔다 */
  chi2: number | null;
};

/** 무효가 아닌 마지막 회차의 drand 회차 */
export function latestDrandRound(
  records: readonly RoundRecord[],
): number | null {
  return records.findLast((r) => !r.void)?.drandRound ?? null;
}

/** 장부 전체의 카이제곱 값(관측 기록 화면 「별은 고르게 빛나나」와 같은 계산) */
export function ledgerChiSquare(
  records: readonly RoundRecord[],
): number | null {
  return (
    computeStats(records.map((record) => ({ record, qualified: 0 }))).fairness
      ?.chi2 ?? null
  );
}
/**
 * 「장부 전체 검사」(검증하기 페이지·콘솔 `stardraw.verify()`).
 * 서버 장부면 공개 장부 파일만 받아 화면의 장부 코드를 거치지 않고 처음부터 다시 계산한다.
 * 계산은 규칙 패키지의 `checkPublicLedger`로, 터미널 검사기(packages/stardraw-cli)와 같은 코드다.
 * 서버 주소가 없는 빌드(연습 장부)는 이 기기의 연습 장부를 같은 함수로 검사한다.
 */

/** 서버 주소(빌드할 때 들어간다, services.ts와 같은 값). 비어 있으면 연습 장부 */
export const SERVER_API = process.env.NEXT_PUBLIC_STARDRAW_API ?? "";

/** GitHub 앵커 저장소(docs/36 11-7). 시험 단계 회차는 trial, 정식 단계 회차와 처음 일정표는 main 브랜치 */
export const ANCHOR_REPO =
  process.env.NEXT_PUBLIC_STARDRAW_ANCHOR_REPO ?? STARDRAW_ANCHOR_REPO;

export interface CheckOptions {
  /** 회차마다 작업 증명을 계산할 표본 수(내 것·당첨 제외). 기본 8, 전부는 Infinity */
  powSample?: number;
  fetch?: typeof fetch;
  base?: string;
  /** 시험만 바꿔 끼운다(기본은 quicknet BLS 확인) */
  beaconVerifier?: BeaconVerifier;
  /** 앵커 저장소(기본 ANCHOR_REPO). null이면 앵커를 보지 않는다 */
  anchorRepo?: string | null;
  /** 시험만 바꿔 끼운다(기본은 core에 열쇠를 고정한 기관 `TSA_AUTHORITIES`) */
  tsaAuthorities?: readonly TsaAuthority[];
  /** 회차 파일을 받을 때마다 부른다 */
  onProgress?: (done: number, total: number) => void;
  /** 장부를 따라가며 한 회차를 다 볼 때마다 부른다 */
  onRound?: (done: number, total: number) => void;
  /** 그 뒤 항목마다 짧은 이름으로 부른다. 오래 걸리는 항목은 몇 회차까지 봤는지도 */
  onItem?: (name: string, done?: number, total?: number) => void;
}

/** 서버의 공개 장부 파일을 처음부터 받아 검사한다 */
export async function checkServerLedger(
  options: CheckOptions = {},
): Promise<LedgerCheckResult> {
  const { ledger, ...result } = await checkPublicLedger({
    ...options,
    base: options.base ?? SERVER_API,
    anchorRepo:
      options.anchorRepo === undefined ? ANCHOR_REPO : options.anchorRepo,
  });
  return { ...result, ...drawFigures(result, ledger.records) };
}

/** 장부를 따라가지 않았으면 기록의 drand 순번·번호도 확인한 값이 아니라 비운다 */
const drawFigures = (
  { stopped }: { stopped: boolean },
  records: readonly RoundRecord[],
) => ({
  latestDrand: stopped ? null : latestDrandRound(records),
  chi2: stopped ? null : ledgerChiSquare(records),
});

/** 이 기기의 연습 장부를 검사한다(서버 주소가 없는 빌드) */
export async function checkPracticeLedger(ledger: {
  settle(): Promise<void>;
  verify(mine?: readonly Uint8Array[]): Promise<VerifyReport>;
  closed(): readonly { record: RoundRecord }[];
  ticketsOf(round: number): readonly Ticket[];
}): Promise<LedgerCheckResult> {
  await ledger.settle();
  const report = await ledger.verify();
  const closed = ledger.closed().map(({ record }) => ({
    record,
    tickets: ledger.ticketsOf(record.round),
  }));
  const records = closed.map((c) => c.record);
  const walked = walkedLedger(report, closed.length, () => "practice");
  const noAnchor = "연습 장부는 이 기기 안에서만 돌아 앵커를 남기지 않습니다";
  const items = withQualDetail(
    checkItemsFrom(
      report,
      [
        // 연습 장부는 drand가 가짜이고 앵커가 없어 있었을 결과·추첨 전 증거는 보지 않는다
        report.stopped
          ? { id: "void-rounds", label: VOID_ROUNDS_LABEL, status: "skip" }
          : await voidRoundsItem(
              records,
              closed.map((c) => c.tickets),
              report.schedule,
            ),
        {
          id: "timestamp",
          label: TIMESTAMP_LABEL,
          status: "skip",
          detail: "연습 장부는 이 기기 안에서만 돕니다",
        },
      ],
      {
        drand: "연습 장부는 기기 안에서 만든 가짜 난수라 drand 서명이 없습니다",
        "anchor-genesis": noAnchor,
        anchor: noAnchor,
      },
    ),
    walked.qualification,
  );
  return {
    source: "practice",
    rounds: closed.length,
    // 기록의 수로 센다(연습 장부는 오래된 회차의 연습 참가자 응모권·등록을 지운다)
    tickets: closed.reduce((n, c) => n + c.record.count, 0),
    registrations: closed.reduce((n, c) => n + c.record.registrationCount, 0),
    powChecked: report.powChecked,
    items,
    problems: report.problems,
    skipped: report.skipped,
    ...walked,
    ...drawFigures(report, records),
  };
}
