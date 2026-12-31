"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { BACK_BUTTON } from "@/components/hit-area";
import { KeepJosa } from "@/components/KeepJosa";
import { LiveBox } from "@/components/LiveBox";
import { type Outcome, RoundOutcome } from "@/components/RoundOutcome";
import { SAFE_PY3_PX4 } from "@/components/safe-area";
import { RichText } from "@/components/tutorial/RichText";
import type { Cue } from "@/game/sound";
import { playUiCue } from "@/game/ui-sound";
import { cn } from "@/lib/cn";

import { nextButton, type ReviewRun } from "./review-run";

/*
 * 수 배우기 문제 화면의 공통 틀(docs/23). 장기·체스·바둑이 함께 쓴다.
 * - `usePuzzleRun`: 문제 하나를 푸는 흐름(내 수 판정 → 상대 응수 → 풀었나/틀렸나, 진행 기록)
 * - `PuzzleScreen`: 머리줄·판 자리·상태 줄·해설·단추(힌트, 정답 보기, 다시 하기, 다음 문제)
 * 게임마다 다른 것(판 그림, 수 판정, 상대 응수, 해설)은 넘겨받는다.
 */

/** `stuck`은 상대가 받는 수를 두지 못해 더 이어 갈 수 없는 상태다. 까닭을 알리고 「다시 하기」를 보인다 */
export type PuzzleStatus = "play" | "waiting" | "stuck" | "wrong" | "solved";

const STUCK_TEXT = "상대가 받는 수를 두지 못했어요. 다시 풀어 주세요.";

/** 상대가 받는 수를 보이기 전에 잠깐 기다린다 */
const REPLY_MS = 600;

/** 수를 둔 결과: 새 판과 잡았는지(소리) */
export interface Applied<S> {
  state: S;
  capture: boolean;
}

/** 수를 둘 때 내는 소리. 게임마다 다르다(바둑은 돌 소리) */
export interface MoveSounds {
  /** 그냥 둘 때 */
  move: Cue;
  /** 잡을 때 */
  capture: Cue;
}

/** 넘기지 않으면 쓰는 기물 소리(장기·체스) */
const PIECE_SOUNDS: MoveSounds = { move: "piece", capture: "capture" };

/** 둔 수 하나의 소리를 낸다 */
export function playMoveCue(
  sounds: MoveSounds | undefined,
  capture: boolean,
): void {
  const s = sounds ?? PIECE_SOUNDS;
  playUiCue(capture ? s.capture : s.move);
}

export interface PuzzleRules<S, M> {
  /** 문제 처음 판 */
  initial: () => S;
  /** 내 수 판정. `step`은 지금까지 둔 내 수 */
  judge: (state: S, move: M, step: number) => "solved" | "next" | "wrong";
  /** 내 수를 둔다. 둘 수 없으면 null */
  apply: (state: S, move: M) => Applied<S> | null;
  /** 상대가 받는다. 받은 수(판에 보일 것)와 새 판. 고수 계산을 워커에서 하면 Promise로 돌려준다 */
  reply?: (
    state: S,
  ) =>
    | (Applied<S> & { move: M | null })
    | null
    | Promise<(Applied<S> & { move: M | null }) | null>;
  /** 푼 뒤 해설. 둔 수 앞의 판과 둔 수로 만든다 */
  explain: (before: S, move: M) => string[];
  /** 수 소리. 없으면 기물 소리(`piece`·`capture`) */
  sounds?: MoveSounds;
  /**
   * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 내 수). 정답 보기로 넘긴 수를 둔 뒤 매 수 이것으로 고른다.
   * 없거나 null이면 보일 수가 없다
   */
  guide?: (state: S, step: number) => M | null;
  /** 진행 기록 */
  solve: () => void;
  miss: () => void;
}

