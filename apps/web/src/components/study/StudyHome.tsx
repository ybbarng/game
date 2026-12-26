"use client";

import { type KeyboardEvent, useEffect, useState } from "react";
import { SAFE_P4 } from "@/components/safe-area";
import { RichText } from "@/components/tutorial/RichText";
import { cn } from "@/lib/cn";
import { copula } from "@/lib/josa";
import { nextPuzzle, type StudyProgressStore } from "@/study/progress";
import {
  dayLabel,
  dueToday,
  localDay,
  nextReviewDay,
  type PuzzleRecord,
  reviewQueueFrom,
} from "@/study/review";
import type { StudyUnit } from "@/study/unit";

/** 목록마다(제목으로 가림) 마지막으로 본 단원. 문제를 풀고 목록으로 돌아와도 같은 단원을 보인다 */
const lastUnit = new Map<string, string>();

export interface StudySetSummary {
  id: string;
  title: string;
  summary: string;
  puzzleIds: readonly string[];
  /** 수순 묶음처럼 번호 대신 이름으로 보일 때, puzzleIds와 같은 차례의 이름 */
  labels?: readonly string[];
}

/**
 * 수 배우기 목록(docs/23): 문제 묶음마다 진행 막대와 번호 칸. 푼 문제는 ✓.
 * "이어 풀기"는 안 푼 문제부터, 다 풀었으면 많이 틀린 문제부터 낸다. 모든 판 게임이 함께 쓴다.
 * 단원(`units`)을 주면 단원 탭을 두고 고른 단원의 소개와 묶음만 보인다(잠금 없음). 「오늘 복습」은 모든 단원을 함께 본다
 */
export function StudyHome({
  title,
  background,
  sets,
  units,
  progress,
  onOpen,
  onBack,
  reviewDone = false,
}: {
  title: string;
  background: string;
  sets: readonly StudySetSummary[];
  /** 묶음을 나눈 단원(없으면 묶음을 한 목록으로) */
  units?: readonly StudyUnit[];
  progress: StudyProgressStore;
  /** 문제를 연다. 「오늘 복습」에서 열었으면 복습 줄(`review`)을 함께 넘긴다 */
  onOpen: (puzzleId: string, review?: readonly string[]) => void;
  onBack: () => void;
  /** 복습 줄을 끝내고 돌아왔나(「오늘 복습을 다 했어요.」) */
  reviewDone?: boolean;
}) {
  const records = progress((s) => s.records);
  // 저장값을 읽기 전(미리 그린 HTML)에는 기록이 비어 복습 칸이 없으니 이때 때를 읽어도 첫 화면이 같다.
  const [now] = useState(Date.now);
  // 앞 화면(배우기 목록)에서 내려 둔 자리 그대로 열리면 맨 위 「오늘 복습」이 가려진다. 열 때 맨 위에서 시작한다.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [unitId, setUnitId] = useState(
    () => lastUnit.get(title) ?? units?.[0]?.id ?? "",
  );
  const unit = units?.find((u) => u.id === unitId) ?? units?.[0];
  const pickUnit = (id: string) => {
    lastUnit.set(title, id);
    setUnitId(id);
  };
  const shownSets = unit
    ? unit.setIds.map((id) => {
        const set = sets.find((s) => s.id === id);
        if (!set) throw new Error(`단원 ${unit.title}에 없는 묶음: ${id}`);
        return set;
      })
    : sets;
  const cards = shownSets.map((set) => (
    <SetCard key={set.id} set={set} records={records} onOpen={onOpen} />
  ));
  return (
    <main
      className={cn(
        "flex min-h-dvh justify-center break-keep p-4 text-white wrap-anywhere",
        SAFE_P4,
        background,
      )}
    >
      <div className="flex w-full max-w-md flex-col gap-4 py-4">
        <div className="flex items-center justify-between">
          <h1 className="font-black text-2xl">{title}</h1>
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg bg-white/10 px-3 py-1 text-sm"
          >
            처음으로
          </button>
        </div>
        <ReviewSection
          sets={sets}
          records={records}
          now={now}
          onOpen={onOpen}
          reviewDone={reviewDone}
        />
        {units && unit ? (
          <>
            <UnitTabs units={units} current={unit.id} onPick={pickUnit} />
            <div
              role="tabpanel"
              id={`study-unit-${unit.id}`}
              aria-labelledby={`study-unit-tab-${unit.id}`}
              className="flex flex-col gap-4"
            >
              <p className="px-1 text-sm opacity-80">
                <RichText text={unit.summary} />
              </p>
              {cards}
            </div>
          </>
        ) : (
          cards
        )}
      </div>
    </main>
  );
}

/** 단원 탭: 누르거나 ←·→ 키로 고른다 */
function UnitTabs({
  units,
  current,
  onPick,
}: {
  units: readonly StudyUnit[];
  current: string;
  onPick: (id: string) => void;
}) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const at = units.findIndex((u) => u.id === current);
    const next = units[(at + step + units.length) % units.length];
    if (!next) return;
    onPick(next.id);
    document.getElementById(`study-unit-tab-${next.id}`)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="단원"
      onKeyDown={move}
      className="grid gap-1 rounded-2xl bg-black/40 p-1"
      style={{ gridTemplateColumns: `repeat(${units.length}, minmax(0, 1fr))` }}
    >
      {units.map((u) => {
        const on = u.id === current;
        return (
          <button
            key={u.id}
            id={`study-unit-tab-${u.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`study-unit-${u.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onPick(u.id)}
            className={cn(
              "rounded-xl py-2 font-semibold text-sm",
              on
                ? "bg-amber-400 text-black"
                : "text-white/80 hover:bg-white/10",
            )}
          >
            {u.title}
          </button>
        );
      })}
    </div>
  );
}

