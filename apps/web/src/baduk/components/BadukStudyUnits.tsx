"use client";

import { useEffect, useState } from "react";
import { SAFE_P4 } from "@/components/safe-area";
import { RichText } from "@/components/tutorial/RichText";
import { cn } from "@/lib/cn";
import { copula } from "@/lib/josa";
import {
  dayLabel,
  dueToday,
  localDay,
  nextReviewDay,
  reviewQueueFrom,
} from "@/study/review";
import { useBadukStudyProgress } from "../progress";
import { BADUK_STUDY_UNITS, unitItemIds } from "../study-units";

/*
 * 바둑 수 배우기 단원 목록(docs/25 7절): 기초 → 수읽기와 맥 → 포석 → 정석 → 중반 → 끝내기.
 * 배우기 목록(TutorialHome)과 같은 생김새로, 단원을 잠그지 않고 안 마친 맨 앞 단원만 눈에 띄게 둔다.
 * 「오늘 복습」은 모든 단원의 문제를 함께 모은다. 단원을 누르면 그 단원의 묶음 목록(StudyHome)이 열린다.
 * 체스 단원 나누기와 같은 짜임이라, 두 게임이 머지되면 공통 조각으로 옮길 자리다(docs/25 7절 「체스와 합칠 곳」)
 */
export function BadukStudyUnits({
  background,
  onOpenUnit,
  onOpen,
  onBack,
  reviewDone,
}: {
  background: string;
  onOpenUnit: (unitId: string) => void;
  /** 「오늘 복습」에서 문제를 연다(복습 줄과 함께) */
  onOpen: (id: string, review: readonly string[]) => void;
  onBack: () => void;
  reviewDone: boolean;
}) {
  const records = useBadukStudyProgress((s) => s.records);
  // 저장값을 읽기 전(미리 그린 HTML)에는 기록이 비어 복습 칸이 없으니 이때 때를 읽어도 첫 화면이 같다.
  const [now] = useState(Date.now);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const units = BADUK_STUDY_UNITS.map((unit) => {
    const ids = unitItemIds(unit);
    const done = ids.filter((id) => records[id]?.solvedAt).length;
    return { unit, total: ids.length, done };
  });
  const nextIndex = units.findIndex((u) => u.done < u.total);
  const all = units.flatMap((u) => unitItemIds(u.unit));
  const due = dueToday(all, records, now, localDay);
  const nextDay =
    due.length === 0 ? nextReviewDay(all, records, now, localDay) : null;
  const first = due[0];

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
          <h1 className="font-black text-2xl">바둑 수 배우기</h1>
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg bg-white/10 px-3 py-1 text-sm"
          >
            처음으로
          </button>
        </div>
        {(first || nextDay !== null) && (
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
              <button
                type="button"
                onClick={() => onOpen(first, reviewQueueFrom(due, first))}
                className="rounded-xl bg-amber-400 py-2 font-semibold text-black"
              >
                복습 시작
              </button>
            ) : (
              <p className="text-sm opacity-70">
                {`${reviewDone ? "오늘 복습을 다 했어요." : "오늘은 복습할 문제가 없어요."} 다음 복습은 ${copula(dayLabel(nextDay as number))}.`}
              </p>
            )}
          </section>
        )}
        <ol className="flex flex-col gap-2">
          {units.map(({ unit, total, done }, i) => {
            const state =
              done === total ? "done" : i === nextIndex ? "next" : "open";
            return (
              <li key={unit.id}>
                <button
                  type="button"
                  onClick={() => onOpenUnit(unit.id)}
                  data-unit={unit.id}
                  data-unit-state={state}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition",
                    state === "next" &&
                      "border-amber-300 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.25)]",
                    state === "done" && "border-white/10 bg-white/10",
                    state === "open" &&
                      "border-white/10 bg-black/20 hover:bg-white/10",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-black",
                      state === "done"
                        ? "bg-emerald-400 text-black"
                        : state === "next"
                          ? "bg-amber-400 text-black"
                          : "bg-white/10",
                    )}
                  >
                    {state === "done" ? "✓" : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">
                        {unit.title}
                        {state === "done" && (
                          <span className="sr-only"> (끝냄)</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums opacity-80">
                        {done}/{total}
                      </span>
                    </span>
                    <span className="text-xs opacity-70">
                      <RichText text={unit.summary} />
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <span
                        className="block h-full rounded-full bg-amber-400"
                        style={{ width: `${(done / total) * 100}%` }}
                      />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
