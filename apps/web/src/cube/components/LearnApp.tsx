"use client";

import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KeepName } from "@/components/KeepName";
import { cn } from "@/lib/cn";
import {
  backViewText,
  lessonBackView,
  MIRROR_VIEW_MIN_WIDTH,
} from "../back-view";
import { withFlowPick } from "../learn/beginner-cases";
import { courseMethod } from "../learn/course-method";
import {
  basicsLessonNo,
  basicsNext,
  basicsTabOf,
  beforeCourses,
  beforeLessons,
  findLesson as findCourseLesson,
  isBasicsCourse,
  nextLesson,
} from "../learn/courses";
import { focusMarks, focusMoves } from "../learn/focus";
import {
  demoBodyParts,
  demoOffersTurn,
  stepIsActive,
  stepPicture,
} from "../learn/interact";
import { maskFor } from "../learn/judge";
import { lessonNo } from "../learn/method-lessons";
import { knowsNotation } from "../learn/notation-taught";
import {
  LESSON_RENAMES,
  type LearnProgress,
  loadLearn,
  markLessonDone,
  markLessonOpened,
  markStepActed,
  markStepSeen,
  markTryPassed,
  resumeStep,
} from "../learn/progress";
import { lessonStepStart as stepStart } from "../learn/step-start";
import type { BesideCube, Course, Lesson, LessonStep } from "../learn/types";
import { BASICS_SIZES } from "../nav/basics";
import {
  BASICS_HREF,
  BASICS_TITLE,
  METHODS_HREF,
  METHODS_TITLE,
} from "../nav/learn-names";
import { methodPath, oldLessonTarget } from "../nav/learn-paths";
import { PictureMarkContext } from "../picture/context";
import { PICTURE_MARK } from "../picture/current-mark";
import { type BackView, type CubeSettings, useCubeSettings } from "../settings";
import { howText, touchText } from "../touch-text";
import { AlgChunks } from "./AlgChunks";
import { DemoCube } from "./DemoCube";
import { FaceNamesContext } from "./face-names";
import {
  CourseNext,
  drillHref,
  drillLabel,
  LessonSheet,
  lessonHref,
} from "./LearnLinks";
import {
  FindPanel,
  LookPanel,
  PlayPanel,
  QuizPanel,
  TurnPanel,
  WelcomePanel,
} from "./LessonActs";
import { LessonPages } from "./LessonPages";
import { BeforeCourses, BeforeLessons } from "./MethodLessons";
import { MoveText } from "./MoveChip";
import { BuildPanel, PartsPanel } from "./PieceStage";
import { useNoKeyboard } from "./PracticeCube";
import { RealCubeSetup } from "./RealCubeSetup";
import { StageHeader, StageMapDemo, StageStrip } from "./StageStrip";
import { StillCube } from "./StillCube";
import { TryPanel } from "./TryPanel";
import "@/cube/components/cube-fx.css";

/**
 * 배우기 강(`/cube/learn/<id>`, docs/47 8-1·16-77): 설명 → 시연 → 직접 해보기. 과정 목록은 해법 배우기(`MethodsApp.tsx`, `/cube/methods`)로,
 * 기초 강 목록은 큐브의 기초(`BasicsApp`, `/cube/basics`)로 옮겼다.
 * 강마다 정적 페이지가 하나씩이고(`app/cube/learn/[lesson]`), 옛 주소 `?lesson=<id>`는 `OldLessonRedirect`가 넘긴다.
 * 진도는 이 기기에 남고, 다음 강을 잠그지는 않지만 차례를 보여 준다.
 */

export function findLesson(
  id: string,
): { course: Course; lesson: Lesson } | null {
  // 새로 짠 강의 옛 id(옛 주소 `?lesson=<옛 id>`, 진도의 마지막 강)도 새 강으로 연다
  return findCourseLesson(LESSON_RENAMES[id] ?? id);
}

/**
 * 강 화면. `children`은 미리 그린 HTML에 실리는 강 머리·첫 쪽 글(검색·스크립트 전 화면, `LessonIntro`)이고, 이 기기 진도를
 * 읽은 뒤(마지막으로 본 쪽부터 연다) 강 화면으로 바뀐다
 */