/** 문제 묶음 하나: 진행 막대, 번호(또는 이름) 칸, 이어 풀기 단추 */
function SetCard({
  set,
  records,
  onOpen,
}: {
  set: StudySetSummary;
  records: Readonly<Record<string, PuzzleRecord>>;
  onOpen: (puzzleId: string, review?: readonly string[]) => void;
}) {
  const solved = set.puzzleIds.filter((id) => records[id]?.solvedAt).length;
  const next = nextPuzzle(set.puzzleIds, records);
  return (
    <section
      aria-label={set.title}
      className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-black/40 p-4 shadow-xl"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold text-lg">{set.title}</h2>
        <span className="text-sm tabular-nums opacity-80">
          {solved}/{set.puzzleIds.length}
        </span>
      </div>
      {set.summary.split("\n").map((paragraph) => (
        <p key={paragraph} className="text-sm opacity-70">
          <RichText text={paragraph} />
        </p>
      ))}
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-amber-400 transition-[width] duration-500"
          style={{
            width: `${(solved / Math.max(1, set.puzzleIds.length)) * 100}%`,
          }}
        />
      </div>
      {set.labels ? (
        <div className="flex flex-col gap-1.5">
          {set.puzzleIds.map((id, i) => {
            const done = Boolean(records[id]?.solvedAt);
            const label = set.labels?.[i] ?? `${i + 1}`;
            return (
              <button
                key={id}
                type="button"
                aria-label={`${label}${done ? " (끝냄)" : ""}`}
                onClick={() => onOpen(id)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                  done
                    ? "bg-emerald-500/30 text-emerald-100"
                    : "bg-white/10 hover:bg-white/15",
                )}
              >
                <span>{label}</span>
                {done && <span aria-hidden>✓</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {set.puzzleIds.map((id, i) => {
            const done = Boolean(records[id]?.solvedAt);
            return (
              <button
                key={id}
                type="button"
                aria-label={`${set.title} ${i + 1}번${done ? " (풂)" : ""}`}
                onClick={() => onOpen(id)}
                className={cn(
                  "aspect-square rounded-lg font-semibold text-sm",
                  done
                    ? "bg-emerald-500/30 text-emerald-100"
                    : "bg-white/10 hover:bg-white/15",
                )}
              >
                {done ? "✓" : i + 1}
              </button>
            );
          })}
        </div>
      )}
      {next && (
        <button
          type="button"
          onClick={() => onOpen(next)}
          className="rounded-xl bg-amber-400 py-2 font-semibold text-black"
        >
          {set.labels
            ? solved === 0
              ? "따라 두기 시작"
              : solved === set.puzzleIds.length
                ? "틀렸던 수순 다시 두기"
                : "이어 두기"
            : solved === 0
              ? "풀기 시작"
              : solved === set.puzzleIds.length
                ? "틀렸던 문제 다시 풀기"
                : "이어 풀기"}
        </button>
      )}
    </section>
  );
}

/** 문제 하나의 이름: 번호 묶음은 「묶음 이름 n번」, 수순 묶음은 수순 이름 */
function puzzleName(set: StudySetSummary, index: number): string {
  return set.labels?.[index] ?? `${set.title} ${index + 1}번`;
}

/**
 * 오늘 복습(docs/23 「날짜 간격 복습」): 모든 묶음에서 다시 낼 날이 된 문제를 늦은 것부터 모은다.
 * 손댄 문제가 하나도 없으면 칸을 보이지 않는다
 */
function ReviewSection({
  sets,
  records,
  now,
  onOpen,
  reviewDone,
}: {
  sets: readonly StudySetSummary[];
  records: Readonly<Record<string, PuzzleRecord>>;
  now: number;
  onOpen: (puzzleId: string, review?: readonly string[]) => void;
  reviewDone: boolean;
}) {
  const names = new Map<string, string>();
  for (const set of sets)
    set.puzzleIds.forEach((id, i) => {
      names.set(id, puzzleName(set, i));
    });
  const ids = [...names.keys()];
  const due = dueToday(ids, records, now, localDay);
  const next =
    due.length === 0 ? nextReviewDay(ids, records, now, localDay) : null;
  if (due.length === 0 && next === null) return null;
  const first = due[0];
  return (
    <section
      aria-label="오늘 복습"
      className="flex flex-col gap-3 rounded-3xl border border-amber-300/40 bg-black/40 p-4 shadow-xl"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold text-lg">오늘 복습</h2>
        {first && (
          <span className="text-sm tabular-nums opacity-80">
            {due.length}문제
          </span>
        )}
      </div>
      {first ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {due.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onOpen(id, reviewQueueFrom(due, id))}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15"
              >
                {names.get(id)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpen(first, due)}
            className="rounded-xl bg-amber-400 py-2 font-semibold text-black"
          >
            복습 시작
          </button>
        </>
      ) : (
        <p className="text-sm opacity-70">
          {`${reviewDone ? "오늘 복습을 다 했어요." : "오늘은 복습할 문제가 없어요."} 다음 복습은 ${copula(dayLabel(next as number))}.`}
        </p>
      )}
    </section>
  );
}
