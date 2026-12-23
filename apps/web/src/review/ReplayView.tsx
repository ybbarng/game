"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { SuitMark, SuitText } from "@/components/SuitText";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { RichText } from "@/components/tutorial/RichText";
import type { Commentary, Verdict } from "@/game/kit";
import { cn } from "@/lib/cn";

import { CardChip } from "./CardChip";
import { VERDICT_LABEL } from "./commentary";
import { boardExpert, stepSeed } from "./expert-move";
import type { Replayed } from "./replay";
import type { ReplayHost } from "./replay-host";
import { showStep, stepForward } from "./replay-step";
import type { AnyKit, ReplayTable } from "./replay-table";
import type { RoundSpan } from "./rounds";

const SUITS = ["S", "H", "D", "C"] as const;

/**
 * 다시 보기: 게임 화면을 그대로 쓰고, 위에 앞뒤로 움직이는 단추와 상황판(모든 패·나온 카드)을 얹는다.
 * 게임마다 다른 것(화면·상태 붙이기·손패·나온 카드)은 `table`(마이티·하트·원카드)이 맡는다.
 * 키트가 그 걸음의 고유 사건 글(`review.stepNotes`)을 주면 막대 아래 한 줄에 보인다
 */
export function ReplayView({
  table,
  replayed,
  seat,
  seatNames,
  spans,
  startIndex,
  name,
  onExit,
  log,
}: {
  table: ReplayTable;
  replayed: Replayed<unknown, unknown>;
  /** 행동 기록(다음 수를 고수의 수와 견준다) */
  log: readonly { seat: number; action: unknown }[];
  seat: number;
  seatNames: string[] | null;
  spans: readonly RoundSpan[];
  startIndex: number;
  name: (seat: number) => string;
  onExit: () => void;
}) {
  const { kit } = table;
  const host = useRef<ReplayHost<
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown
  > | null>(null);
  const [index, setIndex] = useState(startIndex);
  const [playing, setPlaying] = useState(false);
  const [board, setBoard] = useState(false);
  /** 다른 사람 손패를 앞면으로 펼친다 */
  const [reveal, setReveal] = useState(false);
  /** 기록을 화면 상태에 붙인 뒤에 게임 화면을 그린다(화면 크기 재기가 첫 그림에 붙는다) */
  const [ready, setReady] = useState(false);
  const last = replayed.states.length - 1;
  const idle = table.useIdle();
  const compact = useNarrowPortrait();
  const bar = useBarBottom();

  const jump = useCallback(
    (i: number) => {
      const next = showStep(table, replayed, seat, seatNames, i);
      host.current = next;
      setIndex(next.index);
    },
    [table, replayed, seat, seatNames],
  );

  const forward = useCallback(() => {
    const next = host.current
      ? stepForward(table, host.current, replayed, seatNames)
      : null;
    if (!next) {
      setPlaying(false);
      return;
    }
    host.current = next;
    setIndex(next.index);
  }, [table, replayed, seatNames]);

  // 처음 열 때 그 걸음으로 간다.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    jump(startIndex);
    setReady(true);
  }, [jump, startIndex]);

  // 재생: 화면이 사건을 다 보여 주면 다음 걸음. 보여 줄 사건이 없는 걸음(「다음 판」)이나 원카드처럼 화면이 내내 쉬고
  // 있으면 `idle`이 바뀌지 않으므로 걸음이 바뀔 때마다 다시 건다
  // biome-ignore lint/correctness/useExhaustiveDependencies: index는 다시 거는 때를 정한다
  useEffect(() => {
    if (!playing || !idle) return;
    const timer = setTimeout(forward, table.pauseMs);
    return () => clearTimeout(timer);
  }, [playing, idle, index, forward, table.pauseMs]);

  const span =
    [...spans].reverse().find((s) => s.start <= index) ?? spans[0] ?? null;
  const nextSpan = spans.find((s) => s.start > index) ?? null;
  const state = replayed.states[index];
  const openHands =
    reveal && state !== undefined
      ? // 기록의 카드 문자열은 엔진 카드 그대로다.
        table.hands(state).map((hand) => kit.review.sortHand(state, hand))
      : null;
  // 그 걸음의 고유 사건 글. 키트가 주면 줄을 늘 두어(빈 걸음도) 걸음마다 판 높이가 바뀌지 않게 한다
  const notes = kit.review.stepNotes
    ? kit.review.stepNotes(replayed.events[index] ?? [], name)
    : null;
  const Table = table.Table;

  return (
    <div className="relative min-h-dvh bg-black">
      {ready && (
        <Table onExit={onExit} openHands={openHands} topInset={bar.bottom} />
      )}
      <div className="pointer-events-none fixed inset-x-0 top-3.5 z-[400] flex flex-col items-center gap-1 px-2">
        <div
          ref={bar.ref}
          className="pointer-events-auto flex max-w-full flex-col items-center gap-1 rounded-2xl bg-black/85 px-2 py-1.5 text-sm shadow-2xl"
        >
          <div
            role="toolbar"
            aria-label="다시 보기"
            className="flex flex-wrap items-center justify-center gap-1"
          >
            <span className="px-1 text-amber-200 text-xs">
              다시 보기{span ? ` · ${span.number}판` : ""} · {index}/{last}
            </span>
            <Ctl
              label="판 처음"
              onClick={() =>
                jump(
                  span && index > span.start
                    ? span.start
                    : ([...spans].reverse().find((s) => s.start < index)
                        ?.start ?? 0),
                )
              }
            >
              ⏮
            </Ctl>
            <Ctl
              label="한 걸음 뒤로"
              onClick={() => {
                setPlaying(false);
                jump(index - 1);
              }}
            >
              ◀
            </Ctl>
            <Ctl
              label="한 걸음 앞으로"
              onClick={() => {
                setPlaying(false);
                forward();
              }}
            >
              ▶
            </Ctl>
            <Ctl
              label="다음 판"
              onClick={() => nextSpan && jump(nextSpan.start)}
              disabled={!nextSpan}
            >
              ⏭
            </Ctl>
            {/* 한 걸음씩과 헷갈리지 않게 자동 재생은 따로 글자로 둔다 */}
            <Ctl
              label={playing ? "자동 재생 멈추기" : "자동 재생"}
              onClick={() => setPlaying((p) => !p)}
              active={playing}
            >
              {playing ? "⏸ 멈춤" : "자동 재생"}
            </Ctl>
            <ToggleSwitch
              on={reveal}
              onChange={setReveal}
              aria-label="모든 패 보기"
              title="모든 패 보기"
              className="rounded-lg bg-white/10 px-2 py-1 font-semibold hover:bg-white/20"
            >
              패 보기
            </ToggleSwitch>
            <Ctl
              label="상황판"
              onClick={() => {
                // 세로 휴대폰 상황판은 손패 목록을 빼고, 손패는 자리 판 아래에 펼쳐 본다.
                if (!board && compact) setReveal(true);
                setBoard((b) => !b);
              }}
              active={board}
              expanded={board}
            >
              상황판
            </Ctl>
            {/* 좁은 화면에서는 이 막대가 위 상태 줄을 덮으므로 나가기를 여기에도 둔다 */}
            <Ctl label="다시 보기 나가기" onClick={onExit}>
              ✕
            </Ctl>
          </div>
          {notes && (
            <p
              data-replay-notes
              role="status"
              aria-label="이 걸음에 일어난 일"
              title={notes.join(" · ")}
              className="h-5 max-w-full truncate px-1 text-amber-100 text-xs leading-5"
            >
              {notes.join(" · ")}
            </p>
          )}
        </div>
      </div>
      {board && state !== undefined && (
        <Board
          state={state}
          name={name}
          seat={seat}
          table={table}
          index={index}
          next={log[index] ?? null}
          compact={compact}
          after={replayed.states[index + 1] ?? null}
        />
      )}
      {replayed.error && (
        <p className="wrap-anywhere fixed inset-x-0 bottom-2 z-[400] mx-auto w-fit max-w-[92%] break-keep rounded-lg bg-rose-800 px-3 py-1 text-xs">
          {replayed.error}
        </p>
      )}
    </div>
  );
}

