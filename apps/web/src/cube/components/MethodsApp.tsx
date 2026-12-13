"use client";

import { type ReactNode, useEffect, useState } from "react";

import { setCurrentSize, sizeFor, useCurrentSize } from "../current-size";
import { courseLabel, courseMethod } from "../learn/course-method";
import {
  courseById,
  courseSizes,
  isBasicsCourse,
  METHOD_COURSES,
} from "../learn/courses";
import {
  COURSE_CARD_BEFORE,
  courseCardsFor,
  courseOwner,
  lessonNumber,
  methodLessons,
} from "../learn/method-lessons";
import { type LearnProgress, loadLearn } from "../learn/progress";
import {
  MAP_METHODS,
  type MapMethod,
  type MapMethodId,
  methodSize,
} from "../learn/solve-map";
import type { Course } from "../learn/types";
import {
  BASICS_ICON,
  BASICS_TITLE,
  METHODS_HREF,
  METHODS_TITLE,
} from "../nav/learn-names";
import { methodPath, oldMethodTarget } from "../nav/learn-paths";
import { setCurrentKind, useKindFor } from "../picture/kind";
import { KindPicker } from "./KindPicker";
import { findLesson } from "./LearnApp";
import { lessonHref } from "./LearnLinks";
import {
  CourseExtras,
  LessonCount,
  LessonList,
  LessonRow,
} from "./MethodLessons";
import { SizePicker } from "./SizePicker";
import {
  MapScreen,
  MethodCards,
  mapSizeFor,
  patchQuery,
  useMethodCtx,
} from "./SolveMapApp";
import { MethodScreen } from "./SolveMapCards";
import "@/cube/components/cube-fx.css";

/**
 * 해법 배우기(`/cube/methods`, docs/47 16-2·16-26·16-27·16-30·16-42): 첫 모습은 그 크기의 해법 카드(초보자 → 고급, 지도
 * 자료가 없는 강의는 띠 없는 카드). 강의 목록은 따로 두지 않는다. 「전체 보기」(`?view=map`)는 해법 지도, 카드를 누르면
 * 해법 화면(`/cube/methods/<해법>`, 걸음 줄마다 그 아래 그 걸음을 배우는 강, docs/47 16-77). 카드가 없는 강의는 강의
 * 화면(`?m=<과정 id>`). 옛 주소 `?method=<해법>`과 주인 해법이 있는 `?m=<과정 id>`는 해법 화면 주소로 넘긴다.
 * `method`가 있으면 그 해법 화면 페이지이고, `children`(미리 그린 머리·단계 글)은 진도를 읽기 전까지 보인다.
 */
