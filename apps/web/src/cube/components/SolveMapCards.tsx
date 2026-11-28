"use client";

// 해법 카드(해법 배우기 첫 모습, docs/47 16-30): 해법마다 카드 하나에 「다 섞임 → 큰 단계 … → 다 맞음」 그림 띠, 총 공식 수·잰
// 평균 수, 내 진행(진도 밝기·잘하는·약한 걸음 색). 카드를 누르면 그 해법 화면(`?method=`)에서 세부 걸음을 모두 본다.
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import {
  type MapEdge,
  type MapMethod,
  type MapNodeId,
  methodNodes,
  methodStages,
  nodeById,
} from "../learn/solve-map";
import {
  arrowLit,
  cellLit,
  type EdgeSkill,
  edgeProgress,
  type StepProgress,
  stageProgress,
} from "../learn/solve-map-me";
import type { LessonRowLook } from "./MethodLessons";
import { MethodSteps, type ScreenVariant } from "./MethodSteps";
import {
  CUBE_CELL,
  DIM,
  EdgeLines,
  FinishPanel,
  hrefOf,
  LoopChip,
  type MapCtx,
  MethodAlias,
  NodeCube,
  ProgressSr,
  toggleClick,
} from "./SolveMapViews";
import { detours, METHOD_COLOR, methodTotals } from "./solve-map-model";

/**
 * 해법 화면 머리에서 이름과 별칭을 합친 어림 폭(한글 한 글자 1, 영문·숫자·빈칸·괄호 0.6)이 이보다 넓으면 휴대폰
 * 폭(400px 아래)에서 별칭을 숨긴다. 「처음 맞추기(코너 방향 먼저) 신광사 해법」 19.6은 넘고(360에서 이 맥 여유 20%),
 * 「마지막 층을 공식으로 2단계 OLL·PLL」 18은 넘지 않는다(360에서 28%)
 */
const LONG_HEAD = 19;
const headWidth = (s: string) =>
  [...s].reduce((w, ch) => w + (ch.charCodeAt(0) < 128 ? 0.6 : 1), 0);
const longHead = (m: MapMethod) =>
  headWidth(m.title) + headWidth(m.alias ?? "") > LONG_HEAD;

const SKILL_RING = {
  strong: "#6ee7b7",
  weak: "#fdba74",
  even: "transparent",
} as const;

function Totals({ m }: { m: MapMethod }) {
  const t = methodTotals(m);
  const parts = [
    // 「공식 87」은 87번 공식처럼 읽혀 개수임을 드러낸다(2026-11-26 사용자)
    t.formulas !== null ? `공식 ${t.formulas}개` : null,
    t.turns !== undefined ? `${t.turns}수` : null,
  ].filter(Boolean);
  return parts.length ? (
    <span className="whitespace-nowrap text-sm text-white/80" data-card-total>
      {parts.join(" · ")}
    </span>
  ) : null;
}

/**
 * 단계 사이 화살표(그림). 그 단계를 배우는 중이거나 마쳤으면 해법 색으로 밝게(조금 굵게), 아직이면 흐리게
 * (진도 밝기, docs/47 16-30)
 */
