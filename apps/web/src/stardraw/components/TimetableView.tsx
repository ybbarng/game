"use client";

import { cn } from "@/lib/cn";

import type { LedgerStatus } from "../local-ledger";
import { overdueDraw } from "../overdue";
import { roundShort } from "../round-label";
import type { Services } from "../services";
import {
  type TimetableRow,
  type TimetableState,
  timetable,
} from "../timetable";
import { watchRound } from "./BroadcastToast";
import { liveDrawRound } from "./RoomView";
import { useReducedMotion } from "./StageOverlay";

const CLOCK = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DAY = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "short",
});
const clock = (s: number) => CLOCK.format(new Date(s * 1000));
const day = (s: number) => DAY.format(new Date(s * 1000));

const STATE_LABEL: Record<TimetableState, string | null> = {
  upcoming: null,
  open: "예측 접수 중",
  closed: "마감",
  observing: "관측 중",
  late: "늦어지는 중",
};

/** 회차 길이를 사람 말로: 3600 → "1시간", 1200 → "20분" */
function lengthWord(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600}시간`;
  return `${Math.round(seconds / 60)}분`;
}

/**
 * 관측 시간표(/stardraw/timetable, 2026-11-02 사용자): 지금 회차부터 앞으로의 예측 접수·관측 시각.
 * 장부 규칙상 바뀔 수 없는 회차까지는 그대로, 그 뒤 예정 회차 앞에 공식 안내 문구를 둔다
 */
export function TimetableView({
  services,
  status,
  compact,
}: {
  services: Services;
  status: LedgerStatus;
  /**
   * 홈 아래에 붙이는 짧은 시간표(2026-11-02 사용자): 앞의 몇 줄만, 머리 줄 오른쪽 「전체 시간표」로 페이지에 간다.
   * 맨 아래 예고 안내는 페이지에만 둔다
   */
  compact?: { rows: number; onMore: () => void } | undefined;
}) {
  const schedule = services.ledger.schedule;
  const lastRecord = services.ledger.closed().at(-1)?.record.round ?? 0;
  const observing = watchRound(services, status);
  const live = liveDrawRound(services, status) !== null;
  const table = timetable(
    schedule,
    lastRecord,
    status.now,
    status.round,
    observing,
    live,
    overdueDraw(schedule, status),
  );
  const reduce = useReducedMotion();
  const shown = compact ? table.rows.slice(0, compact.rows) : table.rows;
  const fixedRows = shown.filter((r) => r.fixed);
  const plannedRows = shown.filter((r) => !r.fixed);

  return (
    <section className="flex flex-col gap-4" aria-label="관측 시간표">
      {compact ? (
        <div className="flex items-center justify-between">
          <h2 className="font-bold">관측 시간표</h2>
          <button
            type="button"
            onClick={compact.onMore}
            data-timetable-more
            className="text-sm text-white/65 hover:text-white"
          >
            전체 시간표
          </button>
        </div>
      ) : (
        <h2 className="text-center font-bold text-lg">관측 시간표</h2>
      )}
      {table.change && (
        <p
          data-timetable-change={table.change.fromRound}
          className="break-keep rounded-xl border border-amber-200/30 bg-amber-300/5 px-4 py-3 text-amber-100 text-sm"
        >
          {roundShort(schedule, table.change.fromRound)}부터 관측이{" "}
          {lengthWord(table.change.length)}마다로 바뀝니다.
        </p>
      )}
      <Rows
        rows={fixedRows}
        schedule={schedule}
        nowAt={status.now}
        reduce={reduce}
      />
      {plannedRows.length > 0 && (
        <>
          <p
            data-timetable-planned={plannedRows[0]?.round}
            className="flex items-center gap-3 text-white/55 text-xs"
          >
            <span aria-hidden="true" className="h-px flex-1 bg-white/15" />
            <span className="break-keep text-center">
              이후 일정은 우주국 사정에 따라 변경될 수 있습니다.
            </span>
            <span aria-hidden="true" className="h-px flex-1 bg-white/15" />
          </p>
          <Rows
            rows={plannedRows}
            schedule={schedule}
            planned
            before={fixedRows.at(-1)}
            nowAt={status.now}
            reduce={reduce}
          />
        </>
      )}
      {!compact && (
        <p className="break-keep text-center text-white/45 text-xs">
          일정을 바꿀 때는 세 회차 앞서 장부에 예고합니다.
        </p>
      )}
    </section>
  );
}

function Rows({
  rows,
  schedule,
  planned = false,
  before,
  nowAt,
  reduce,
}: {
  rows: TimetableRow[];
  schedule: Services["ledger"]["schedule"];
  planned?: boolean;
  /** 앞 목록의 마지막 줄(같은 날이면 날짜를 다시 적지 않는다) */
  before?: TimetableRow | undefined;
  nowAt: number;
  reduce: boolean;
}) {
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((r, i) => {
        const prev = i === 0 ? before : rows[i - 1];
        const newDay = !prev || day(prev.opensAt) !== day(r.opensAt);
        const label = STATE_LABEL[r.state];
        const now = r.state !== "upcoming";
        return (
          <li key={r.round} className="flex flex-col gap-2">
            {newDay && (
              <span className="pt-1 pl-1 text-white/50 text-xs">
                {day(r.opensAt)}
              </span>
            )}
            <div
              data-timetable-round={r.round}
              data-state={r.state}
              data-fixed={r.fixed ? "1" : "0"}
              className={cn(
                "flex flex-col gap-2.5 rounded-2xl border px-4 pt-3 pb-2.5 tabular-nums",
                now
                  ? "sd-glass border-amber-200/35"
                  : planned
                    ? "border-white/10 border-dashed text-white/60"
                    : "border-white/10 bg-white/[0.03]",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                  {now && (
                    <span
                      aria-hidden="true"
                      className="sd-live-dot"
                      data-live={r.state === "open" ? "open" : "drawing"}
                    />
                  )}
                  {roundShort(schedule, r.round)}
                  {label && (
                    <span className="rounded-full bg-amber-200/15 px-2 py-0.5 font-normal text-amber-100 text-xs">
                      {label}
                    </span>
                  )}
                </span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-white/50 text-xs">관측</span>
                  <span className="font-bold font-mono text-lg">
                    {clock(r.observeAt)}
                  </span>
                </span>
              </div>
              <TimeBar row={r} now={nowAt} reduce={reduce} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 회차 하나의 시간 막대(2026-11-02 사용자: 한 회차가 가로 한 줄을 쓰고 지금 선이 흘러간다).
 * 예측 접수 → 마감 여유 → 관측 기다림 순서로 칠하고 끝에 관측 별을 둔다. 지난 부분은 밝게, 지금 선은 1초마다 옮긴다
 */
function TimeBar({
  row,
  now,
  reduce,
}: {
  row: TimetableRow;
  now: number;
  reduce: boolean;
}) {
  const span = row.observeEnd - row.opensAt;
  const at = (t: number) => ((t - row.opensAt) / span) * 100;
  const deadline = at(row.deadline);
  const closes = at(row.closesAt);
  const observe = at(row.observeAt);
  // 앞 회차 관측이 늦어지면 접수 시각이 지나도 아직 열리지 않았다
  const inside = row.state !== "upcoming";
  const progress = Math.min(100, Math.max(0, at(now)));
  const moving = !reduce && { transition: "left 1s linear, width 1s linear" };
  return (
    <div className="flex flex-col gap-1" aria-hidden="true">
      <div className="relative h-2.5">
        <div className="absolute inset-0 flex overflow-hidden rounded-full">
          <span
            className="h-full bg-emerald-300/30"
            style={{ width: `${deadline}%` }}
          />
          <span
            className="h-full bg-amber-300/35"
            style={{ width: `${closes - deadline}%` }}
          />
          <span
            className="h-full bg-white/10"
            style={{ width: `${observe - closes}%` }}
          />
          <span className="h-full flex-1 bg-amber-200/55" />
        </div>
        {inside && (
          <span
            data-timeline-progress
            className="absolute inset-y-0 left-0 rounded-full bg-white/25"
            style={{ width: `${progress}%`, ...moving }}
          />
        )}
        {inside && progress < 100 && (
          <span
            data-timeline-now
            className="-translate-x-1/2 -top-1 -bottom-1 absolute w-0.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
            style={{ left: `${progress}%`, ...moving }}
          />
        )}
        <span
          className="-translate-y-1/2 absolute top-1/2 -translate-x-1/2 text-amber-200 text-xs leading-none"
          style={{ left: `${observe}%` }}
        >
          ★
        </span>
      </div>
      <div className="relative h-4 text-[11px] text-white/55">
        <span className="absolute left-0">접수 {clock(row.opensAt)}</span>
        <span
          className="-translate-x-full absolute whitespace-nowrap"
          style={{ left: `${deadline}%` }}
        >
          마감 {clock(row.deadline)}
        </span>
      </div>
    </div>
  );
}