export function MethodsApp({
  method: fixed,
  children,
}: {
  method?: MapMethodId;
  children?: ReactNode;
} = {}) {
  const [progress, setProgress] = useState<LearnProgress | null>(null);
  const [query, setQuery] = useState<{
    picked: string | null;
    view: "map" | null;
    /** 해법 화면에서 돌아올 때 보일 크기(`?n=`, 지금 크기는 바꾸지 않는다) */
    n: number | null;
  } | null>(null);
  useEffect(() => {
    const read = () => {
      const q = new URLSearchParams(window.location.search);
      const n = Number(q.get("n"));
      setQuery({
        picked: q.get("m"),
        view: q.get("view") === "map" ? "map" : null,
        n: COURSE_SIZES.includes(n) ? n : null,
      });
    };
    if (!fixed) {
      const to = oldMethodTarget(
        window.location.search,
        (id) => MAP_METHODS.some((m) => m.id === id),
        (course) => courseOwner(course)?.id,
        window.location.hash,
      );
      if (to) {
        window.location.replace(to);
        return;
      }
    }
    read();
    setProgress(loadLearn());
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [fixed]);
  const ready = progress && query;
  return (
    <div data-game="cube" className="min-h-dvh bg-neutral-900 text-white">
      <main
        className="mx-auto flex max-w-4xl flex-col gap-4 break-keep px-4 py-4"
        data-cube-learn="list"
        data-cube-methods={ready ? "" : undefined}
      >
        {!ready && children}
        {ready && (
          <MethodsHome
            progress={progress}
            picked={fixed ? null : query.picked}
            view={fixed ? null : query.view}
            shownSize={fixed ? null : query.n}
            method={fixed ?? null}
            go={(patch) => {
              // 해법 화면은 주소가 따로라 페이지를 옮긴다(해법 고르기 → 그 해법 화면, 해법 화면 「← 해법 목록」 → 해법
              // 배우기의 그 해법 크기 탭, `?n=`)
              if ("method" in patch) {
                const back = MAP_METHODS.find((m) => m.id === fixed);
                window.location.assign(
                  patch.method
                    ? methodPath(patch.method)
                    : back
                      ? `${METHODS_HREF}?n=${methodSize(back)}`
                      : METHODS_HREF,
                );
                return;
              }
              patchQuery(patch, "push");
              setQuery(
                (q) =>
                  q && {
                    ...q,
                    ...("view" in patch
                      ? { view: patch.view === "map" ? "map" : null }
                      : {}),
                    ...("m" in patch ? { picked: patch.m ?? null } : {}),
                  },
              );
              window.scrollTo({ top: 0 });
            }}
          />
        )}
      </main>
    </div>
  );
}

/** 해법 배우기에서 고를 수 있는 크기(과정이 있는 크기) */
const COURSE_SIZES = [3, 2, 4, 5, 6, 7].filter((size) =>
  METHOD_COURSES.some((c) => courseSizes(c).includes(size)),
);

/** 크기 탭의 카드 수(기본으로 보이는 해법 카드 + 지도 자료가 없는 강의 카드) */
const cardCount = (n: number) =>
  MAP_METHODS.filter((m) => !m.extra && methodSize(m) === n).length +
  courseCardsFor(n).length;

function MethodsHome({
  progress,
  picked,
  view,
  shownSize,
  method,
  go,
}: {
  progress: LearnProgress;
  picked: string | null;
  view: "map" | null;
  shownSize: number | null;
  method: MapMethodId | null;
  go: (patch: Record<string, string | null>) => void;
}) {
  // 이어서 하기는 해법 과정 단원만(기초 단원은 큐브의 기초 페이지에 있다)
  const found = progress.last ? findLesson(progress.last) : null;
  const last = found && !isBasicsCourse(found.course) ? found : null;
  const pickedCourse = picked ? courseById(picked) : undefined;
  // `?m=<강의>`(예전 강의 목록 주소): 주인 해법 카드가 있으면 그 해법 화면(주소는 `MethodsApp`이 넘긴다), 없으면 강의
  // 화면(docs/47 16-42·16-77)
  const pickedOwner = pickedCourse ? courseOwner(pickedCourse.id) : undefined;
  // 보이는 크기: 지금 크기(이 화면에 없으면 3×3, docs/47 16-28). `?m=`로 연 강의와 해법 화면에서 돌아온 `?n=`은 그
  // 크기를 보이되 지금 크기는 그대로 둔다(보기). 크기 단추를 누르면 지금 크기도 바뀐다
  const current = useCurrentSize();
  // 두 크기에 보이는 과정(6×6·7×7 축소법)은 지금 크기가 그 가운데 하나면 지금 크기 그대로
  const [viewing, setViewing] = useState<number | null>(() =>
    pickedCourse && !courseSizes(pickedCourse).includes(current)
      ? pickedCourse.size
      : shownSize !== null && shownSize !== current
        ? shownSize
        : null,
  );
  const size = viewing ?? sizeFor(COURSE_SIZES, current);
  const kind = useKindFor(size);
  const pickSize = (s: number) => {
    setViewing(null);
    setCurrentSize(s);
    patchQuery({ n: null });
  };
  const mapN = mapSizeFor(size);

  if (view === "map")
    return (
      <MapScreen
        size={mapN ?? 3}
        progress={progress}
        onSize={pickSize}
        onBack={() =>
          go({ view: null, sel: null, from: null, x: null, more: null })
        }
      />
    );
  const open = method ? MAP_METHODS.find((m) => m.id === method) : pickedOwner;
  if (open)
    return (
      <OpenMethod
        m={open}
        progress={progress}
        onBack={() => go({ method: null, m: null, x: null })}
      />
    );
  if (pickedCourse)
    return (
      <CourseScreen
        course={pickedCourse}
        progress={progress}
        onBack={() => go({ m: null })}
      />
    );
  const card = (c: Course) => (
    <CourseCard
      key={c.id}
      course={c}
      progress={progress}
      onOpen={() => go({ m: c.id })}
    />
  );
  const cardsHere = courseCardsFor(size);
  // 해법 카드 사이에 서는 강의 카드(3×3 십자와 F2L은 2단계 OLL·PLL 앞)는 그 자리에, 나머지는 해법 카드 다음에
  const courseCards = (
    mapN ? cardsHere.filter((c) => !COURSE_CARD_BEFORE[c.id]) : cardsHere
  ).map(card);
  const cardsBefore = (m: MapMethod) =>
    cardsHere.filter((c) => COURSE_CARD_BEFORE[c.id] === m.id).map(card);

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <a href="/cube" className="text-sm text-white/70 hover:text-white">
          ← 큐브
        </a>
        <h1 className="font-bold text-lg">{METHODS_TITLE}</h1>
        <a
          href="/cube/train"
          className="ml-auto rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15"
        >
          공식 연습
        </a>
        <a
          href="/cube/algs"
          className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15"
        >
          내 공식
        </a>
      </header>
      {last && (
        <a
          href={lessonHref(last.lesson.id)}
          className="self-start rounded-xl bg-sky-500 px-4 py-2 font-semibold text-black text-sm"
        >
          이어서 하기: {courseLabel(last.course)} · {last.lesson.title}
        </a>
      )}
      {/* 배우기 전에 볼 것(처음 온 사람의 길이 여기서도 이어지게, 2026-11-05 점검) */}
      <p
        className="flex flex-wrap gap-2 text-white/70 text-xs"
        data-learn-before
      >
        <a
          href="/cube/intro"
          className="rounded-full border border-white/15 px-2.5 py-1 hover:bg-white/10"
        >
          👋 사이트 쓰는 법
        </a>
        <a
          href="/cube/basics"
          data-learn-basics
          className="rounded-full border border-white/15 px-2.5 py-1 hover:bg-white/10"
        >
          {BASICS_ICON} {BASICS_TITLE}
        </a>
      </p>
      {/* 크기 옆 종류(docs/47 16-62): 3×3에서 그림을 고르면 지도·카드에 「센터 방향」 걸음이 붙는다 */}
      <div className="flex flex-wrap items-center gap-1.5 self-start">
        <SizePicker
          attr="data-course-sizes"
          optionAttr="data-size-tab"
          sizes={COURSE_SIZES}
          value={size}
          onPick={pickSize}
          badge={cardCount}
        />
        <KindPicker n={size} value={kind} onPick={setCurrentKind} />
      </div>
      {/* 강의 목록은 따로 두지 않는다: 강의마다 해법 카드가 하나씩이고(지도 자료가 없는 강의는 띠 없는 카드), 강은
          해법 화면에서 단계 줄 아래(2026-11-29 사용자, docs/47 16-42) */}
      {/* 어느 해법부터 할지(2026-12-05 처음 온 사람 점검: 처음 맞추기·신광사·공식 하나가 나란히 있어 고를 수 없었다).
          아직 한 강도 열지 않은 사람에게 3×3에서만 */}
      {size === 3 && Object.keys(progress.lessons).length === 0 && (
        <p className="break-keep text-sm text-white/80" data-learn-start>
          큐브를 처음 맞춰 본다면{" "}
          <a
            href={methodPath("beginner")}
            onClick={(ev) => {
              ev.preventDefault();
              go({ method: "beginner" });
            }}
            className="font-semibold text-sky-300 underline underline-offset-2"
          >
            처음 맞추기
          </a>
          부터 해요.
        </p>
      )}
      <div data-course-size={size} className="cube-rise flex flex-col gap-3">
        {mapN ? (
          <MethodCards
            key={mapN}
            n={mapN}
            progress={progress}
            onOpen={(m) => go({ method: m.id })}
            onMap={() => go({ view: "map" })}
            aside={(m) => (
              <LessonCount ids={methodLessons(m).own} progress={progress} />
            )}
            more={courseCards.length > 0 ? courseCards : null}
            before={cardsBefore}
          />
        ) : (
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">해법</h2>
            {courseCards}
          </section>
        )}
      </div>
    </>
  );
}