function StepArrow({
  dir,
  color,
  lit,
}: {
  dir: "right" | "down";
  color: string;
  lit: boolean;
}) {
  const right = dir === "right";
  return (
    <svg
      aria-hidden
      width={right ? 14 : 12}
      height={right ? 12 : 14}
      viewBox={right ? "0 0 14 12" : "0 0 12 14"}
      className="shrink-0"
      data-step-arrow={lit ? "lit" : "dim"}
    >
      <path
        d={right ? "M1 6 H11 M7 2 L12 6 L7 10" : "M6 1 V11 M2 7 L6 12 L10 7"}
        fill="none"
        stroke={lit ? color : "rgba(255,255,255,0.28)"}
        strokeWidth={lit ? 2.4 : 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 이 지점 곁에 붙는 패리티 고리(큰 큐브: 다 맞음 곁, 3×3 「4×4에서 옴」: 그 해법의 패리티 자리) */
function loopsAt(m: MapMethod, id: MapNodeId, ctx: MapCtx) {
  // 큰 큐브에서 펼쳤으면 고리는 펼친 칸 안에
  if (ctx.fin && ctx.size !== 3) return [];
  return detours(ctx.size, ctx.from, [m]).filter((d) => d.at === id);
}

interface StripCell {
  /** 칸 그림 지점(다 섞임, 그다음은 큰 단계 끝) */
  id: MapNodeId;
  /** 이 단계의 진도(첫 칸 다 섞임은 none이지만 늘 밝다) */
  progress: StepProgress;
  /** 잘하는·약한 걸음(단계가 걸음 하나일 때만, 혼자 맞추기 구간은 걸음마다라) */
  skill: EdgeSkill | null | undefined;
  /** 이 단계 안 지점(끝 포함)에 붙는 패리티 고리 */
  loops: ReturnType<typeof loopsAt>;
}

/** 띠 칸: 다 섞임 + 큰 단계마다 끝 지점(세부 걸음은 해법 화면에서, 2026-11-26 사용자) */
function stripCells(m: MapMethod, ctx: MapCtx): StripCell[] {
  const nodes = methodNodes(m);
  const solo = ctx.solo.get(m.id);
  const stages = methodStages(m);
  return [
    {
      id: nodes[0] as MapNodeId,
      progress: "none" as const,
      skill: undefined,
      loops: loopsAt(m, nodes[0] as MapNodeId, ctx),
    },
    ...stages.map((s) => ({
      id: s.to,
      progress: stageProgress(s.edges, m, ctx.progress, ctx.courseOf),
      skill:
        s.edges.length === 1
          ? solo?.get((s.edges[0] as MapEdge).id)?.skill
          : undefined,
      loops: s.edges.flatMap((e) => loopsAt(m, e.to, ctx)),
    })),
  ];
}

/**
 * 지점 그림 띠(큰 단계만). 넘치면 다음 줄로(휴대폰 폭에서 옆으로 밀지 않는다).
 * 다른 해법과 같은 단계라는 표시는 두지 않는다: 끝 모습만 같아도 맞추는 방법은 다를 수 있고, 모습은 그림으로 보인다
 * (2026-11-26 사용자, docs/47 16-30)
 */
function Strip({ m, ctx }: { m: MapMethod; ctx: MapCtx }) {
  return (
    <ol className="flex flex-wrap items-start gap-x-1 gap-y-2" data-card-strip>
      {stripCells(m, ctx).map(({ id, progress, skill, loops }, i) => {
        const lit = cellLit(i === 0, progress);
        return [
          // 화살표는 다음 칸과 한 덩이(줄이 바뀌어도 줄 끝에 화살표만 남지 않게)
          <li key={id} className="flex shrink-0 items-start gap-1">
            {i > 0 && (
              <span aria-hidden className="pt-5">
                <StepArrow
                  dir="right"
                  color={METHOD_COLOR[m.id]}
                  lit={arrowLit(progress)}
                />
              </span>
            )}
            <div
              className={cn(
                "relative flex w-[72px] flex-col items-center gap-0.5",
                !lit && DIM,
              )}
              data-strip-node={id}
              data-strip-lit={lit ? "lit" : "dim"}
            >
              <div
                className={cn("border-2 p-0.5", CUBE_CELL)}
                style={{
                  borderColor: skill ? SKILL_RING[skill] : "transparent",
                }}
                data-strip-skill={skill ?? undefined}
              >
                <NodeCube id={id} settings={ctx.settings} px={44} method={m} />
              </div>
              <span
                className="w-full wrap-anywhere break-keep text-center text-[11px] leading-tight"
                data-strip-name
              >
                {nodeById(id).title}
                <ProgressSr p={progress} />
              </span>
            </div>
          </li>,
          ...loops.map((d) => (
            <li key={`${id}-loop-${d.loop.kind}`} className="pt-4">
              <LoopChip d={d} ctx={ctx} compact />
            </li>
          )),
        ];
      })}
    </ol>
  );
}

/** 해법 카드 세로(위에서 아래로 쉬운 해법 → 어려운 해법) */
export function CardsView({
  ctx,
  onOpen,
  aside,
  id,
}: {
  ctx: MapCtx;
  onOpen: (m: MapMethod) => void;
  /** 「공식 n개 · n수」 옆에 둘 값(강 진도 숫자) */
  aside?: (m: MapMethod) => ReactNode;
  /** 「다른 해법」 단추가 가리키는 id(`aria-controls`) */
  id?: string;
}) {
  return (
    <div id={id} className="flex flex-col gap-3" data-map-cards>
      {ctx.methods.map((m) => (
        // 띠(목록)를 품으려고 단추 대신 링크로 둔다(주소는 해법 화면, 누르면 이 페이지 안에서 바꾼다)
        <a
          key={m.id}
          href={`?method=${m.id}`}
          onClick={(ev) => {
            ev.preventDefault();
            onOpen(m);
          }}
          className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-neutral-800/70 p-3 text-left hover:border-white/30"
          data-card={m.id}
        >
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="flex min-w-0 flex-col">
              <span
                className="break-keep font-semibold text-lg"
                style={{ color: METHOD_COLOR[m.id] }}
              >
                {m.title}
              </span>
              <MethodAlias m={m} className="text-sm" />
            </span>
            <span className="flex items-baseline gap-2">
              <Totals m={m} />
              {aside?.(m)}
            </span>
          </span>
          <Strip m={m} ctx={ctx} />
        </a>
      ))}
    </div>
  );
}

/** 해법 화면의 단계·강 차례(`learn/method-lessons.ts` methodLessons) */
export interface ScreenLessons {
  front: readonly string[];
  groups: readonly { edges: readonly MapEdge[]; lessons: readonly string[] }[];
  tail: readonly string[];
}

/**
 * 해법 화면: 세부 걸음마다 지점 그림·공식 수·내 기록, 걸음 줄 바로 아래 그 걸음을 배우는 강(같은 강이 맡는 걸음들은
 * 묶어 그 아래 한 번). 해법 전체에 걸친 강은 맨 앞, 「처음부터 끝까지」는 맨 뒤(2026-11-29 사용자, docs/47 16-42).
 * 강 줄은 `lessonList`가 그린다(강의 자료를 이 파일이 부르지 않게)
 */
export function MethodScreen({
  m,
  ctx,
  onBack,
  layout,
  lessonList,
  head,
  aside,
  variant,
  lessonRow,
}: {
  m: MapMethod;
  ctx: MapCtx;
  onBack: () => void;
  layout: ScreenLessons;
  lessonList: (
    ids: readonly string[],
    place: "front" | "step" | "tail",
  ) => ReactNode;
  /** 띠 아래 강의에 딸린 것(먼저 배우면 좋아요·연습) */
  head?: ReactNode;
  /** 「공식 n개 · n수」 옆 값(강 진도 숫자) */
  aside?: ReactNode;
  /** 꼴 시안(고르기 전, `?v=`). 없으면 지금 꼴 */
  variant?: ScreenVariant | undefined;
  /** 시안이 쓰는 강 줄 하나 */
  lessonRow?: (id: string, look: LessonRowLook) => ReactNode;
}) {
  const one = { ...ctx, selected: [m] };
  let step = 0;
  if (variant && lessonRow)
    return (
      <section
        className="flex min-w-0 flex-col gap-3"
        data-method-screen={m.id}
        data-screen-variant={variant}
      >
        <MethodHead m={m} onBack={onBack} aside={aside} />
        {variant !== "a" && <Strip m={m} ctx={ctx} />}
        {head}
        <MethodSteps
          variant={variant}
          m={m}
          ctx={one}
          layout={layout}
          row={lessonRow}
        />
      </section>
    );
  return (
    <section className="flex min-w-0 flex-col gap-3" data-method-screen={m.id}>
      <MethodHead m={m} onBack={onBack} aside={aside} />
      <Strip m={m} ctx={ctx} />
      {head}
      {lessonList(layout.front, "front")}
      <ol className="flex flex-col" data-method-steps>
        {layout.groups.map((g) => (
          <li
            key={g.edges[0]?.id}
            className="flex flex-col"
            data-step-group={g.edges.map((e) => e.id).join(" ")}
          >
            <ol className="flex flex-col">
              {g.edges.map((e) => (
                <StepRow
                  key={e.id}
                  e={e}
                  i={step++}
                  m={m}
                  ctx={ctx}
                  one={one}
                />
              ))}
            </ol>
            {lessonList(g.lessons, "step")}
          </li>
        ))}
      </ol>
      {lessonList(layout.tail, "tail")}
    </section>
  );
}

/** 해법 화면 머리: 돌아가기, 이름(과 둘째 이름), 공식 수·수, 진도 숫자 */
function MethodHead({
  m,
  onBack,
  aside,
}: {
  m: MapMethod;
  onBack: () => void;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="rounded-md border border-white/20 px-2.5 py-1 text-sm"
        data-method-back
      >
        ← 해법 목록
      </button>
      {/* 둘째 이름은 이름 옆에 작게, 휴대폰 320에서도 한 줄(2026-11-28 사용자 「두 줄이라 어색」, docs/47 16-38).
            글꼴이 다른 기기에서도 한 줄이게 휴대폰 폭에서는 한 단계 작게 써 폭을 넉넉히 남기고, 360px 아래에서는 별칭을
            숨긴다(별칭이라 빠져도 된다, 사용자가 정한 차례 ③. CI 리눅스 글꼴 320px에서 여유가 모자랐다). 이름과 별칭을
            합쳐 긴 것(LONG_HEAD 넘게, 「처음 맞추기(코너 방향 먼저) 신광사 해법」)은 400px 아래에서 숨긴다: 360·390에서
            이 맥 여유가 20%·27%뿐이었다(2026-11-29, docs/47 16-39) */}
      <h2 className="flex flex-none flex-wrap items-baseline gap-x-2 break-keep font-semibold text-lg sm:text-xl">
        <span style={{ color: METHOD_COLOR[m.id] }}>{m.title}</span>
        <MethodAlias
          m={m}
          className={cn(
            "hidden text-xs sm:text-sm",
            longHead(m) ? "min-[400px]:inline" : "min-[360px]:inline",
          )}
        />
      </h2>
      <span className="flex items-baseline gap-2">
        <Totals m={m} />
        {aside}
      </span>
    </div>
  );
}

/** 해법 화면의 걸음 줄 하나(번호·끝 모습 그림·이름·공식 수와 기록), 앞 걸음에서 들어오는 화살표 */
function StepRow({
  e,
  i,
  m,
  ctx,
  one,
}: {
  e: MapEdge;
  i: number;
  m: MapMethod;
  ctx: MapCtx;
  one: MapCtx;
}) {
  const id = e.id;
  const href = hrefOf(e, m, ctx);
  const progress = edgeProgress(e, m, ctx.progress, ctx.courseOf);
  const lit = cellLit(false, progress);
  const body = (
    <>
      {/* 걸음 번호는 두지 않는다: 바로 아래 강 줄의 강 번호(n강)와 번호가 둘이 되어 헷갈린다. 차례는 화살표로 보인다 */}
      <span
        className={cn("shrink-0", CUBE_CELL, !lit && DIM)}
        data-step-lit={lit ? "lit" : "dim"}
      >
        <NodeCube id={e.to} settings={ctx.settings} px={56} method={m} />
      </span>
      <span className="flex min-w-0 flex-col break-keep text-[11px] leading-tight wrap-anywhere">
        <span className="font-medium text-sm">
          {e.title} → {nodeById(e.to).title}
          <ProgressSr p={progress} />
        </span>
        <EdgeLines e={e} ctx={one} full />
      </span>
    </>
  );
  return (
    <li key={id}>
      {i > 0 && (
        // 이 걸음으로 들어오는 화살표: 배우는 중부터 해법 색
        <span aria-hidden className="flex py-0.5 pl-[32px]">
          <StepArrow
            dir="down"
            color={METHOD_COLOR[m.id]}
            lit={arrowLit(progress)}
          />
        </span>
      )}
      {href ? (
        <a
          href={href}
          onClick={toggleClick(e.jump, ctx)}
          aria-expanded={e.jump ? !!ctx.fin : undefined}
          className="flex items-center gap-2 rounded-lg bg-neutral-800/70 px-2 py-1.5 hover:bg-neutral-800"
          data-edge={id}
        >
          {body}
        </a>
      ) : (
        <div
          className="flex items-center gap-2 rounded-lg bg-neutral-800/40 px-2 py-1.5 opacity-70"
          data-edge={id}
          aria-disabled
        >
          {body}
        </div>
      )}
      {e.jump && ctx.fin && (
        <div className="py-1 pl-[72px]">
          <FinishPanel ctx={ctx} />
        </div>
      )}
      {loopsAt(m, e.to, ctx).length > 0 && (
        <span className="flex flex-wrap gap-2 py-1 pl-[72px]">
          {loopsAt(m, e.to, ctx).map((d) => (
            <LoopChip key={d.loop.kind} d={d} ctx={ctx} />
          ))}
        </span>
      )}
    </li>
  );
}
