"use client";

import type { Card } from "@game/mighty-engine";
import { useEffect, useRef, useState } from "react";
import { useCardTheme } from "@/game/settings";
import { cn } from "@/lib/cn";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import { termOf } from "@/tutorial/glossary";
import { resumeStep } from "@/tutorial/progress";
import type { MissionStatus } from "@/tutorial/types";
import { warmLessons } from "@/tutorial/warm-lessons";
import { CardArt } from "../card-art/CardArt";
import { LiveBox } from "../LiveBox";
import { ActionButton } from "../panels/common";
import { RuleDiffList } from "../rules/RuleDiffList";
import { SAFE_P4 } from "../safe-area";
import { TermAside } from "../TermHint";
import type { TutorialKit } from "./kit";
import { lessonProgress } from "./lesson-progress";
import { NumberTable } from "./NumberTable";
import { RichText } from "./RichText";
import { TrickRecordTable } from "./TrickRecordTable";

/**
 * 한 단원: 설명 → 퀴즈 → 미션을 차례로 진행한다. 안 마친 단원은 지금 쪽 번호를 진행 기록에 남겨, 도중에 나갔다
 * 다시 열면 그 쪽부터 잇는다(퀴즈·미션 쪽은 답하기 전 처음 상태로). 마친 단원은 처음부터 연다.
 * 첫 쪽이 아니면 진행 막대 오른쪽 「처음부터」로 1쪽에 돌아가고 남긴 쪽을 지운다
 */
