"use client";

import { parseFen, squareAt, squareName } from "@game/chess-engine";
import { useRef, useState } from "react";

import { BACK_BUTTON } from "@/components/hit-area";
import { PuzzleScreen, usePuzzleRun } from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";
import { RichText } from "@/components/tutorial/RichText";
import { copula } from "@/lib/josa";

import { useChessStudyProgress } from "../progress";
import {
  explainReading,
  findReading,
  type ReadingAsk,
  type ReadingQuiz,
  type ReadingSet,
  readingAnswers,
  readingHint,
  squaresOf,
} from "../reading";
import { useChessSettings } from "../settings";
import { ChessBoard } from "./ChessBoard";

/*
 * 중반 단원 「판 읽기」 묶음(docs/26 6절): 설명 쪽(글과 판 그림)과 퀴즈(판에서 칸을 누르거나 보기를 고름).
 * 설명은 묶음에 한 번: 묶음의 퀴즈를 하나도 손대지 않았으면 설명부터 보이고, 하나라도 손댔으면 바로 퀴즈를 연다
 * (「설명 보기」로 다시 읽는다). 퀴즈마다 따지면 처음 푸는 묶음에서 퀴즈를 넘길 때마다 설명이 다시 뜬다.
 * 퀴즈 답은 엔진 판정 함수로 정한다(`readingAnswers`).
 */

/** 맞혔을 때 상태 줄에 쓸 이름 */
const ASK_NAME: Record<ReadingAsk["kind"], string> = {
  isolated: "외톨이 폰",
  doubled: "겹친 폰",
  backward: "뒤처진 폰",
  passed: "패스 폰",
  islands: "",
  hole: "구멍",
  "open-file": "열린 줄",
  "half-open-file": "반열린 줄",
  outpost: "전초기지",
  "bad-bishop": "나쁜 비숍",
  "good-bishop": "좋은 비숍",
  "queen-pawn": "정답",
  "rook-pawn": "정답",
  "rook-pawn-race": "정답",
  "draw-defense": "정답",
};

