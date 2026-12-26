import { anchorBranch } from "./anchor";
import {
  type AnchorPeriod,
  type EarlySealScope,
  focusReserve,
  type PastAnchors,
} from "./early-seal";
import type { CheckItem, CheckStatus } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundList } from "./round-list";
import type { Schedule } from "./schedule";
import { UNKNOWN, type Unknown } from "./seal-copy";

/** 지난 시점의 앵커 폴더 목록과 지금 목록이 같은지 본다(docs/36 11-88) */

export const ANCHOR_PAST_LABEL =
  "지난 시점의 앵커 목록(그때 있던 회차의 기록이 지금도 같다)";

/** 견줄 지난 시점: 터미널 검사기는 둘, 요청 수를 아끼는 검증 페이지는 하나 */
const PERIODS: Readonly<Record<EarlySealScope, readonly AnchorPeriod[]>> = {
  all: ["day", "month"],
  focus: ["month"],
};
const SPAN: Readonly<Record<AnchorPeriod, string>> = {
  day: "하루",
  month: "한 달",
};

/** 앵커 폴더의 지금 목록과 지난 목록 */
export interface AnchorHistory {
  anchors(branch: string): Promise<ReadonlyMap<string, string> | Unknown>;
  /** 그 기간의 첫 push 바로 뒤의 목록. 그 기간에 push가 없었으면 null. `reserve`는 뒤에 꼭 물을 것의 몫 */
  anchorsSince(
    branch: string,
    period: AnchorPeriod,
    reserve?: number,
  ): Promise<PastAnchors | null | Unknown>;
}

const roundOf = (name: string) => {
  const digits = /^(\d+)\.txt$/.exec(name)?.[1];
  return digits ? Number(digits) : null;
};

/**
 * 지난 시점에 있던 회차가 모두 지금도 같은 해시로 있는지. 다르거나 없어졌으면 실패다.
 * 목록을 하나라도 받지 못했으면 통과가 아니라 건너뜀이다
 */
export async function anchorPastItem(
  records: readonly RoundRecord[],
  schedule: Schedule,
  options: { history: AnchorHistory; scope: EarlySealScope },
): Promise<CheckItem> {
  const { history, scope } = options;
  const item = (status: CheckStatus, detail: string): CheckItem => ({
    id: "anchor-past",
    label: ANCHOR_PAST_LABEL,
    status,
    detail,
  });
  if (records.length === 0) return item("skip", "닫힌 회차가 없습니다");
  // 지금 쓰는 브랜치부터
  const branches = [
    ...new Set(records.map((r) => anchorBranch(schedule, r.round)).reverse()),
  ];
  const reserve = focusReserve(records, schedule);

  const fails: string[] = [];
  const unknown: string[] = [];
  const notes: string[] = [];
  let compared = 0;
  for (const branch of branches) {
    // 검증 페이지는 한 브랜치에서 견준 회차가 있으면 그만 본다. 정식 단계의 첫 한 달은 main의 지난 목록이 비어 trial까지 본다
    if (scope === "focus" && compared > 0) break;
    const now = await history.anchors(branch);
    for (const period of PERIODS[scope]) {
      const place = `${branch} 브랜치의 ${SPAN[period]} 전`;
      const past =
        now === UNKNOWN
          ? UNKNOWN
          : await history.anchorsSince(branch, period, reserve);
      if (now === UNKNOWN || past === UNKNOWN) {
        unknown.push(place);
        continue;
      }
      if (past === null) {
        notes.push(`${branch} 브랜치는 ${SPAN[period]} 동안 바뀌지 않음`);
        continue;
      }
      const same: number[] = [];
      const changed: number[] = [];
      const gone: number[] = [];
      for (const [name, blob] of past.files) {
        const round = roundOf(name);
        if (round === null) continue;
        const current = now.get(name);
        (current === undefined ? gone : current === blob ? same : changed).push(
          round,
        );
      }
      const when = `${new Date(past.at * 1000).toISOString().slice(0, 19)}Z`;
      const list = (label: string, rounds: number[]) => {
        if (rounds.length > 0)
          fails.push(
            `${branch} ${when} 목록(커밋 ${past.sha.slice(0, 12)})과 견줘 ${label}: ${roundList(rounds.sort((a, b) => a - b))}`,
          );
      };
      list("지금 기록이 다른 회차", changed);
      list("지금 기록이 없는 회차", gone);
      compared += same.length;
      notes.push(
        past.files.size === 0
          ? `${branch} ${when} 목록에는 기록이 없음`
          : `${branch} ${when} 목록의 ${same.length}회차가 지금과 같음`,
      );
    }
  }
  return item(
    fails.length > 0
      ? "fail"
      : unknown.length > 0 || compared === 0
        ? "skip"
        : "pass",
    [
      ...fails,
      ...notes,
      ...(unknown.length > 0
        ? [`지난 목록 확인 못 함: ${unknown.join(", ")}`]
        : []),
    ].join(" / "),
  );
}