function Ctl({
  children,
  label,
  onClick,
  active = false,
  expanded,
  disabled = false,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  /** 판을 여닫는 단추면 열렸는지(`aria-expanded`). 켜고 끄는 단추는 `ToggleSwitch`를 쓴다 */
  expanded?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "min-w-9 rounded-lg px-2 py-1 font-semibold disabled:opacity-30",
        active ? "bg-amber-300 text-black" : "bg-white/10 hover:bg-white/20",
      )}
    >
      {children}
    </button>
  );
}

/**
 * 다음 수 해설과 고수(실력 단계 2)라면 둘 수. 고수의 계산이 무거워 그린 뒤에 한다.
 * 상황판 「고수라면:」은 `boardExpert`가 정한다(까닭은 그 주석).
 * 대국을 돌리는 기기가 넣은 행동(원카드 시간 끝·다시 섞기·외침 등, `kit.hostAction`)은 견주지 않는다(`expert` undefined).
 * 계산 중이면 `expert`는 null, 고를 수 없으면 undefined
 */
function useStepReview(
  kit: AnyKit,
  state: unknown,
  next: { seat: number; action: unknown } | null,
  after: unknown,
  index: number,
  name: (seat: number) => string,
): { commentary: Commentary | null; expert: string | null | undefined } {
  const comparable = next !== null && !kit.hostAction?.(next.action);
  // 어느 걸음의 결과인지 함께 둔다. 걸음을 옮긴 직후 한 번 그릴 동안 앞 걸음 결과가 새 「실제:」 옆에 보이지 않게
  const [result, setResult] = useState<{
    state: unknown;
    next: { seat: number; action: unknown };
    commentary: Commentary | null;
    expert: string | undefined;
  } | null>(null);
  const done =
    result && result.state === state && result.next === next ? result : null;
  useEffect(() => {
    if (!next) return;
    const timer = setTimeout(() => {
      let commentary: Commentary | null = null;
      try {
        commentary = kit.review.explain(
          state,
          next,
          after,
          stepSeed(index),
          name,
        );
      } catch {
        commentary = null;
      }
      let expert: string | undefined;
      if (comparable)
        try {
          const move = boardExpert(kit, state, next, commentary, index);
          if (move !== null) expert = kit.review.describe(move);
        } catch {
          expert = undefined;
        }
      setResult({ state, next, commentary, expert });
    }, 30);
    return () => clearTimeout(timer);
  }, [kit, state, next, after, index, name, comparable]);
  return {
    commentary: done?.commentary ?? null,
    expert: !comparable ? undefined : done ? done.expert : null,
  };
}

