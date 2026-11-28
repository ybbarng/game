"use client";

// 해법 화면 가운데(앞 카드 → 걸음과 강 → 뒤 카드)의 꼴 시안 셋(2026-11-29, 고르기 전, 주소 `?v=a|b|c`). 고르면 하나만
// 남기고 지운다. 모든 시안이 강 줄은 같은 꼴(왼쪽 강 번호·마치면 ✓, 오른쪽 해보기 자리 하나)이고, 걸음 이름은 걸음
// 이름 하나만 쓰며 바로 아래 강 이름과 같으면 쓰지 않는다(「노란 십자 → 노란 십자」 + 강 「노란 십자」 되풀이 없앰).
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { findLesson } from "../learn/courses";
import type { MapEdge, MapMethod } from "../learn/solve-map";
import { cellLit, edgeProgress } from "../learn/solve-map-me";
import type { LessonRowLook } from "./MethodLessons";
import type { ScreenLessons } from "./SolveMapCards";
import {
  CUBE_CELL,
  DIM,
  EdgeLines,
  FinishPanel,
  type MapCtx,
  NodeCube,
  ProgressSr,
  toggleClick,
} from "./SolveMapViews";

export type ScreenVariant = "a" | "b" | "c";

type LessonRowFn = (id: string, look: LessonRowLook) => ReactNode;
type Group = ScreenLessons["groups"][number];

/** 걸음 하나에 강 하나(큰 큐브 「3×3 맞추기」 펼치기는 빼고) */
const oneToOne = (g: Group) =>
  g.edges.length === 1 && g.lessons.length === 1 && !g.edges[0]?.jump;

/** 걸음 이름이 그 아래 강 이름과 같으면 이름을 다시 쓰지 않는다 */
const sameAsLesson = (g: Group) =>
  g.edges.length === 1 &&
  g.lessons.length === 1 &&
  findLesson(g.lessons[0] as string)?.lesson.title === g.edges[0]?.title;

/** 걸음의 공식 수·수·기록 한 줄(작게) */
function StepFacts({ e, ctx }: { e: MapEdge; ctx: MapCtx }) {
  return (
    <span className="flex flex-wrap gap-x-2 text-[11px] text-white/55 leading-tight">
      <EdgeLines e={e} ctx={ctx} full />
    </span>
  );
}

/** 걸음 끝 모습 작은 그림(진도 밝기), 같은 폭 칸 안 가운데 */
function StepCube({
  e,
  m,
  ctx,
  px,
}: {
  e: MapEdge;
  m: MapMethod;
  ctx: MapCtx;
  px: number;
}) {
  const lit = cellLit(false, edgeProgress(e, m, ctx.progress, ctx.courseOf));
  return (
    <span className="flex w-12 shrink-0 justify-center">
      <span
        className={cn(CUBE_CELL, !lit && DIM)}
        data-step-lit={lit ? "lit" : "dim"}
      >
        <NodeCube id={e.to} settings={ctx.settings} px={px} method={m} />
      </span>
    </span>
  );
}

const LEAD_GAP = <span aria-hidden className="w-12 shrink-0" />;

/** 큰 큐브 「3×3 맞추기」: 누르면 그 자리에서 3×3 해법 고르기를 펼친다 */
function JumpToggle({ e, ctx }: { e: MapEdge; ctx: MapCtx }) {
  if (!e.jump) return null;
  return (
    <>
      <a
        href="?"
        onClick={toggleClick(e.jump, ctx)}
        aria-expanded={!!ctx.fin}
        className="self-start rounded-md border border-white/20 px-2 py-0.5 text-xs"
        data-edge={e.id}
      >
        3×3 해법 고르기
      </a>
      {ctx.fin && <FinishPanel ctx={ctx} />}
    </>
  );
}

/** 걸음 묶음 머리(작게): 걸음 이름(강 이름과 같으면 뺌)과 걸음마다 공식 수·수. 그림은 `pictures`일 때만 */
function GroupHead({
  g,
  m,
  ctx,
  pictures,
  className,
}: {
  g: Group;
  m: MapMethod;
  ctx: MapCtx;
  pictures: boolean;
  className?: string;
}) {
  const named = !sameAsLesson(g);
  return (
    <div
      className={cn("flex flex-wrap items-start gap-x-4 gap-y-1", className)}
    >
      {g.edges.map((e) => (
        <div
          key={e.id}
          className="flex items-center gap-2"
          data-edge={e.jump ? undefined : e.id}
        >
          {pictures && <StepCube e={e} m={m} ctx={ctx} px={32} />}
          <span className="flex min-w-0 flex-col">
            {named && (
              <span className="font-medium text-white/80 text-xs">
                {e.title}
              </span>
            )}
            <ProgressSr p={edgeProgress(e, m, ctx.progress, ctx.courseOf)} />
            <StepFacts e={e} ctx={ctx} />
          </span>
          <JumpToggle e={e} ctx={ctx} />
        </div>
      ))}
    </div>
  );
}

