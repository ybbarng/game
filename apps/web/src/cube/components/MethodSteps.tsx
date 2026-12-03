"use client";

// 해법 화면 가운데: 앞 카드(해법 전체 강) → 걸음과 그 강 → 뒤 카드(처음부터 끝까지)(docs/47 16-42). 걸음과 강이 1:1이면
// 한 줄(걸음 끝 모습 작은 그림 + 강 + 걸음의 공식 수·수), 강이 여럿이거나 강 하나가 걸음 여럿을 맡으면 작은 머리(그림·
// 걸음 이름·공식 수) 아래 강 줄. 모든 강 줄이 같은 꼴(왼쪽 그림 칸 또는 같은 폭 빈칸, 강 번호·마치면 ✓, 오른쪽 해보기
// 자리 하나). 걸음 이름은 하나만 쓰고(「노란 십자 → 노란 십자」 꼴 없음), 바로 아래 강 이름과 같으면 쓰지 않는다.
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
  hrefOf,
  type MapCtx,
  NodeCube,
  ProgressSr,
  toggleClick,
} from "./SolveMapViews";

type LessonRowFn = (id: string, look: LessonRowLook) => ReactNode;
type Group = ScreenLessons["groups"][number];

/** 걸음 하나에 강 하나(큰 큐브 「3×3 맞추기」 펼치기는 빼고) */
const oneToOne = (g: Group) =>
  g.edges.length === 1 && g.lessons.length === 1 && !g.edges[0]?.jump;

/** 걸음의 공식 수·수·기록 한 줄(작게) */
function StepFacts({ e, ctx }: { e: MapEdge; ctx: MapCtx }) {
  return (
    <span
      className="flex flex-wrap gap-x-2 text-[11px] text-white/55 leading-tight"
      data-step-facts={e.id}
    >
      <EdgeLines e={e} ctx={ctx} full />
    </span>
  );
}

/** 왼쪽 칸 폭(그림 칸과 빈칸이 같다) */
const LEAD = "flex w-12 shrink-0 justify-center";

/** 걸음 끝 모습 작은 그림(진도 밝기) */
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
  const p = edgeProgress(e, m, ctx.progress, ctx.courseOf);
  const lit = cellLit(false, p);
  return (
    <span className={LEAD} data-edge={e.id}>
      <span
        className={cn(CUBE_CELL, !lit && DIM)}
        data-step-lit={lit ? "lit" : "dim"}
      >
        <NodeCube id={e.to} settings={ctx.settings} px={px} method={m} />
      </span>
      <span className="sr-only">
        {e.title}
        <ProgressSr p={p} />
      </span>
    </span>
  );
}

const LEAD_GAP = <span aria-hidden className={LEAD} />;

/** 걸음 묶음 머리(작게): 걸음마다 그림·이름·공식 수, 큰 큐브 「3×3 맞추기」는 펼치기 단추와 패리티 고리 */
function GroupHead({
  g,
  m,
  ctx,
  loops,
}: {
  g: Group;
  m: MapMethod;
  ctx: MapCtx;
  loops: (e: MapEdge) => ReactNode[];
}) {
  // 걸음 이름이 아래 강 이름 가운데 하나와 같으면 다시 쓰지 않는다(ZZ 「EO라인」). 큰 큐브 「3×3 맞추기」 펼치기 단추는
  // 이름이 단추 글이라 강 이름과 같아도 남긴다(5×5 강 「3×3 맞추기」, docs/47 16-45)
  const titles = new Set(g.lessons.map((id) => findLesson(id)?.lesson.title));
  return (
    <div className="flex flex-col gap-1 px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {g.edges.map((e) => {
          const href = e.jump ? hrefOf(e, m, ctx) : undefined;
          const body = (
            <>
              <StepCube e={e} m={m} ctx={ctx} px={32} />
              <span className="flex min-w-0 flex-col">
                {(e.jump || !titles.has(e.title)) && (
                  <span
                    className="font-medium text-white/80 text-xs"
                    data-step-name
                  >
                    {e.title}
                  </span>
                )}
                <StepFacts e={e} ctx={ctx} />
              </span>
            </>
          );
          return href ? (
            // 큰 큐브 「3×3 맞추기」: 누르면 그 자리에서 3×3 해법 고르기를 펼친다
            <a
              key={e.id}
              href={href}
              onClick={toggleClick(e.jump, ctx)}
              aria-expanded={!!ctx.fin}
              className="flex items-center gap-2 rounded-lg pr-2 hover:bg-white/10"
              data-step-jump={e.id}
            >
              {body}
            </a>
          ) : (
            <div key={e.id} className="flex items-center gap-2">
              {body}
            </div>
          );
        })}
      </div>
      {g.edges.some((e) => e.jump) && ctx.fin && (
        <div className="pl-12">
          <FinishPanel ctx={ctx} />
        </div>
      )}
      {g.edges.map((e) => {
        const chips = loops(e);
        return chips.length ? (
          <span key={e.id} className="flex flex-wrap gap-2 pl-12">
            {chips}
          </span>
        ) : null;
      })}
    </div>
  );
}