/** 상황판: 다음 수와 고수의 수, 점수, 모든 자리의 패와 떨어진 무늬, 이 판에 나온 카드(무늬별) */
function Board({
  state,
  name,
  seat,
  table,
  index,
  next,
  after,
  compact,
}: {
  state: unknown;
  name: (seat: number) => string;
  seat: number;
  table: ReplayTable;
  index: number;
  next: { seat: number; action: unknown } | null;
  after: unknown;
  /** 세로 휴대폰: 아래에 낮게 붙이고, 남의 손패 목록은 빼고(자리 판 아래 펼친 패로 본다) 내 패만 둔다 */
  compact: boolean;
}) {
  const { kit } = table;
  const situation = kit.review.situation(state);
  const { commentary, expert } = useStepReview(
    kit,
    state,
    next,
    after,
    index,
    name,
  );
  const actual = next ? kit.review.describe(next.action) : null;
  const { title: playedTitle, cards: played } = table.played(state);
  // 무늬 없는 카드(조커)는 무늬 줄 뒤에 따로
  const unsuited = played.filter((c) => !SUITS.some((s) => c.startsWith(s)));
  const chip = (c: string) => (
    <CardChip key={c} card={c} {...(table.chip?.(c) ?? {})} />
  );
  return (
    // 오른쪽 위는 게임 화면의 설정 메뉴가 열리는 곳이라 왼쪽에 둔다.
    // 세로 휴대폰은 다른 사람 패와 가운데 턴 카드를 가리지 않게 아래(내 손패 자리)에 낮게 붙인다.
    <aside
      className={cn(
        "wrap-anywhere fixed z-[400] flex flex-col overflow-y-auto break-keep rounded-2xl bg-black/90 text-sm shadow-2xl",
        compact
          ? "inset-x-2 bottom-2 max-h-[40dvh] gap-2 bg-black/95 p-2"
          : "top-28 left-2 max-h-[calc(100dvh-8rem)] w-80 max-w-[calc(100vw-1rem)] gap-3 p-3",
      )}
      aria-label="상황판"
    >
      {next && (
        <section>
          <h3 className="mb-1 font-bold text-white/80 text-xs">
            다음 수 · {name(next.seat)}
          </h3>
          <div
            className={cn(
              "flex text-xs",
              compact ? "flex-wrap gap-x-3" : "flex-col gap-0.5",
            )}
          >
            <span>
              실제: <b>{actual && <SuitText text={actual} />}</b>
            </span>
            {expert !== undefined && (
              <span className="text-white/70">
                고수라면:{" "}
                {expert === null ? (
                  "생각하는 중…"
                ) : (
                  <b
                    className={
                      expert === actual ? "text-sky-300" : "text-amber-200"
                    }
                  >
                    <SuitText text={expert} />
                    {expert === actual ? " (같다)" : ""}
                  </b>
                )}
              </span>
            )}
          </div>
          <Explanation commentary={commentary} compact={compact} />
        </section>
      )}
      {compact && situation.tally.length > 0 && (
        <p className="text-white/70 text-xs">
          {situation.tally
            .map((t) =>
              t.seat !== undefined
                ? `${name(t.seat)} ${t.value}`
                : `${t.label.replace(" 점수 카드", "")} ${t.value}`,
            )
            .join(" · ")}
        </p>
      )}
      {!compact && situation.tally.length > 0 && (
        <section>
          <h3 className="mb-1 font-bold text-white/80 text-xs">점수</h3>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 text-xs">
            {situation.tally.map((t) => (
              <div key={`${t.seat ?? ""}${t.label}`} className="contents">
                <dt className="text-white/60">
                  {t.seat !== undefined ? `${name(t.seat)} ` : ""}
                  {t.label}
                </dt>
                <dd className="text-right tabular-nums">{t.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section>
        {/* 좁은 화면은 제목 줄을 빼서 높이를 줄인다(내 패 줄 앞에 "나"가 있다) */}
        {!compact && (
          <h3 className="mb-1 font-bold text-white/80 text-xs">모든 패</h3>
        )}
        {table.hands(state).map((hand, s) =>
          compact && s !== seat ? null : (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: 자리 번호가 곧 정체다
              key={s}
              className="mb-1 flex flex-wrap items-center gap-0.5"
            >
              <span
                className={cn(
                  "w-14 truncate text-xs",
                  s === seat ? "text-amber-200" : "text-white/60",
                )}
              >
                {name(s)}
              </span>
              {kit.review.sortHand(state, hand).map(chip)}
              {(situation.voids[s] ?? []).length > 0 && (
                <span className="ml-1 rounded bg-rose-900/70 px-1 text-[10px] text-rose-200">
                  <SuitText text={(situation.voids[s] ?? []).join("")} /> 없음
                </span>
              )}
            </div>
          ),
        )}
        {compact &&
          situation.voids.some((v, s) => s !== seat && v.length > 0) && (
            <p className="text-[11px] text-white/60">
              무늬가 없다고 드러난 사람:{" "}
              <SuitText
                text={situation.voids
                  .map((v, s) =>
                    v.length > 0 && s !== seat
                      ? `${name(s)} ${v.join("")}`
                      : null,
                  )
                  .filter(Boolean)
                  .join(", ")}
              />
            </p>
          )}
      </section>
      <section>
        <h3
          className={cn(
            "font-bold text-white/80 text-xs",
            compact ? "sr-only" : "mb-1",
          )}
        >
          {playedTitle}
        </h3>
        {compact && played.length === 0 && (
          <span className="text-white/75 text-xs">아직 없음</span>
        )}
        {SUITS.map((suit) => {
          const cards = played.filter((c) => c.startsWith(suit));
          // 좁은 화면은 빈 무늬 줄을 빼서 높이를 줄인다.
          if (compact && cards.length === 0) return null;
          return (
            <div
              key={suit}
              className="mb-1 flex flex-wrap items-center gap-0.5"
            >
              <span className="w-5 text-white/60">
                <SuitMark suit={suit} />
              </span>
              {cards.length === 0 ? (
                <span className="text-white/75 text-xs">없음</span>
              ) : (
                cards.map(chip)
              )}
            </div>
          );
        })}
        {unsuited.length > 0 && (
          <div className="flex items-center gap-1">
            <span className="w-5" />
            {unsuited.map(chip)}
          </div>
        )}
      </section>
    </aside>
  );
}

const VERDICT_STYLE: Record<Verdict, string> = {
  good: "bg-emerald-500/25 text-emerald-200",
  fine: "bg-sky-500/25 text-sky-200",
  slip: "bg-amber-500/25 text-amber-200",
  bad: "bg-rose-500/30 text-rose-200",
};

/** 걸음 해설: 평가, 상황, 판단과 근거. 좁은 화면에서는 근거를 접어 둔다 */
function Explanation({
  commentary,
  compact,
}: {
  commentary: Commentary | null;
  compact: boolean;
}) {
  if (commentary === null)
    return <p className="mt-2 text-white/75 text-xs">해설을 계산하는 중…</p>;
  const { situation, verdict, reasons } = commentary;
  if (situation.length === 0 && reasons.length === 0) return null;
  if (compact)
    return (
      <details className="mt-1 rounded-xl bg-white/5 p-2 text-xs">
        <summary className="cursor-pointer">
          {verdict && (
            <span
              className={cn(
                "mr-1 rounded-md px-1.5 py-0.5 font-bold",
                VERDICT_STYLE[verdict],
              )}
            >
              {VERDICT_LABEL[verdict]}
            </span>
          )}
          <span className="text-white/70">
            <RichText text={situation[0] ?? ""} />
          </span>
        </summary>
        <div className="mt-1 flex flex-col gap-1">
          {situation.slice(1).map((line) => (
            <p key={line} className="text-white/70">
              <RichText text={line} />
            </p>
          ))}
          {reasons.map((line) => (
            <p key={line} className="leading-snug">
              · <RichText text={line} />
            </p>
          ))}
        </div>
      </details>
    );
  return (
    <div className="mt-2 flex flex-col gap-1 rounded-xl bg-white/5 p-2 text-xs">
      {verdict && (
        <span
          className={cn(
            "w-fit rounded-md px-1.5 py-0.5 font-bold",
            VERDICT_STYLE[verdict],
          )}
        >
          {VERDICT_LABEL[verdict]}
        </span>
      )}
      {situation.map((line) => (
        <p key={line} className="text-white/70">
          <RichText text={line} />
        </p>
      ))}
      {reasons.map((line) => (
        <p key={line} className="leading-snug">
          · <RichText text={line} />
        </p>
      ))}
    </div>
  );
}

/** 세로로 든 좁은 화면(휴대폰)인가 */
/**
 * 다시 보기 막대의 아래 끝(px). 게임 화면은 그 아래에만 그려 막대가 자리 판이나 상태 줄을
 * 가리지 않게 한다(좁은 화면에서는 막대가 두 줄로 접힌다)
 */
function useBarBottom() {
  const ref = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      setBottom(Math.ceil(el.getBoundingClientRect().bottom) + 6);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, bottom };
}

function useNarrowPortrait(): boolean {
  const query = "(max-width: 639px) and (orientation: portrait)";
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    setNarrow(media.matches);
    const onChange = () => setNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}
