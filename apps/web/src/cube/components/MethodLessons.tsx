"use client";

// 해법 화면의 강 줄과 강의에 딸린 것(먼저 배우면 좋아요·연습). 예전 해법 배우기 아래 「강의」 목록(`LearnApp` 강의 카드)에
// 있던 것을 해법 화면으로 옮겼다(2026-11-29 사용자, docs/47 16-42)
import type { ReactNode } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KeepName } from "@/components/KeepName";
import { cn } from "@/lib/cn";
import { courseLabel } from "../learn/course-method";
import { beforeCourses, findLesson } from "../learn/courses";
import { practiceLinks } from "../learn/practice";
import type { LearnProgress } from "../learn/progress";
import type { Course, Lesson } from "../learn/types";
import { drillTitle, lessonHref } from "./LearnLinks";

/** 강 하나: 강의 안 차례(마쳤으면 ✓), 이름과 한 줄 요약, 해 보기 통과 수 */
export interface LessonRowLook {
  /** 번호 앞(해법 화면 시안: 걸음 끝 모습 작은 그림이나 같은 폭 빈칸) */
  lead?: ReactNode;
  /** 요약 아래(걸음의 공식 수·수·기록) */
  below?: ReactNode;
  /** 줄을 테두리 카드로 */
  card?: boolean;
}

export function LessonRow({
  id,
  progress,
  lead,
  below,
  card,
  no,
}: {
  id: string;
  progress: LearnProgress;
  /**
   * 번호 자리에 쓸 번호. 없으면(undefined) 그 강이 든 강의 안 차례, null이면 번호 없이 같은 크기의 빈 동그라미(해법
   * 화면에서 다른 강의에서 가져온 강, 마치면 같은 자리 ✓)
   */
  no?: number | null;
} & LessonRowLook) {
  const found = findLesson(id);
  if (!found) return null;
  const { course, lesson: l } = found;
  const i = course.lessons.findIndex((x) => x.id === id);
  const p = progress.lessons[id];
  // 쪽을 나중에 불러오는 강(ZBLL 강)은 자료에 적어 둔 해 보기 수
  const tries = l.tries ?? l.steps.filter((s) => s.kind === "try").length;
  return (
    <li>
      <a
        href={lessonHref(id)}
        data-lesson={id}
        className={cn(
          "flex items-center gap-2 px-2 py-1.5",
          card
            ? "rounded-xl border border-white/15 bg-white/[0.04] hover:border-white/30"
            : "rounded-lg hover:bg-white/10",
        )}
      >
        {lead}
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs",
            p?.done ? "bg-emerald-500 text-black" : "bg-white/10 text-white/70",
          )}
          data-lesson-no={no === null ? "" : (no ?? i + 1)}
        >
          {p?.done ? "✓" : no === null ? "" : (no ?? i + 1)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm" data-lesson-title>
            <KeepName text={l.title} />
          </span>
          <span className="break-keep text-[11px] text-white/50">
            <KeepJosa text={l.summary} />
          </span>
          {below}
        </span>
        {/* 오른쪽 진도 자리는 모든 강 줄에서 같은 폭(해 보기가 없는 강도 자리를 둔다) */}
        <span
          className="w-16 shrink-0 text-right text-[11px] text-white/50"
          data-lesson-tries
        >
          {tries > 0 ? `해보기 ${p?.passed.length ?? 0}/${tries}` : ""}
        </span>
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
      {/* 「0/10」만으로는 무엇을 세는지 몰랐다(2026-12-05 점검): 마친 강 / 강 수 */}
      {done}/{ids.length}강
    </span>
  );
}

/**
 * 「먼저 배우면 좋아요: ○○」 한 줄(강의마다 첫 강으로 가는 링크). 해법 화면 머리와, 깊은 주소로 바로 온 사람의 강 화면
 * 머리가 함께 쓴다. 빈 목록이면 그리지 않는다
 */
export function BeforeCourses({ courses }: { courses: readonly Course[] }) {
  const shown = courses.filter((c) => c.lessons[0]);
  return (
    <BeforeLinks
      attr={{ "data-course-requires": shown.map((c) => c.id).join(" ") }}
      links={shown.map((c) => ({
        key: c.id,
        lesson: (c.lessons[0] as Lesson).id,
        label: courseLabel(c),
      }))}
    />
  );
}

/**
 * 「먼저 배우면 좋아요: 「1LLL 소개」」 한 줄(강 하나가 먼저 볼 강, `Lesson.before`). 깊은 주소로 바로 온 사람의 강 화면 머리가
 * 강의 대신 이것을 보인다(docs/47 16-81). 빈 목록이면 그리지 않는다
 */
export function BeforeLessons({ lessons }: { lessons: readonly Lesson[] }) {
  return (
    <BeforeLinks
      attr={{ "data-lesson-before": lessons.map((l) => l.id).join(" ") }}
      links={lessons.map((l) => ({
        key: l.id,
        lesson: l.id,
        label: `「${l.title}」`,
      }))}
    />
  );
}

function BeforeLinks({
  attr,
  links,
}: {
  attr: Record<string, string>;
  links: { key: string; lesson: string; label: string }[];
}) {
  if (!links.length) return null;
  return (
    <p {...attr} className="break-keep text-[11px] text-amber-200/80">
      먼저 배우면 좋아요:{" "}
      {links.map((l, i) => (
        <span key={l.key}>
          {i > 0 && ", "}
          <a
            href={lessonHref(l.lesson)}
            className="inline-flex min-h-8 items-center underline hover:text-amber-100 max-sm:min-h-11"
          >
            <span>
              <KeepJosa text={l.label} />
            </span>
          </a>
        </span>
      ))}
    </p>
  );
}

/** 강의 요약, 먼저 배우면 좋은 강의, 연습 칩 */
export function CourseExtras({ course }: { course: Course }) {
  const practice = practiceLinks(course, drillTitle);
  return (
    <div className="flex flex-col gap-2">
      <p className="break-keep text-white/60 text-xs">
        <KeepJosa text={course.summary} />
      </p>
      <BeforeCourses courses={beforeCourses(course)} />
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