const CARD =
  "flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-neutral-800/70 p-3 text-left hover:border-white/30";

/** 지도 자료가 없는 강의의 카드: 띠 없이 해법 이름과 진도만(해법 카드와 같은 꼴) */
function CourseCard({
  course,
  progress,
  onOpen,
}: {
  course: Course;
  progress: LearnProgress;
  onOpen: () => void;
}) {
  return (
    <a
      href={`?m=${course.id}`}
      onClick={(ev) => {
        ev.preventDefault();
        onOpen();
      }}
      className={CARD}
      data-card-course={course.id}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="break-keep font-semibold text-lg">
          {courseMethod(course)?.title ?? course.title}
        </span>
        <LessonCount
          ids={course.lessons.map((l) => l.id)}
          progress={progress}
        />
      </span>
    </a>
  );
}

/** 강의 화면(지도 자료가 없는 강의): 머리, 먼저 배우면 좋아요·연습, 강 차례 */
function CourseScreen({
  course,
  progress,
  onBack,
}: {
  course: Course;
  progress: LearnProgress;
  onBack: () => void;
}) {
  const ids = course.lessons.map((l) => l.id);
  return (
    <section
      className="flex min-w-0 flex-col gap-3"
      data-course-screen={course.id}
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-white/20 px-2.5 py-1 text-sm max-sm:min-h-11"
          data-method-back
        >
          ← 해법 목록
        </button>
        <h2 className="flex-none break-keep font-semibold text-lg sm:text-xl">
          {courseMethod(course)?.title ?? course.title}
        </h2>
        <LessonCount ids={ids} progress={progress} />
      </div>
      <CourseExtras course={course} />
      <LessonList ids={ids} progress={progress} data-lessons-front="" />
    </section>
  );
}

/** 해법 화면: 걸음 줄마다 그 아래 그 걸음을 배우는 강, 앞뒤에 해법 전체 강(docs/47 16-42) */
function OpenMethod({
  m,
  progress,
  onBack,
}: {
  m: MapMethod;
  progress: LearnProgress;
  onBack: () => void;
}) {
  const ctx = useMethodCtx(m, progress);
  const layout = methodLessons(m);
  // 강의에 딸린 것(먼저 배우면 좋아요·연습)은 강의의 주인 해법 화면에(오르테가 같은 다른 해법은 그 강의 강 하나만 쓴다)
  const course =
    m.course && courseOwner(m.course) === m ? courseById(m.course) : undefined;
  return (
    <MethodScreen
      m={m}
      ctx={ctx}
      onBack={onBack}
      layout={layout}
      head={course ? <CourseExtras course={course} /> : null}
      aside={<LessonCount ids={layout.own} progress={progress} />}
      lessonRow={(id, look) => (
        <LessonRow
          key={id}
          id={id}
          progress={progress}
          no={lessonNumber(m, id) ?? null}
          {...look}
        />
      )}
    />
  );
}