export function LessonPlayer<View, Event, Scenario, Action>({
  tutorial,
  lessonId,
  onExit,
  finishedAnywhere = false,
}: {
  tutorial: TutorialKit<View, Event, Scenario, Action>;
  lessonId: string;
  onExit: () => void;
  /**
   * 함께 보는 진행 기록 어디에서든 마친 단원(여러 게임이 함께 보는 화투패 익히기). 이 게임 진행 기록에는 마친
   * 기록이 없어도 마친 단원처럼 처음부터 열고 쪽 번호를 남기지 않는다
   */
  finishedAnywhere?: boolean;
}) {
  const lesson = tutorial.lessons.find((l) => l.id === lessonId);
  const complete = tutorial.progress((s) => s.complete);
  const saveStep = tutorial.progress((s) => s.saveStep);
  const [index, setIndex] = useState(() =>
    finishedAnywhere
      ? 0
      : resumeStep(
          tutorial.progress.getState(),
          lessonId,
          lesson?.steps.length ?? 0,
        ),
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<MissionStatus>(null);
  const [finished, setFinished] = useState(false);
  // 다시 하기마다 늘려 진행 구독과 결과 타이머를 새로 건다.
  const [attempt, setAttempt] = useState(0);
  const events = useRef<Event[]>([]);

  const step = lesson?.steps[index];
  const { Scene } = tutorial;
  const Cards = tutorial.CardRow ?? CardRow;

  // 목록에서 다 만들지 못하고 단원을 열었으면 설명 쪽을 읽는 동안 이어 만든다
  useEffect(() => warmLessons(tutorial.lessons), [tutorial.lessons]);

  // 미션 중에는 화면이 재생하는 진행을 따라가며 성공·실패를 판단한다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt가 바뀌면 다시 건다
  useEffect(() => {
    if (!playing || step?.kind !== "mission") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = tutorial.subscribe((view, fresh) => {
      events.current.push(...fresh);
      const result = step.check({ view, events: events.current });
      // 트릭이 정리되는 것을 볼 시간을 조금 준다.
      if (result && timer === null)
        timer = setTimeout(() => setStatus(result), 900);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [playing, step, attempt, tutorial]);

  if (!lesson || !step) return null;

  /** 퀴즈 보기를 보일 차례(원래 보기 번호들). 정답 자리를 단원 목록 전체에 고르게 섞는다 */
  const shownOrder = (count: number) =>
    lessonQuizOrders(tutorial.lessons).get(lesson.id)?.[index] ??
    Array.from({ length: count }, (_, i) => i);

  const next = () => {
    // 미션을 마치고 넘어가면 미션 대국을 닫는다(✕에서만 닫으면 컴퓨터가 뒤에서 계속 둔다).
    if (playing) tutorial.endMission?.();
    setChosen(null);
    setStatus(null);
    setPlaying(false);
    if (index + 1 >= lesson.steps.length) {
      complete(lesson.id);
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    if (!finishedAnywhere) saveStep(lesson.id, index + 1);
  };

  /** 1쪽으로 돌아가고 남긴 쪽을 지운다 */
  const restart = () => {
    setChosen(null);
    setStatus(null);
    setIndex(0);
    saveStep(lesson.id, 0);
  };

  const startMission = () => {
    if (step.kind !== "mission") return;
    events.current = [];
    setStatus(null);
    tutorial.startMission(step.scenario);
    setAttempt((a) => a + 1);
    setPlaying(true);
  };

  if (playing && step.kind === "mission") {
    const { Table } = tutorial;
    return (
      <Table
        onExit={() => setPlaying(false)}
        hints={step.scenario === null}
        mission={{
          title: step.title,
          objective: step.objective,
          hint: step.hint,
          status,
          successText: step.success,
          failText: step.fail,
          onNext: next,
          onRetry: startMission,
        }}
      />
    );
  }

  return (
    <main
      className={cn(
        // 낱말 중간에서 줄이 바뀌지 않게(설명이 「해 / 요」로 끊겼다)
        "flex min-h-dvh items-center justify-center break-keep p-4 wrap-anywhere",
        SAFE_P4,
        tutorial.background,
      )}
    >
      <div className="flex w-full max-w-lg flex-col gap-4 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            aria-label="단원 나가기"
            className="rounded-lg bg-white/10 px-3 py-1 text-sm"
          >
            ✕
          </button>
          <div
            role="progressbar"
            aria-label="단원 쪽"
            aria-valuemin={1}
            aria-valuemax={lesson.steps.length}
            aria-valuenow={finished ? lesson.steps.length : index + 1}
            className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"
          >
            <div
              data-lesson-progress-fill
              className="h-full rounded-full bg-amber-400 transition-[width] duration-500"
              style={{
                width: `${lessonProgress(index, lesson.steps.length, finished) * 100}%`,
              }}
            />
          </div>
          {!finished && index > 0 && (
            <button
              type="button"
              onClick={restart}
              className="rounded-lg bg-white/10 px-3 py-1 text-sm"
            >
              처음부터
            </button>
          )}
        </div>

        <div className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-black/40 p-5 shadow-2xl backdrop-blur">
          <p className="text-xs opacity-60">
            <RichText text={lesson.title} />
          </p>

          {finished ? (
            <>
              <h2 className="font-black text-2xl">단원 완료! 🎉</h2>
              <p className="text-sm opacity-80">
                <RichText text={lesson.summary} />
              </p>
              <ActionButton className="py-3 text-base" onClick={onExit}>
                단원 목록으로
              </ActionButton>
              {lesson.after && (
                <a
                  href={lesson.after.href}
                  className="rounded-xl bg-white/15 px-4 py-3 text-center font-semibold text-base hover:bg-white/25"
                >
                  {lesson.after.label}
                </a>
              )}
            </>
          ) : step.kind === "explain" ? (
            <>
              <h2 className="font-bold text-xl">
                <RichText text={step.title} />
              </h2>
              {step.body.map((line) => (
                <p key={line} className="text-[15px] leading-relaxed">
                  <RichText text={line} />
                </p>
              ))}
              {step.cards && <Cards cards={step.cards} />}
              {step.scene !== undefined && Scene && (
                <Scene scenario={step.scene} />
              )}
              {step.record && <TrickRecordTable record={step.record} />}
              {step.room && <RuleDiffList {...step.room} />}
              {step.table && <NumberTable table={step.table} />}
              {step.terms && step.terms.length > 0 && (
                <dl className="flex flex-col gap-1.5 rounded-2xl bg-white/5 p-3 text-sm">
                  {step.terms.map((id) => {
                    const term = termOf(id);
                    return term ? (
                      <div key={id}>
                        <dt className="inline font-bold text-amber-200">
                          <RichText text={term.term} />
                        </dt>
                        <dd className="inline opacity-80">
                          {" "}
                          — <RichText text={term.meaning} />
                          <TermAside term={term} />
                        </dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              )}
              <ActionButton className="py-3 text-base" onClick={next}>
                다음
              </ActionButton>
            </>
          ) : step.kind === "quiz" ? (
            <>
              <h2 className="font-bold text-lg">
                <RichText text={step.question} />
              </h2>
              {step.cards && <Cards cards={step.cards} />}
              {step.scene !== undefined && Scene && (
                <Scene scenario={step.scene} />
              )}
              {step.record && <TrickRecordTable record={step.record} />}
              {step.room && <RuleDiffList {...step.room} />}
              {step.table && <NumberTable table={step.table} />}
              {/* 쪽마다 새로 그린다. 보기 글이 같은 문제가 이어지면 단추가 그대로 쓰여 앞 문제의 정답 색이 서서히 사라지는 것이 보인다 */}
              <div key={index} className="flex flex-col gap-2">
                {shownOrder(step.options.length).map((i) => {
                  const option = step.options[i] as string;
                  const picked = chosen === i;
                  const correct = i === step.answer;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={picked}
                      disabled={chosen !== null}
                      onClick={() => setChosen(i)}
                      className={cn(
                        "rounded-xl border px-4 py-3 text-left font-semibold transition",
                        chosen === null &&
                          "border-white/15 bg-white/5 hover:bg-white/10",
                        chosen !== null &&
                          correct &&
                          "border-emerald-300 bg-emerald-500/25",
                        picked && !correct && "border-rose-300 bg-rose-500/25",
                        chosen !== null &&
                          !correct &&
                          !picked &&
                          "border-white/5 opacity-50",
                      )}
                    >
                      <RichText text={option} />
                      {/* 줄바꿈 없는 빈칸: ✓만 다음 줄로 떨어지지 않게 */}
                      {chosen !== null && correct && "\u00a0✓"}
                    </button>
                  );
                })}
              </div>
              <div
                className={cn(
                  "text-sm",
                  chosen === null
                    ? "absolute size-0"
                    : chosen === step.answer
                      ? "rounded-2xl bg-emerald-500/15 p-3"
                      : "rounded-2xl bg-rose-500/15 p-3",
                )}
              >
                {/* 한 번만 고르지만, 상자는 고르기 전부터 있어야 읽힌다 */}
                <LiveBox turn={chosen}>
                  {chosen !== null && (
                    <>
                      <p className="mb-1 font-bold">
                        {chosen === step.answer ? "정답이에요!" : "아쉬워요"}
                      </p>
                      <RichText
                        text={step.outcomes?.[chosen]?.text ?? step.explain}
                      />
                    </>
                  )}
                </LiveBox>
                {chosen !== null && step.outcomes?.[chosen] && (
                  <div className="mt-3">
                    <TrickRecordTable record={step.outcomes[chosen].record} />
                  </div>
                )}
              </div>
              {chosen !== null &&
                (chosen === step.answer ? (
                  <ActionButton className="py-3 text-base" onClick={next}>
                    다음
                  </ActionButton>
                ) : (
                  <ActionButton
                    variant="secondary"
                    className="py-3 text-base"
                    onClick={() => setChosen(null)}
                  >
                    다시 풀기
                  </ActionButton>
                ))}
            </>
          ) : (
            <>
              <h2 className="font-bold text-xl">
                미션: <RichText text={step.title} />
              </h2>
              <p className="text-[15px] leading-relaxed">
                <RichText text={step.objective} />
              </p>
              <ActionButton className="py-3 text-base" onClick={startMission}>
                미션 시작
              </ActionButton>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function CardRow({ cards }: { cards: readonly Card[] }) {
  const theme = useCardTheme();
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {cards.map((card) => (
        <div key={card} className="aspect-[5/7] w-14 drop-shadow-md">
          <CardArt card={card} theme={theme} />
        </div>
      ))}
    </div>
  );
}
