"use client";

// 해법 화면의 강 줄과 강의에 딸린 것(먼저 배우면 좋아요·연습). 예전 해법 배우기 아래 「강의」 목록(`LearnApp` 강의 카드)에
// 있던 것을 해법 화면으로 옮겼다(2026-11-29 사용자, docs/47 16-42)
import { cn } from "@/lib/cn";
import { courseLabel } from "../learn/course-method";
import { courseById, findLesson } from "../learn/courses";
import { practiceLinks } from "../learn/practice";
import type { LearnProgress } from "../learn/progress";
import type { Course } from "../learn/types";
import { drillTitle, lessonHref } from "./LearnLinks";

/** 강 하나: 강의 안 차례(마쳤으면 ✓), 이름과 한 줄 요약, 해 보기 통과 수 */
export function LessonRow({
  id,
  progress,
}: {
  id: string;
  progress: LearnProgress;
}) {
  const found = findLesson(id);
  if (!found) return null;
  const { course, lesson: l } = found;
  const i = course.lessons.findIndex((x) => x.id === id);
  const p = progress.lessons[id];
  const tries = l.steps.filter((s) => s.kind === "try").length;
  return (
    <li>
      <a
        href={lessonHref(id)}
        data-lesson={id}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/10"
      >
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs",
            p?.done ? "bg-emerald-500 text-black" : "bg-white/10 text-white/70",
          )}
        >
          {p?.done ? "✓" : i + 1}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm">{l.title}</span>
          <span className="break-keep text-[11px] text-white/50">
            {l.summary}
          </span>
        </span>
        {tries > 0 && (
          <span className="shrink-0 text-[11px] text-white/50">
            해보기 {p?.passed.length ?? 0}/{tries}
          </span>
        )}
      </a>
    </li>
  );
}

/** 강 줄 묶음(빈 목록이면 그리지 않는다) */
export function LessonList({
  ids,
  progress,
  className,
  ...attrs
}: {
  ids: readonly string[];
  progress: LearnProgress;
  className?: string;
} & Record<`data-${string}`, string>) {
  if (!ids.length) return null;
  return (
    <ol className={cn("flex flex-col gap-0.5", className)} {...attrs}>
      {ids.map((id) => (
        <LessonRow key={id} id={id} progress={progress} />
      ))}
    </ol>
  );
}

/** 강의 진도: 마친 강 수 / 강 수(값만) */
export function LessonCount({
  ids,
  progress,
}: {
  ids: readonly string[];
  progress: LearnProgress;
}) {
  if (!ids.length) return null;
  const done = ids.filter((id) => progress.lessons[id]?.done).length;
  return (
    <span
      className="whitespace-nowrap text-white/50 text-xs"
      data-card-progress
    >
      {done}/{ids.length}
    </span>
  );
}

/** 강의 요약, 먼저 배우면 좋은 강의, 연습 칩 */
export function CourseExtras({ course }: { course: Course }) {
  const practice = practiceLinks(course, drillTitle);
  return (
    <div className="flex flex-col gap-2">
      <p className="break-keep text-white/60 text-xs">{course.summary}</p>
      {course.requires && course.requires.length > 0 && (
        <p
          data-course-requires={course.requires.join(" ")}
          className="break-keep text-[11px] text-amber-200/80"
        >
          먼저 배우면 좋아요:{" "}
          {course.requires.map((id, i) => {
            const c = courseById(id);
            const first = c?.lessons[0];
            return (
              <span key={id}>
                {i > 0 && ", "}
                {first ? (
                  <a
                    href={lessonHref(first.id)}
                    className="underline hover:text-amber-100"
                  >
                    {c ? courseLabel(c) : id}
                  </a>
                ) : (
                  id
                )}
              </span>
            );
          })}
        </p>
      )}
      {practice.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          data-course-practice={course.id}
        >
          <span className="text-white/60 text-xs">연습</span>
          {practice.map((p) => (
            <a
              key={p.href}
              href={p.href}
              data-practice={p.kind}
              className="rounded-full border border-white/15 px-2.5 py-1 text-xs hover:bg-white/10"
            >
              {p.title}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