/** 앞·뒤 카드(테두리, 제목 없음) */
function EdgeCard({
  ids,
  row,
  place,
}: {
  ids: readonly string[];
  row: LessonRowFn;
  place: "front" | "tail";
}) {
  if (!ids.length) return null;
  return (
    <ol
      className="flex flex-col rounded-xl border border-white/15 p-1"
      {...{ [`data-lessons-${place}`]: "" }}
    >
      {ids.map((id) => row(id, { lead: LEAD_GAP }))}
    </ol>
  );
}

export function MethodSteps({
  m,
  ctx,
  layout,
  row,
  loops,
  after,
}: {
  m: MapMethod;
  ctx: MapCtx;
  layout: ScreenLessons;
  row: LessonRowFn;
  /** 걸음 곁 패리티 고리(큰 큐브) */
  loops: (e: MapEdge) => ReactNode[];
  /**
   * 걸음과 그 강 목록 다음에 붙는 고리(그림 큐브 「센터 방향」: 마지막 걸음 뒤, 「다 맞음」 바로 앞에 하는 걸음이라
   * 패리티 고리처럼 걸음 머리 아래가 아니라 강 목록 뒤에 둔다)
   */
  after?: (e: MapEdge) => ReactNode[];
}) {
  return (
    <>
      <EdgeCard ids={layout.front} row={row} place="front" />
      {/* 테두리 자리를 비워 앞·뒤 카드 줄과 왼쪽 칸·오른쪽 자리를 맞춘다 */}
      <ol
        className="flex flex-col gap-1 border border-transparent p-1"
        data-method-steps
      >
        {layout.groups.map((g) => {
          const e = g.edges[0] as MapEdge;
          const chips = loops(e);
          const tail = g.edges.flatMap((x) => after?.(x) ?? []);
          return (
            <li
              key={e.id}
              className="flex flex-col"
              data-step-group={g.edges.map((x) => x.id).join(" ")}
            >
              {oneToOne(g) && !chips.length ? (
                <ol data-lessons-step>
                  {row(g.lessons[0] as string, {
                    lead: <StepCube e={e} m={m} ctx={ctx} px={40} />,
                    below: <StepFacts e={e} ctx={ctx} />,
                  })}
                </ol>
              ) : (
                <>
                  <GroupHead g={g} m={m} ctx={ctx} loops={loops} />
                  {g.lessons.length > 0 && !g.sections && (
                    <ol data-lessons-step>
                      {g.lessons.map((id) => row(id, { lead: LEAD_GAP }))}
                    </ol>
                  )}
                  {g.sections && (
                    <ol data-lessons-step>
                      {g.sections.map((s) =>
                        s.title === null ? (
                          s.lessons.map((id) => row(id, { lead: LEAD_GAP }))
                        ) : (
                          <li key={s.title} data-lessons-section={s.title}>
                            <details>
                              <summary className="cursor-pointer py-1 pl-12 font-semibold text-sm text-white/80">
                                {s.title}
                              </summary>
                              <ol>
                                {s.lessons.map((id) =>
                                  row(id, { lead: LEAD_GAP }),
                                )}
                              </ol>
                            </details>
                          </li>
                        ),
                      )}
                    </ol>
                  )}
                </>
              )}
              {tail.length > 0 && (
                <span className="flex flex-wrap gap-2 pt-1 pl-12">{tail}</span>
              )}
            </li>
          );
        })}
      </ol>
      <EdgeCard ids={layout.tail} row={row} place="tail" />
    </>
  );
}