/** 문제 하나를 푸는 흐름. 판 그림은 부르는 쪽이 그린다 */
export function usePuzzleRun<S, M>(rules: PuzzleRules<S, M>) {
  const [state, setState] = useState<S>(rules.initial);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<PuzzleStatus>("play");
  const [lastMove, setLastMove] = useState<M | null>(null);
  const [explain, setExplain] = useState<string[]>([]);
  // 정답 보기: 누른 판과 그 판에서 보인 수. 그 판을 지나면 `guide`가 매 수 다음 수를 고른다
  const [revealed, setRevealed] = useState<{ at: S; move: M } | null>(null);
  const [missed, setMissed] = useState(false);
  // 상대 응수는 늘 마지막으로 받은 규칙으로 둔다(다시 그릴 때마다 기다림이 처음부터 시작하지 않게).
  const latest = useRef(rules);
  latest.current = rules;
  const hasReply = Boolean(rules.reply);

  // 상대가 받는다. 받는 수를 바로 세기 시작하고(워커), 잠깐 기다린 뒤와 답이 온 뒤 중 늦은 때에 둔다.
  // 그사이 다시 하기·정답 보기로 판이 바뀌면 그 답은 버린다.
  useEffect(() => {
    if (status !== "waiting") return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = (async () => latest.current.reply?.(state) ?? null)();
    const pause = new Promise<void>((done) => {
      timer = setTimeout(done, REPLY_MS);
    });
    const stop = (why: unknown) => {
      if (!live) return;
      console.error("받는 수를 두지 못했다", why);
      setStatus("stuck");
    };
    Promise.all([answer, pause]).then(([reply]) => {
      if (!live) return;
      if (!reply) return stop("둘 수 없는 수를 골랐다");
      setState(reply.state);
      if (reply.move !== null) {
        setLastMove(reply.move);
        playMoveCue(latest.current.sounds, reply.capture);
      }
      setStep((i) => i + 1);
      setStatus("play");
    }, stop);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [status, state]);

  // 정답 보기 뒤 지금 둘 수: 누른 판에서는 넘긴 수, 그 뒤로는 내 차례마다 `guide`가 고른 수
  const shown = useMemo(() => {
    if (!revealed || status !== "play") return null;
    if (state === revealed.at) return revealed.move;
    return latest.current.guide?.(state, step) ?? null;
  }, [revealed, status, state, step]);

  /** 처음 판으로 돌린다. 돌린 판을 돌려준다 */
  const reset = () => {
    const first = rules.initial();
    setState(first);
    setStep(0);
    setStatus("play");
    setLastMove(null);
    setExplain([]);
    setRevealed(null);
    return first;
  };
  const restart = () => {
    reset();
  };

  /** 틀림 기록: 한 번 풀 때 처음 틀린 것만 남긴다(판에 두기 전 고르기 단계의 틀림도 이것으로) */
  const noteMiss = () => {
    if (missed) return;
    rules.miss();
    setMissed(true);
  };

  const play = (move: M) => {
    const verdict = rules.judge(state, move, step);
    const done = rules.apply(state, move);
    if (!done) return;
    const before = state;
    setState(done.state);
    setLastMove(move);
    playMoveCue(rules.sounds, done.capture);
    if (verdict === "solved") {
      setExplain(rules.explain(before, move));
      setStatus("solved");
      playUiCue("win");
      // 정답 보기를 누른 뒤 푼 것은 푼 것으로 치지 않는다.
      if (!revealed) rules.solve();
    } else if (verdict === "next") {
      if (hasReply) setStatus("waiting");
      else setStep((i) => i + 1);
    } else {
      setStatus("wrong");
      playUiCue("invalid");
      noteMiss();
    }
  };

  /**
   * 정답 보기: 처음 판으로 돌려 `answer`를 보인다. `fromHere`면 처음 판으로 돌리지 않고 지금 판에서 보인다.
   * 그 수를 둔 뒤로는 `guide`가 매 수 다음 수를 고른다
   */
  const reveal = (answer: M, fromHere = false) => {
    setRevealed({ at: fromHere ? state : reset(), move: answer });
  };

  return {
    state,
    step,
    status,
    lastMove,
    explain,
    /** 정답 보기 뒤 지금 둘 수(내 차례가 아니거나 보일 수가 없으면 null) */
    shown,
    /** 정답 보기를 눌렀나(다시 하기 전까지) */
    revealed: revealed !== null,
    play,
    restart,
    reveal,
    noteMiss,
  };
}

/**
 * 정답 보기 단추 이름과, 그 단추를 누른 뒤 푼 문제의 요약 글. 단추 이름은 이 표에서만 고른다
 * (엔드게임 연습은 「수 보기」)
 */
export const REVEAL_SUMMARY = {
  "정답 보기": "정답을 본 뒤 풀었어요. 다음에 다시 풀어 보세요.",
  "수 보기": "수를 본 뒤 풀었어요. 다음에 다시 풀어 보세요.",
} as const;

/** 정답 보기 단추 이름 */
export type RevealLabel = keyof typeof REVEAL_SUMMARY;

/** 문제 화면 틀: 머리줄, 판, 상태 줄, 해설, 단추 */
export function PuzzleScreen({
  game,
  setTitle,
  index,
  total,
  board,
  boardClassName,
  status,
  prompt,
  waitingText,
  solvedText,
  wrongText,
  wrongHint,
  shown,
  explain,
  canHint,
  onHint,
  hintText = null,
  onReveal,
  onRestart,
  onNext,
  onExit,
  extraButtons,
  review,
  revealLabel = "정답 보기",
  stage,
}: {
  /** `data-game` 값(게임마다 판 색 등) */
  game: string;
  setTitle: string;
  /** 묶음 안 번호(0부터) */
  index: number;
  total: number;
  board: ReactNode;
  /** 판 자리 크기(게임마다 판 비율이 다르다) */
  boardClassName: string;
  status: PuzzleStatus;
  prompt: string;
  waitingText: string;
  solvedText: string;
  wrongText: string;
  wrongHint: string;
  /** 정답 보기를 눌렀나 */
  shown: boolean;
  explain: readonly string[];
  /** 힌트 단추를 보일까(첫 수에서만) */
  canHint: boolean;
  onHint: () => void;
  /** 「힌트」가 판의 자리 대신 글로 알려 주면 그 글(누르기 전에는 null). 상태 줄 밑에 보인다 */
  hintText?: string | null;
  onReveal: () => void;
  onRestart: () => void;
  /** 다음 문제. 묶음 끝이면 null */
  onNext: (() => void) | null;
  onExit: () => void;
  /** 판 밑에 더 둘 단추(바둑 쉬기 등) */
  extraButtons?: ReactNode;
  /** 「오늘 복습」으로 연 문제면 복습 줄(머리줄 차례, 푼 뒤 다음 문제) */
  review?: ReviewRun | undefined;
  /** 「정답 보기」 단추 이름(엔드게임 연습은 「수 보기」) */
  revealLabel?: RevealLabel;
  /**
   * 수를 두기 전에 먼저 푸는 단계(바둑 유가무가·큰 눈의 판단 고르기). 있으면 상태 줄 밑에 보이고,
   * 그동안 힌트·정답 보기 단추는 숨긴다
   */
  stage?: ReactNode;
}) {
  const next = nextButton(review, onNext, onExit, "다음 문제");
  const outcome: Outcome | null =
    status === "solved" ? "win" : status === "wrong" ? "loss" : null;
  const statusText =
    status === "solved"
      ? solvedText
      : status === "wrong"
        ? wrongText
        : status === "waiting"
          ? waitingText
          : status === "stuck"
            ? STUCK_TEXT
            : prompt;
  return (
    <main
      data-game={game}
      className={`flex min-h-dvh flex-col items-center gap-3 break-keep bg-[#1c1917] px-4 py-3 text-white wrap-anywhere split:grid split:grid-cols-[auto_minmax(0,18rem)] split:grid-rows-[auto_auto_1fr] split:content-center split:justify-center split:gap-x-6 ${SAFE_PY3_PX4}`}
    >
      <header className="flex w-full max-w-xl items-center gap-2 text-sm split:col-start-2 split:row-start-1">
        <button type="button" onClick={onExit} className={BACK_BUTTON}>
          ← 목록
        </button>
        <span className="ml-auto font-semibold">
          {review
            ? `오늘 복습 ${review.index + 1}/${review.total}`
            : `${setTitle} ${index + 1}/${total}`}
        </span>
      </header>

      <div
        className={cn(
          "max-w-xl split:col-start-1 split:row-span-3 split:row-start-1",
          boardClassName,
        )}
      >
        {board}
      </div>

      <div className="flex w-full max-w-xl flex-col items-center gap-3 split:col-start-2 split:row-start-2">
        <RoundOutcome
          outcome={outcome}
          status={statusText}
          summary={
            status === "solved"
              ? shown
                ? REVEAL_SUMMARY[revealLabel]
                : "맞혔어요!"
              : status === "wrong"
                ? wrongHint
                : undefined
          }
        />
        <LiveBox className="text-center text-sm text-white/80">
          {status === "play" && hintText && <KeepJosa text={hintText} />}
        </LiveBox>
        {stage}
        {status === "solved" && explain.length > 0 && (
          <ul className="w-full list-inside list-disc rounded-xl bg-white/5 p-3 text-sm text-white/85">
            {explain.map((line) => (
              <li key={line}>
                <RichText text={line} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {status === "play" && !stage && extraButtons}
          {status === "play" && !stage && !shown && canHint && (
            <button
              type="button"
              onClick={onHint}
              className="rounded-xl bg-white/10 px-4 py-2"
            >
              힌트
            </button>
          )}
          {(status === "wrong" || status === "play") && !stage && (
            <button
              type="button"
              onClick={onReveal}
              className="rounded-xl bg-white/10 px-4 py-2"
            >
              {revealLabel}
            </button>
          )}
          {(status === "wrong" || status === "stuck") && (
            <button
              type="button"
              onClick={onRestart}
              className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
            >
              다시 하기
            </button>
          )}
          {status === "solved" && (
            <button
              type="button"
              onClick={next.onClick}
              className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
            >
              {next.label}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

/** 묶음 목록에서 문제 하나를 찾는다 */
export function findInSets<P extends { id: string }>(
  sets: readonly { title: string; puzzles: readonly P[] }[],
  id: string,
) {
  for (const set of sets) {
    const index = set.puzzles.findIndex((p) => p.id === id);
    if (index >= 0) return { set, index, puzzle: set.puzzles[index] as P };
  }
  return null;
}
