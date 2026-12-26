import { anchorBranch } from "./anchor";
import { toHex } from "./bytes";
import { opId } from "./operations";
import type { CheckItem, CheckStatus } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundList } from "./round-list";
import { earliestNoticeRound, roundTimes, type Schedule } from "./schedule";
import {
  type CopyBranch,
  type EarlySealCommit,
  UNKNOWN,
  type Unknown,
} from "./seal-copy";

/** 일정 변경이나 운영 기록이 실린 회차의 앵커가 한 번만, 효력 전에 올랐는지 본다(docs/36 11-88) */

export const ANCHOR_NOTICE_LABEL =
  "예고가 실린 회차의 앵커(일정 변경·운영 기록이 효력 전에 한 번만 올랐다)";

/** 앵커 파일의 커밋 기록과 push 시각 */
export interface AnchorCommits {
  /** 그 앵커 파일을 바꾼 커밋. 최근 것부터 */
  anchorHistory(
    branch: CopyBranch,
    round: number,
  ): Promise<readonly EarlySealCommit[] | Unknown>;
  /** `until`을 주면 활동 기록을 처음부터 그 시각까지 읽는다 */
  pushedAt(
    commit: EarlySealCommit,
    branch: CopyBranch,
    until?: number,
  ): Promise<number | null | Unknown>;
}

/**
 * 회차마다 그 기록에 실린 것 가운데 가장 이른 효력 회차. 예고 취소는 취소하려는 기록의 효력 회차로 보고,
 * 효력 회차가 따로 없는 것(발급 수)만 있으면 예고 기간이 끝나는 회차로 본다
 */
function effectiveRounds(records: readonly RoundRecord[]) {
  let known: Map<string, number> | null = null;
  const targetRound = (target: Uint8Array) => {
    known ??= new Map(
      records.flatMap((r) =>
        (r.operations ?? []).map(
          (op) => [toHex(opId(op)), op.effectiveRound] as const,
        ),
      ),
    );
    return known.get(toHex(target)) ?? 0;
  };
  return (record: RoundRecord): number => {
    const rounds = [
      ...record.scheduleChanges.map((e) => e.fromRound),
      ...(record.operations ?? []).map((op) =>
        op.kind === "cancel" ? targetRound(op.target) : op.effectiveRound,
      ),
    ].filter((r) => r > 0);
    return rounds.length > 0
      ? Math.min(...rounds)
      : earliestNoticeRound(record.round);
  };
}

/**
 * 발급 수·다시 발급 수만 실린 회차는 최근 이만큼만 본다. 회차마다 실릴 수 있어 모두 보면 요청이 끝없이 는다.
 * 검증 페이지가 늘 고르는 최근 정식 회차와 같은 수라, push 시각은 그 회차들과 같은 활동 기록 쪽에 있다
 */
export const RECENT_ISSUED = 3;
const issuedOnly = (r: RoundRecord) =>
  r.scheduleChanges.length === 0 &&
  (r.operations ?? []).every(
    (op) => op.kind === "qual-issued" || op.kind === "qual-reissued",
  );

/**
 * 커밋 수(회차마다 1번)는 먼저 세고, 활동 기록을 여러 쪽 읽어야 할 수 있는 push 시각은 `item`에서 묻는다.
 * 발급 수만 실린 회차는 커밋 수까지 `item`의 맨 끝에 물어 다른 확인의 요청 몫을 쓰지 않는다.
 * 고치거나 지운 회차는 실패, 효력이 생겼는데 그 전의 push를 찾지 못한 회차는 주의다(활동 기록에는 서명이 없다).
 * 끝까지 본 회차가 하나도 없으면 통과가 아니라 건너뜀이다
 */