/** 앞·뒤 카드(테두리, 제목 없음) */
function EdgeCard({
  ids,
  row,
  look,
  place,
}: {
  ids: readonly string[];
  row: LessonRowFn;
  look: LessonRowLook;
  place: "front" | "tail";
}) {
  if (!ids.length) return null;
  return (
    <ol
      className="flex flex-col rounded-xl border border-white/15 p-1"
      {...{ [`data-lessons-${place}`]: "" }}
    >
      {ids.map((id) => row(id, look))}
    </ol>
  );
}

const groupAttrs = (g: Group) => ({
  "data-step-group": g.edges.map((x) => x.id).join(" "),
});

export function MethodSteps({
  variant,
  m,
  ctx,
  layout,
  row,
}: {
  variant: ScreenVariant;
  m: MapMethod;
  ctx: MapCtx;
  layout: ScreenLessons;
  row: LessonRowFn;
}) {
  if (variant === "a") {
    // A: 걸음과 강이 1:1이면 한 줄(작은 그림 + 강 + 공식 수), 아니면 작은 머리(그림) 아래 강 줄. 맨 위 띠는 두지 않는다
    // (그림을 두 번 보이지 않게). 모든 줄이 같은 왼쪽 칸(그림 또는 빈칸)·번호·오른쪽 자리에 맞는다
    return (
      <>
        <EdgeCard
          ids={layout.front}
          row={row}
          look={{ lead: LEAD_GAP }}
          place="front"
        />
        <ol
          className="flex flex-col gap-1 border border-transparent p-1"
          data-method-steps
        >
          {layout.groups.map((g) => {
            const e = g.edges[0] as MapEdge;
            return (
              <li key={e.id} className="flex flex-col" {...groupAttrs(g)}>
                {oneToOne(g) ? (
                  <ol data-lessons-step>
                    {row(g.lessons[0] as string, {
                      lead: <StepCube e={e} m={m} ctx={ctx} px={40} />,
                      below: <StepFacts e={e} ctx={ctx} />,
                    })}
                  </ol>
                ) : (
                  <>
                    <GroupHead
                      g={g}
                      m={m}
                      ctx={ctx}
                      pictures
                      className="px-2 py-1"
                    />
                    {g.lessons.length > 0 && (
                      <ol data-lessons-step>
                        {g.lessons.map((id) => row(id, { lead: LEAD_GAP }))}
                      </ol>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <EdgeCard
          ids={layout.tail}
          row={row}
          look={{ lead: LEAD_GAP }}
          place="tail"
        />
      </>
    );
  }
  if (variant === "b") {
    // B: 강을 테두리 카드로 높이고, 걸음은 1:1이면 카드 안 작은 줄(공식 수), 아니면 카드들 위 작은 머리. 그림은 맨 위 띠만
    return (
      <>
        <EdgeCard ids={layout.front} row={row} look={{}} place="front" />
        <ol className="flex flex-col gap-2" data-method-steps>
          {layout.groups.map((g) => {
            const e = g.edges[0] as MapEdge;
            return (
              <li key={e.id} className="flex flex-col gap-1" {...groupAttrs(g)}>
                {oneToOne(g) ? (
                  <ol data-lessons-step>
                    {row(g.lessons[0] as string, {
                      card: true,
                      below: <StepFacts e={e} ctx={ctx} />,
                    })}
                  </ol>
                ) : (
                  <>
                    <GroupHead
                      g={g}
                      m={m}
                      ctx={ctx}
                      pictures={false}
                      className="px-2 pt-1"
                    />
                    {g.lessons.length > 0 && (
                      <ol className="flex flex-col gap-1" data-lessons-step>
                        {g.lessons.map((id) => row(id, { card: true }))}
                      </ol>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <EdgeCard ids={layout.tail} row={row} look={{}} place="tail" />
      </>
    );
  }
  // C: 가운데를 표처럼: 왼쪽 좁은 칸에 걸음(이름·공식 수), 오른쪽에 그 걸음의 강(휴대폰은 위아래). 그림은 맨 위 띠만
  return (
    <>
      <EdgeCard ids={layout.front} row={row} look={{}} place="front" />
      <ol
        className="flex flex-col divide-y divide-white/10 rounded-xl bg-white/[0.03] px-1"
        data-method-steps
      >
        {layout.groups.map((g) => (
          <li
            key={g.edges[0]?.id}
            className="flex flex-col gap-1 py-2 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-3"
            {...groupAttrs(g)}
          >
            <GroupHead
              g={g}
              m={m}
              ctx={ctx}
              pictures={false}
              className="px-2 sm:flex-col sm:py-1.5"
            />
            {g.lessons.length > 0 ? (
              <ol data-lessons-step>{g.lessons.map((id) => row(id, {}))}</ol>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ol>
      <EdgeCard ids={layout.tail} row={row} look={{}} place="tail" />
    </>
  );
}