export function LearnApp({
  lessonId,
  children,
}: {
  lessonId: string;
  children?: ReactNode;
}) {
  // null: 진도를 아직 안 읽음(미리 그린 HTML과 첫 그리기를 맞춘다)
  const [progress, setProgress] = useState<LearnProgress | null>(null);

  useEffect(() => {
    setProgress(loadLearn());
  }, []);

  const found = findLesson(lessonId);
  const ready = found && progress;
  return (
    <div data-game="cube" className="min-h-dvh bg-neutral-900 text-white">
      <main
        className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-4"
        data-cube-learn={ready ? found.lesson.id : "loading"}
      >
        {ready ? (
          // 그림 큐브 강(docs/55)은 강 안의 큐브를 모두 센터 블럭에 무늬를 그린 그림 큐브로
          <PictureMarkContext.Provider
            value={found.lesson.picture ? PICTURE_MARK : null}
          >
            <LoadedLesson
              key={found.lesson.id}
              course={found.course}
              lesson={found.lesson}
              progress={progress}
              setProgress={setProgress}
            />
          </PictureMarkContext.Provider>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

/**
 * 옛 강 주소(`/cube/learn?lesson=<id>`)가 그리는 것(docs/47 16-77): 새 강 주소로 바꾼다(뒤로 가기에 옛 주소가 남지
 * 않게 `location.replace`). 강이 없거나 `lesson`이 없으면 해법 배우기로(docs/47 16-6)
 */
export function OldLessonRedirect() {
  useEffect(() => {
    window.location.replace(
      oldLessonTarget(
        window.location.search,
        (id) => findLesson(id)?.lesson.id ?? null,
        window.location.hash,
      ),
    );
  }, []);
  return (
    <main
      data-game="cube"
      data-cube-redirect="lesson"
      className="min-h-dvh bg-neutral-900"
    />
  );
}

/** 쪽을 나중에 불러오는 강(ZBLL 강, `Lesson.load`, docs/47 16-68)은 쪽을 받은 뒤에 그린다 */
function LoadedLesson(props: {
  course: Course;
  lesson: Lesson;
  progress: LearnProgress;
  setProgress: (p: LearnProgress) => void;
}) {
  const { lesson } = props;
  const [steps, setSteps] = useState<LessonStep[] | null>(() =>
    lesson.load && lesson.steps.length === 0 ? null : lesson.steps,
  );
  useEffect(() => {
    if (steps || !lesson.load) return;
    let live = true;
    void lesson.load().then((s) => live && setSteps(s));
    return () => {
      live = false;
    };
  }, [lesson, steps]);
  if (!steps) return <p className="text-white/60" data-lesson-loading />;
  return (
    <LessonView
      {...props}
      lesson={steps === lesson.steps ? lesson : { ...lesson, steps }}
    />
  );
}

function LessonView({
  course,
  lesson,
  progress,
  setProgress,
}: {
  course: Course;
  lesson: Lesson;
  progress: LearnProgress;
  setProgress: (p: LearnProgress) => void;
}) {
  const settings = useCubeSettings();
  // 강 안의 모든 큐브는 해 보기 큐브와 같은 거울 보기(docs/47 16-37)
  const backView = lessonBackView(settings);
  // 설정이 거울이어도 좁은 휴대폰(320px)과 3D를 못 그리는 기기에는 거울 판이 없다. 거울을 말하는 글은 실제로 보이는 것을 따르고,
  // 큐브가 알리기 전에는 거울을 말하지 않는다
  const [fits, setFits] = useState(false);
  const shownBack = fits ? backView : "off";
  const noKeyboard = useNoKeyboard();
  // 나갔다 들어오면 마지막으로 본 단계로 연다(진도는 단원을 그리기 전에 읽혀 있다)
  const [at, setAt] = useState(() =>
    resumeStep(progress, lesson.id, lesson.steps.length),
  );
  const [masked, setMasked] = useState(true);
  // 관계도 시연 쪽에서 고른 마디: 그 모양에서 공식을 한 번 치는 시연으로 바꾼다(beginner-cases.ts withFlowPick)
  const [flowPick, setFlowPick] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 쪽을 옮기면 고른 마디를 지운다
  useEffect(() => {
    setFlowPick(null);
  }, [lesson.id, at]);
  const baseStep = lesson.steps[at] ?? lesson.steps[0];
  const step = useMemo(
    () => baseStep && withFlowPick(baseStep, flowPick),
    [baseStep, flowPick],
  );
  // id로 찾는다(쪽을 나중에 불러온 강은 쪽을 붙인 새 객체로 넘어온다)
  // 강 번호는 해법 화면 강 줄과 같은 번호(learn/method-lessons.ts lessonNo), 해법이 아닌 강의(기초)는 강의 안 차례
  const basics = isBasicsCourse(course);
  // 기초 강을 연 크기 탭(주소 `?n=`, 표기 읽기처럼 여러 탭에 보이는 강): 강 번호·돌아가기·다음 강이 따른다
  const [tabFromUrl, setTabFromUrl] = useState<number | null>(null);
  useEffect(() => {
    try {
      const n = Number(new URLSearchParams(window.location.search).get("n"));
      setTabFromUrl((BASICS_SIZES as readonly number[]).includes(n) ? n : null);
    } catch {
      setTabFromUrl(null);
    }
  }, []);
  const tab = basics ? basicsTabOf(course, lesson.id, tabFromUrl) : 0;
  const no = basics ? basicsLessonNo(lesson.id, tab) : lessonNo(lesson.id);
  const lessonIndex =
    no !== undefined && no > 0
      ? no - 1
      : course.lessons.findIndex((l) => l.id === lesson.id);
  // 기초 단원의 마지막은 초보자 과정 첫 단원으로 이어진다(docs/47 16-27)
  const next = basics
    ? basicsNext(course, lesson.id, tab)
    : nextLesson(course, lesson.id);
  const passed = progress.lessons[lesson.id]?.passed ?? [];

  // biome-ignore lint/correctness/useExhaustiveDependencies: 단원을 열 때 한 번
  useEffect(() => {
    setProgress(markLessonOpened(lesson.id));
  }, [lesson.id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계를 옮길 때마다 남긴다
  useEffect(() => {
    setProgress(markStepSeen(lesson.id, at));
  }, [lesson.id, at]);

  // 해낸 상호작용 단계(해 보기는 `passed`, 나머지는 `acted`. 둘 다 진도에 남아 다시 열어도 초록)
  const acted = progress.lessons[lesson.id]?.acted ?? [];
  // 시연 단계는 한 번에 하나만: 「보기」(재생·한 수씩) → 「해 보기」(그 공식을 쳐 보기)
  const [demoTurn, setDemoTurn] = useState(false);
  // 재생을 끝까지 봤나(「이제 해 보세요」로 넘긴다)
  const [demoSeen, setDemoSeen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계를 옮길 때마다 처음(보기)으로
  useEffect(() => {
    setDemoTurn(false);
    setDemoSeen(false);
  }, [at]);

  // 시연·해보기가 아닌 단계는 단원이 노리는 조각이 보이게 그림을 고른다(stepPicture)
  const picture = useMemo(
    () =>
      step &&
      step.kind !== "demo" &&
      step.kind !== "try" &&
      step.kind !== "play" &&
      step.kind !== "welcome" &&
      step.kind !== "parts" &&
      step.kind !== "build"
        ? stepPicture(lesson, at)
        : { setup: step?.setup, mask: step?.mask },
    [lesson, at, step],
  );
  const start = useMemo(
    () => (step ? stepStart(lesson, step, 1) : null),
    [lesson, step],
  );
  // 쥐는 기준 조각의 노란 고리(쪽 자료 `focus`, learn/focus.ts)
  const focus = useMemo(
    () => (start && step ? focusMarks(lesson.size, start, step.focus) : null),
    [lesson.size, start, step],
  );
  // 넣을 자리 고리는 층을 돌려도 자리에 남게 수마다 다시 정한다(learn/focus.ts 「@」)
  const focusAt = useMemo(
    () =>
      start && step && focusMoves(step.focus)
        ? (s: PuzzleState) => focusMarks(lesson.size, start, step.focus, s)
        : undefined,
    [lesson.size, start, step],
  );
  // 쥐는 법 차례의 첫째: 맞출 조각(쪽 자료 `pick`, 시연만)
  const pick = useMemo(
    () =>
      start && step?.pick ? focusMarks(lesson.size, start, step.pick) : null,
    [lesson.size, start, step],
  );
  const mask = useMemo(
    () => (masked ? maskFor(lesson.size, picture.mask) : null),
    [masked, lesson.size, picture.mask],
  );
  if (!step || !start) return null;
  const isLast = at === lesson.steps.length - 1;
  // 단원 마지막 해 보기(「혼자 해 보기 남음」 꼬리표)
  const lastTry = lesson.steps.findLastIndex((s) => s.kind === "try");
  // 마지막 해 보기를 아직 안 했으면 「다음 단원」을 강조색으로 두지 않는다(2026-11-05 점검)
  const tryLeft = lastTry >= 0 && !passed.includes(lastTry);
  const hasMask = picture.mask !== undefined && picture.mask !== "all";
  const done =
    !stepIsActive(step) ||
    acted.includes(at) ||
    (step.kind === "try" && passed.includes(at));
  const markActed = () => {
    if (!acted.includes(at)) setProgress(markStepActed(lesson.id, at));
  };

  return (
    <>
      <header className="flex flex-col gap-1">
        <LessonCrumbs course={course} basics={basics} tab={tab} />
        {/* 깊은 주소로 바로 온 사람에게 먼저 볼 강의로 가는 길(아직 한 강도 열지 않은 강의만, 2026-12-05 점검).
            강 하나가 먼저 볼 강을 정했으면 강의 대신 그 강(아직 열지 않은 것만, docs/47 16-81) */}
        {lesson.before ? (
          <BeforeLessons
            lessons={beforeLessons(lesson).filter(
              (l) => !progress.lessons[l.id],
            )}
          />
        ) : (
          <BeforeCourses
            courses={beforeCourses(course).filter(
              (c) => !c.lessons.some((l) => progress.lessons[l.id]),
            )}
          />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="break-keep font-bold text-lg" data-lesson-title>
            {lessonIndex + 1}강 <KeepName text={lesson.title} />
          </h1>
          {hasMask && (
            <fieldset
              aria-label="가리기"
              className="ml-auto flex rounded-lg bg-white/10 p-0.5 text-sm"
            >
              {(
                [
                  [true, "가리기"],
                  [false, "보통"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={masked === v}
                  onClick={(e) => {
                    setMasked(v);
                    e.currentTarget.blur();
                  }}
                  className={cn(
                    "rounded-md px-3 py-1 max-sm:min-h-11",
                    masked === v && "bg-white/20 font-semibold",
                  )}
                >
                  {label}
                </button>
              ))}
            </fieldset>
          )}
        </div>
      </header>

      <StageHeader course={course} lessonId={lesson.id} progress={progress} />

      <LessonPages
        steps={lesson.steps}
        at={at}
        isDone={(i) =>
          (lesson.steps[i]?.kind === "try" && passed.includes(i)) ||
          acted.includes(i)
        }
        onPick={setAt}
      />

      {/* 표기를 배우기 전 강은 큐브 아래 단추를 면 이름으로(face-names.ts) */}
      <FaceNamesContext.Provider value={!knowsNotation(lesson.id)}>
        <section
          className="flex flex-col gap-3"
          data-step={at}
          data-step-kind={step.kind}
        >
          {/* 줄바꿈(\n)은 문단 나눔: 문단마다 따로 두고 사이를 띄운다(경우를 하나씩 줄로 늘어놓는 쪽도, PLL 가르기 lessons-cfop-pll.ts) */}
          <div
            className="flex flex-col gap-3 break-keep text-base leading-relaxed"
            data-step-body
          >
            {step.body.split("\n").map((para, pi) => (
              <p
                // biome-ignore lint/suspicious/noArrayIndexKey: 문단 차례가 곧 열쇠다
                key={pi}
                data-step-para
              >
                {/* 글로 읽을 때(화면 시험의 글 비교) 문단 사이가 붙지 않게 줄바꿈을 남긴다(화면에는 보이지 않는다) */}
                {pi > 0 && "\n"}
                {step.kind === "demo" ? (
                  // 시연: 「보기」에서는 치라는 말을 흐리게, 키캡은 「해 보기」에서만
                  demoBodyParts(para).map((part, i) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: 문장 차례가 곧 열쇠다
                      key={i}
                      data-body-doing={part.doing ? "" : undefined}
                      className={cn(part.doing && !demoTurn && "text-white/40")}
                    >
                      <MoveText
                        text={touchText(part.text, noKeyboard)}
                        n={lesson.size}
                        letters={lesson.id.startsWith("bld")}
                        keys={demoTurn}
                      />
                    </span>
                  ))
                ) : (
                  <MoveText
                    text={touchText(backViewText(para, shownBack), noKeyboard)}
                    n={lesson.size}
                    letters={lesson.id.startsWith("bld")}
                  />
                )}
              </p>
            ))}
            {step.how && (
              <p data-step-para data-step-how>
                {"\n"}
                <KeepJosa text={howText(step.how, noKeyboard)} />
              </p>
            )}
          </div>
          {step.table && (
            <table
              className="w-full border-collapse break-keep text-sm"
              data-step-table
            >
              <thead>
                <tr>
                  {step.table.head.map((h) => (
                    <th
                      key={h}
                      className="border-white/20 border-b px-2 py-1 text-left font-semibold text-white/80"
                    >
                      <KeepJosa text={h} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {step.table.rows.map((r) => (
                  <tr key={r.join("|")} data-step-table-row>
                    {r.map((cell, j) => (
                      <td
                        // biome-ignore lint/suspicious/noArrayIndexKey: 칸 차례가 곧 열쇠다
                        key={j}
                        className="border-white/10 border-b px-2 py-1"
                      >
                        <KeepJosa text={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {step.chunks && (step.kind === "demo" || step.kind === "turn") && (
            <AlgChunks
              chunks={step.chunks}
              n={lesson.size}
              keys={step.kind === "turn" || demoTurn}
            />
          )}
          {step.sheet && (
            <LessonSheet
              name={step.sheet}
              colors={settings.colors}
              flowPick={flowPick}
              {...(step.kind === "demo" ? { onFlowPick: setFlowPick } : {})}
              mirror={backView === "mirror"}
            />
          )}
          {step.beside && (
            <Beside
              key={`${lesson.id}-${at}-beside`}
              beside={step.beside}
              masked={masked}
              settings={settings}
              backView={backView}
            />
          )}
          {step.kind === "text" && (
            <StillCube
              n={lesson.size}
              state={start}
              mask={mask}
              settings={settings}
              backView={backView}
              onMirrorFits={setFits}
            />
          )}
          {lesson.stageMap && !step.stageMap && (
            <StageStrip course={course} settings={settings} />
          )}
          {step.kind === "demo" && step.stageMap && (
            <StageMapDemo
              key={`${lesson.id}-${at}-map`}
              course={course}
              settings={settings}
              onWatched={markActed}
            />
          )}
          {step.kind === "demo" && step.alg && !step.stageMap && (
            <DemoPhases
              offersTurn={demoOffersTurn(lesson, at)}
              turning={demoTurn}
              seen={demoSeen}
              onTurning={setDemoTurn}
            />
          )}
          {step.kind === "demo" &&
            step.alg &&
            !step.stageMap &&
            (demoTurn ? (
              <TurnPanel
                key={`${lesson.id}-${at}-turn`}
                n={lesson.size}
                start={start}
                marks={focus}
                marksAt={focusAt}
                alg={step.alg}
                mask={mask}
                settings={settings}
                passedText={step.passedText}
                onPassed={markActed}
              />
            ) : (
              <DemoCube
                key={`${lesson.id}-${at}-demo-${flowPick ?? ""}`}
                n={lesson.size}
                start={start}
                marks={focus}
                marksAt={focusAt}
                pick={pick}
                alg={step.alg}
                mask={mask}
                settings={settings}
                arrowKeys
                showKeys={false}
                backView={backView}
                onEnd={() => {
                  setDemoSeen(true);
                  // 끝까지 본 시연도 단계 표시를 초록으로
                  markActed();
                }}
              />
            ))}
          {step.kind === "turn" && step.alg && (
            <TurnPanel
              key={`${lesson.id}-${at}`}
              n={lesson.size}
              start={start}
              alg={step.alg}
              mask={mask}
              marks={focus}
              marksAt={focusAt}
              settings={settings}
              passedText={step.passedText}
              onPassed={markActed}
            />
          )}
          {step.kind === "find" && (
            <FindPanel
              key={`${lesson.id}-${at}`}
              lesson={lesson}
              step={step}
              start={start}
              mask={mask}
              settings={settings}
              onPassed={markActed}
              backView={backView}
              onMirrorFits={setFits}
              // 이미 마친 찾기 쪽은 다 찾은 모습으로 연다(처음 열 때만 읽는다)
              done={acted.includes(at)}
            />
          )}
          {step.kind === "quiz" && (
            <QuizPanel
              key={`${lesson.id}-${at}`}
              lesson={lesson}
              step={step}
              start={start}
              mask={mask}
              settings={settings}
              onPassed={markActed}
              backView={backView}
            />
          )}
          {step.kind === "welcome" && (
            <WelcomePanel
              onStart={() => {
                markActed();
                setAt((i) => Math.min(i + 1, lesson.steps.length - 1));
              }}
            />
          )}
          {step.kind === "parts" && (
            <PartsPanel
              key={`${lesson.id}-${at}`}
              settings={settings}
              onPassed={markActed}
            />
          )}
          {step.kind === "build" && (
            <BuildPanel
              key={`${lesson.id}-${at}`}
              settings={settings}
              onPassed={markActed}
            />
          )}
          {step.kind === "play" && (
            <PlayPanel
              key={`${lesson.id}-${at}`}
              lesson={lesson}
              step={step}
              start={start}
              settings={settings}
              onPassed={markActed}
            />
          )}
          {step.kind === "look" && (
            <LookPanel
              key={`${lesson.id}-${at}`}
              lesson={lesson}
              step={step}
              start={start}
              mask={mask}
              marks={focus}
              settings={settings}
              onPassed={markActed}
            />
          )}
          {step.kind === "try" && (
            <TryPanel
              key={`${lesson.id}-${at}`}
              lesson={lesson}
              step={step}
              masked={masked}
              settings={settings}
              onPassed={() => setProgress(markTryPassed(lesson.id, at))}
            />
          )}
          {/* 실물 큐브로 따라 하는 사람의 길(접어 둔다, RealCubeSetup.tsx) */}
          <RealCubeSetup
            key={`${lesson.id}-${at}-real`}
            lesson={lesson}
            step={step}
          />
        </section>
      </FaceNamesContext.Provider>

      {/* 휴대폰에서는 쪽을 넘기는 줄을 화면 아래에 붙인다(마지막 쪽 빼고): 큐브 아래 단추까지 내려야 「다음」이 보였고,
          큐브 위에서는 밀어도 화면이 넘어가지 않는다(2026-12-05 처음 온 사람 점검). 누르는 자리는 44px 이상 */}
      <nav
        data-lesson-nav
        className={cn(
          "flex flex-wrap items-center gap-2 border-white/10 border-t pt-3",
          !isLast &&
            "max-sm:-mx-4 max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:bg-neutral-900/95 max-sm:px-4 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:backdrop-blur",
        )}
      >
        <button
          type="button"
          disabled={at === 0}
          onClick={() => setAt((i) => i - 1)}
          className="min-h-11 rounded-lg bg-white/10 px-4 py-2 text-sm disabled:opacity-40"
        >
          ← 이전
        </button>
        {isLast ? (
          <>
            <button
              type="button"
              data-lesson-done
              onClick={() => setProgress(markLessonDone(lesson.id))}
              className="min-h-11 rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-black text-sm"
            >
              {progress.lessons[lesson.id]?.done
                ? "끝낸 강\u00a0✓"
                : "강 끝내기"}
            </button>
            {lesson.drill && (
              <a
                data-lesson-drill={lesson.drill}
                href={drillHref(lesson.drill, lesson.drillGroup)}
                onClick={() => setProgress(markLessonDone(lesson.id))}
                className="inline-flex min-h-11 items-center rounded-lg border border-sky-300/60 bg-sky-500/20 px-4 py-2 text-sm hover:bg-sky-500/30"
              >
                이 공식 연습하기: {drillLabel(lesson.drill, lesson.drillGroup)}
              </a>
            )}
            {lesson.drill && lesson.drillGroup && (
              <a
                data-lesson-check={lesson.drillGroup}
                href={drillHref(lesson.drill, lesson.drillGroup, true)}
                onClick={() => setProgress(markLessonDone(lesson.id))}
                className="inline-flex min-h-11 items-center rounded-lg border border-sky-300/60 px-4 py-2 text-sm hover:bg-sky-500/20"
              >
                다 익혔는지 확인
              </a>
            )}
            {next && tryLeft && at !== lastTry && (
              <button
                type="button"
                data-lesson-try-left={lastTry}
                onClick={(e) => {
                  setAt(lastTry);
                  e.currentTarget.blur();
                }}
                className="cube-rise ml-auto rounded-full border border-amber-300/50 bg-amber-400/10 px-2.5 py-1 text-amber-200 text-xs transition hover:bg-amber-400/20 active:scale-[0.97] max-sm:min-h-11"
              >
                {/* 무엇이 남았는지 쪽 번호로(2026-12-05 처음 온 사람 점검: 「혼자 해 보기 남음」만으로는 알 수 없었다) */}
                {lastTry + 1}쪽 해 보기 남음
              </button>
            )}
            {next && (
              <a
                href={lessonHref(next.id)}
                data-lesson-next={tryLeft ? "plain" : "strong"}
                onClick={() => setProgress(markLessonDone(lesson.id))}
                className={cn(
                  "ml-auto inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm",
                  tryLeft
                    ? "bg-white/10 text-white/80 hover:bg-white/15"
                    : "bg-sky-500 font-semibold text-black",
                )}
              >
                <span>
                  다음 강: <KeepJosa text={next.title} /> →
                </span>
              </a>
            )}
          </>
        ) : (
          <button
            type="button"
            data-step-next
            onClick={() => setAt((i) => i + 1)}
            className={cn(
              "ml-auto min-h-11 rounded-lg px-4 py-2 text-sm",
              done
                ? "bg-sky-500 font-semibold text-black"
                : "bg-white/10 text-white/70",
            )}
          >
            {done ? "다음 →" : "건너뛰기 →"}
          </button>
        )}
      </nav>
      {isLast && !next && <CourseNext course={course} />}
    </>
  );
}

/** 이동 경로의 한 칸: 앞 칸과 가르는 ›는 이 칸에 붙어 줄 끝에 홀로 남지 않는다 */
function Crumb({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 sm:gap-1.5">
      <span aria-hidden className="text-white/30">
        ›
      </span>
      {children}
    </span>
  );
}

/**
 * 강 머리의 이동 경로(docs/47 16-31): 해법 배우기 › 해법. 해법 이름은 해법 카드와 같다(`courseMethod`). 해법마다
 * 강의가 하나라 강의 칸은 두지 않는다(같은 것을 두 번 말했다, 2026-11-28 사용자). 강 제목은 경로 아래에 크게 보인다.
 * 기초 강은 큐브의 기초 하나(기초는 해법이 아니다)
 */
function LessonCrumbs({
  course,
  basics,
  tab,
}: {
  course: Course;
  basics: boolean;
  /** 기초 강을 연 크기 탭(`basicsTabOf`) */
  tab: number;
}) {
  const method = basics ? undefined : courseMethod(course);
  // 누르는 자리는 위아래로 44px(보이는 줄 높이는 그대로, 2026-12-05 처음 온 사람 점검: 16px였다)
  const link =
    "-my-3.5 py-3.5 underline-offset-2 hover:text-white hover:underline";
  return (
    <nav
      aria-label="이동 경로"
      data-lesson-crumbs
      // 휴대폰 폭에서는 한 단계 작게: 가장 긴 「해법 배우기 › 처음 맞추기(코너 방향 먼저) 해법」도 글꼴이 다른 기기(CI
      // 리눅스 글꼴은 이 맥보다 넓다)에서 한 줄에 넉넉히 들어가게(2026-11-28 #476). 360px 아래는 11px(지도 칸 이름과 같은
      // 읽히는 크기): 이름을 「처음 맞추기」로 바꾼 뒤 320에서 이 맥 여유가 21%뿐이었다(2026-11-29, docs/47 16-39)
      className="flex flex-wrap items-center gap-x-1 break-keep text-[11px] text-white/65 min-[360px]:text-xs sm:gap-x-1.5 sm:text-sm"
    >
      {basics ? (
        <a
          href={
            // 3×3이 아닌 탭에서 연 기초 강은 그 크기 탭으로 돌아간다(docs/47 16-35·16-79)
            tab === 3 ? BASICS_HREF : `${BASICS_HREF}?n=${tab}`
          }
          data-lesson-back
          className={link}
        >
          {BASICS_TITLE}
        </a>
      ) : (
        <>
          <a href={METHODS_HREF} className={link}>
            {METHODS_TITLE}
          </a>
          {method ? (
            <Crumb>
              <a
                href={
                  method.id
                    ? methodPath(method.id)
                    : `${METHODS_HREF}?m=${course.id}`
                }
                data-lesson-method={method.id ?? ""}
                data-lesson-back
                className={cn(link, "font-semibold text-white/85")}
              >
                {method.label}
              </a>
            </Crumb>
          ) : (
            <Crumb>
              <a
                href={`${METHODS_HREF}?m=${course.id}`}
                data-lesson-back
                className={link}
              >
                <KeepJosa text={course.title} /> 강의
              </a>
            </Crumb>
          )}
        </>
      )}
    </nav>
  );
}

/** 곁 그림: 다른 크기 큐브를 정지 그림으로(예: 2×2 단원의 코너만 보이는 3×3) */
function Beside({
  beside,
  masked,
  settings,
  backView,
}: {
  beside: BesideCube;
  masked: boolean;
  settings: CubeSettings;
  backView: BackView;
}) {
  const n = beside.size;
  const state = useMemo(
    () =>
      beside.setup
        ? applyMoves(n, solvedCube(n), parseMoves(n, beside.setup.alg))
        : solvedCube(n),
    [n, beside.setup],
  );
  const mask = useMemo(
    () => (masked ? maskFor(n, beside.mask) : null),
    [masked, n, beside.mask],
  );
  return (
    <figure
      className={cn(
        "mx-auto flex w-full flex-col items-center gap-1",
        // 거울 판까지 들이면 큐브가 작아지니 칸을 넓힌다(보기만 하는 그림이라 칸 최소 폭은 `MIRROR_VIEW_MIN_WIDTH`)
        backView === "mirror" ? "max-w-[300px]" : "max-w-[220px]",
      )}
      data-step-beside={n}
    >
      <StillCube
        n={n}
        state={state}
        mask={mask}
        settings={settings}
        backView={backView}
        mirrorMinWidth={MIRROR_VIEW_MIN_WIDTH}
      />
      <figcaption className="break-keep text-center text-white/60 text-xs">
        <KeepJosa text={beside.caption} />
      </figcaption>
    </figure>
  );
}

/**
 * 시연 단계의 두 상태 띠: ① 보기(재생·한 수씩, 키 안내 없음) → ② 해 보기(그 공식을 쳐 보기, 키캡·「쳐 보세요」).
 * 재생을 끝까지 보면 「해 보기」 칸이 「이제 해 보세요」로 눈에 띈다. 같은 공식의 해 보기가 단원에 따로 있으면
 * 「해 보기」 칸 대신 「다음 단계에서 해 봐요」로 적는다
 */
function DemoPhases({
  offersTurn,
  turning,
  seen,
  onTurning,
}: {
  offersTurn: boolean;
  turning: boolean;
  seen: boolean;
  onTurning: (v: boolean) => void;
}) {
  const tab = (on: boolean) =>
    cn(
      "flex-1 rounded-md px-3 py-1.5 text-sm max-sm:min-h-11",
      on ? "bg-sky-500 font-semibold text-black" : "bg-white/5 text-white/70",
    );
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className="flex w-full max-w-sm items-center gap-1 rounded-lg bg-white/5 p-1"
        data-demo-phase={turning ? "do" : "see"}
      >
        <button
          type="button"
          aria-pressed={!turning}
          onClick={(e) => {
            onTurning(false);
            e.currentTarget.blur();
          }}
          className={tab(!turning)}
        >
          ① 보기
        </button>
        <span className="text-white/40" aria-hidden>
          →
        </span>
        {offersTurn ? (
          <button
            type="button"
            data-demo-turn
            aria-pressed={turning}
            onClick={(e) => {
              onTurning(true);
              e.currentTarget.blur();
            }}
            className={cn(
              tab(turning),
              !turning && seen && "animate-pulse bg-amber-400 text-black",
            )}
          >
            ② 해 보기
          </button>
        ) : (
          <span className="flex-1 px-3 py-1.5 text-center text-white/50 text-xs">
            해 보기는 다음 쪽에서
          </span>
        )}
      </div>
      {/* 「해 보기」의 안내는 따라 하기 칸이 맡는다 */}
      {!turning && (
        <p className="text-white/60 text-xs" data-demo-say>
          {seen && offersTurn
            ? "다 봤어요. 이제 「해 보기」로 직접 해 보세요."
            : "먼저 보세요. ▶ 재생이나 한 수씩 넘겨 봐요."}
        </p>
      )}
    </div>
  );
}