/** 판 읽기 퀴즈 하나 */
export function ChessReadingScreen({
  quizId,
  onExit,
  onOpen,
  review,
}: {
  quizId: string;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const found = findReading(quizId);
  const ids = found?.set.quizzes.map((q) => q.id) ?? [];
  const tried = useChessStudyProgress((s) =>
    ids.some((id) => Boolean(s.records[id])),
  );
  const [reading, setReading] = useState(!tried);
  if (!found) return null;
  if (reading)
    return (
      <ReadingPages
        set={found.set}
        onStart={() => setReading(false)}
        onExit={onExit}
      />
    );
  return (
    <ReadingQuizView
      set={found.set}
      index={found.index}
      quiz={found.quiz}
      onExit={onExit}
      onOpen={onOpen}
      onPages={() => setReading(true)}
      review={review}
    />
  );
}

/** 설명: 쪽마다 글과 판 그림(짚을 칸에 고리). 마지막 쪽에서 퀴즈를 시작한다 */
function ReadingPages({
  set,
  onStart,
  onExit,
}: {
  set: ReadingSet;
  onStart: () => void;
  onExit: () => void;
}) {
  const coordinates = useChessSettings((s) => s.coordinates);
  const [at, setAt] = useState(0);
  const page = set.pages[at] ?? set.pages[0];
  if (!page) return null;
  const last = at === set.pages.length - 1;
  return (
    <main
      data-game="chess"
      className="flex min-h-dvh flex-col items-center gap-3 break-keep bg-[#1c1917] px-4 py-3 text-white wrap-anywhere"
    >
      <header className="flex w-full max-w-xl items-center gap-2 text-sm">
        <button type="button" onClick={onExit} className={BACK_BUTTON}>
          ← 목록
        </button>
        <span className="ml-auto font-semibold">
          {set.title} 설명 {at + 1}/{set.pages.length}
        </span>
      </header>
      <section
        aria-label="설명"
        className="flex w-full max-w-xl flex-col gap-3 rounded-2xl bg-white/5 p-4"
      >
        <h2 className="font-bold text-lg">{page.title}</h2>
        <div className="mx-auto aspect-square w-full max-w-[16rem]">
          <ChessBoard
            board={parseFen(page.fen).board}
            flipped={false}
            legal={[]}
            selected={null}
            onSelect={() => {}}
            onMove={() => {}}
            lastMove={null}
            checkedKing={null}
            coordinates={coordinates}
            marks={squaresOf(page.marks)}
          />
        </div>
        {page.body.map((line) => (
          <p key={line} className="text-sm text-white/85 leading-relaxed">
            <RichText text={line} />
          </p>
        ))}
      </section>
      <div className="flex gap-2">
        {at > 0 && (
          <button
            type="button"
            onClick={() => setAt(at - 1)}
            className="rounded-xl bg-white/10 px-4 py-2"
          >
            이전
          </button>
        )}
        <button
          type="button"
          onClick={() => (last ? onStart() : setAt(at + 1))}
          className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
        >
          {last ? "퀴즈 시작" : "다음"}
        </button>
      </div>
    </main>
  );
}

/** 퀴즈: 고를 칸을 누르거나 보기를 고른다. 판정 함수가 정한 답이면 맞힘 */
function ReadingQuizView({
  set,
  index,
  quiz,
  onExit,
  onOpen,
  onPages,
  review,
}: {
  set: ReadingSet;
  index: number;
  quiz: ReadingQuiz;
  onExit: () => void;
  onOpen: (id: string) => void;
  onPages: () => void;
  review?: ReviewRun | undefined;
}) {
  const coordinates = useChessSettings((s) => s.coordinates);
  const solve = useChessStudyProgress((s) => s.solve);
  const miss = useChessStudyProgress((s) => s.miss);
  const answers = readingAnswers(quiz);
  // 「정답 보기」를 누른 뒤 맞힌 것은 푼 것으로 치지 않는다. usePuzzleRun의 `shown`은 「다시 하기」(restart)에서 지워지므로,
  // 정답을 본 뒤 다시 하기를 눌러 맞혀도 푼 것으로 세지 않게 이 화면에서 따로 남긴다

  const helped = useRef(false);
  const pos = parseFen(quiz.fen);
  const run = usePuzzleRun<string | null, string>({
    initial: () => null,
    judge: (_state, pick) => (answers.includes(pick) ? "solved" : "wrong"),
    apply: (_state, pick) => ({ state: pick, capture: false }),
    explain: () => explainReading(quiz),
    sounds: { move: "beep", capture: "beep" },
    solve: () => {
      if (!helped.current) solve(quiz.id);
    },
    miss: () => miss(quiz.id),
  });
  const { status, state: picked } = run;
  const choices = quiz.choices ?? [];
  const nextId = set.quizzes[index + 1]?.id ?? null;
  const revealed = run.shown !== null;
  const name = ASK_NAME[quiz.ask.kind];
  const solvedName = name || (picked ?? "");

  const pick = (at: number) => {
    if (status !== "play") return;
    const square = squareName(at);
    if (choices.includes(square)) run.play(square);
  };

  return (
    <PuzzleScreen
      game="chess"
      setTitle={set.title}
      index={index}
      total={set.quizzes.length}
      boardClassName="aspect-square w-[min(100%,calc(100dvh-18rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]"
      board={
        <ChessBoard
          board={pos.board}
          flipped={pos.turn === "b"}
          legal={[]}
          selected={
            picked && choices.includes(picked) ? squareAt(picked) : null
          }
          onSelect={() => {}}
          onMove={() => {}}
          lastMove={null}
          checkedKing={null}
          coordinates={coordinates}
          marks={quiz.marked ? squaresOf(choices) : null}
          hint={
            revealed && answers[0] && choices.length > 0
              ? { from: squareAt(answers[0]), to: squareAt(answers[0]) }
              : null
          }
          onPick={pick}
        />
      }
      status={status}
      prompt={
        revealed
          ? `${quiz.question} 정답은 ${copula(answers.join("·"))}.`
          : quiz.question
      }
      waitingText=""
      solvedText={`${copula(solvedName)}!`}
      wrongText="아니에요."
      wrongHint={readingHint(quiz.ask)}
      shown={revealed}
      explain={run.explain}
      canHint={false}
      onHint={() => {}}
      onReveal={() => {
        helped.current = true;
        run.reveal(answers[0] ?? "");
      }}
      onRestart={() => run.restart()}
      onNext={nextId ? () => onOpen(nextId) : null}
      onExit={onExit}
      review={review}
      extraButtons={
        <>
          {quiz.options?.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => run.play(option)}
              className="rounded-xl bg-white/15 px-4 py-2 font-semibold"
            >
              {option}
            </button>
          ))}
          <button
            type="button"
            onClick={onPages}
            className="rounded-xl bg-white/10 px-4 py-2"
          >
            설명 보기
          </button>
        </>
      }
    />
  );
}