export function anchorNotices(
  records: readonly RoundRecord[],
  schedule: Schedule,
  source: AnchorCommits,
  now = Math.floor(Date.now() / 1000),
): { count: () => Promise<void>; item: () => Promise<CheckItem> } {
  // 최근 회차부터: 요청 수를 아끼는 검사(검증 페이지)는 다 보지 못할 수 있다
  const carrying = records
    .filter(
      (r) => r.scheduleChanges.length > 0 || (r.operations ?? []).length > 0,
    )
    .reverse();
  const first = carrying.filter((r) => !issuedOnly(r));
  const issued = carrying.filter(issuedOnly);
  const rounds = [...first, ...issued.slice(0, RECENT_ISSUED)];
  const unseen = issued.length - (rounds.length - first.length);
  const branchOf = (r: RoundRecord) =>
    anchorBranch(schedule, r.round) as CopyBranch;
  const effectiveRound = effectiveRounds(records);
  const commitsOf = (r: RoundRecord) =>
    source.anchorHistory(branchOf(r), r.round);
  const read = async () => {
    const found = new Map<number, readonly EarlySealCommit[] | Unknown>();
    for (const r of first) found.set(r.round, await commitsOf(r));
    return found;
  };
  let histories: ReturnType<typeof read> | null = null;
  const counted = () => {
    histories ??= read();
    return histories;
  };
  /** 활동 기록을 처음부터 읽는 쪽이 끝에서 거슬러 읽는 쪽보다 가까운지. 그 브랜치에 오른 회차 수로 견준다 */
  const nearerFromStart = (record: RoundRecord, effective: number) => {
    const same = records.filter((r) => branchOf(r) === branchOf(record));
    return (
      same.filter((r) => r.round < effective).length <
      same.filter((r) => r.round >= record.round).length
    );
  };

  const item = async (): Promise<CheckItem> => {
    const say = (status: CheckStatus, detail: string): CheckItem => ({
      id: "anchor-notice",
      label: ANCHOR_NOTICE_LABEL,
      status,
      detail,
    });
    if (rounds.length === 0)
      return say("skip", "일정 변경이나 운영 기록이 실린 회차가 없습니다");
    const found = await counted();
    const edited: number[] = [];
    const late: number[] = [];
    const unread: number[] = [];
    const unsure: number[] = [];
    const good: number[] = [];
    for (const record of rounds) {
      const { round } = record;
      const commits = found.get(round) ?? (await commitsOf(record));
      if (commits === UNKNOWN || commits.length === 0) {
        unread.push(round);
        continue;
      }
      if (commits.length > 1) {
        edited.push(round);
        continue;
      }
      const effective = effectiveRound(record);
      const starts = roundTimes(schedule, effective).opensAt;
      const at = await source.pushedAt(
        commits[0] as EarlySealCommit,
        branchOf(record),
        nearerFromStart(record, effective) ? starts : undefined,
      );
      // 효력 전이면 활동 기록에 아직 나오지 않은 것일 수 있다
      if (at === UNKNOWN || (at === null && now < starts)) unsure.push(round);
      else if (at === null || at > starts) late.push(round);
      else good.push(round);
    }
    const list = (label: string, found: number[]) =>
      found.length > 0
        ? [`${label}: ${roundList(found.sort((a, b) => a - b))}`]
        : [];
    return say(
      edited.length > 0
        ? "fail"
        : late.length > 0
          ? "warn"
          : good.length > 0
            ? "pass"
            : "skip",
      [
        ...list("올린 앵커를 고치거나 지운 회차", edited),
        ...list("활동 기록에 효력 전 push가 없는 회차", late),
        ...list("효력 전에 한 번만 올린 회차", good),
        ...list("커밋 기록 확인 못 함", unread),
        ...list("한 번만 올렸으나 push 시각 확인 못 함", unsure),
        ...(unseen > 0
          ? [
              `발급 수만 실린 회차는 최근 ${RECENT_ISSUED}개만 봄(보지 않은 회차 ${unseen}개)`,
            ]
          : []),
      ].join(" / "),
    );
  };
  return {
    count: async () => {
      await counted();
    },
    item,
  };
}
