"use client";

import {
  type BadukState,
  legalPoints,
  pointAt,
  step,
} from "@game/baduk-engine";
import { useState } from "react";
import { Quiz } from "@/components/learn/Quiz";
import {
  findInSets,
  PuzzleScreen,
  usePuzzleRun,
} from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";
import {
  captureMidHint,
  captureMidHintText,
  capturePrompt,
  captureWrong,
  captureWrongText,
} from "../capture-words";
import { ENDGAME_TEXT, endgameWrong, labelsLeft } from "../endgame-wrong";
import { useBadukStudyProgress } from "../progress";
import {
  CAPTURE_FOLLOW,
  CAPTURE_TEXT,
  eyesFollow,
  eyesHint,
  KO_FIGHT_TEXT,
  KO_RETAKE_MISS,
  LIFE_WRONG,
  lifeHint,
  RACE_APPLY_TEXT,
  RACE_APPLY_WRONG,
  RACE_EYES_TEXT,
  RACE_TEXT,
} from "../puzzle-words";
import {
  BADUK_PUZZLE_SETS,
  type BadukPuzzle,
  type BadukPuzzleSet,
} from "../puzzles";
import { eyesJudgment, eyesQuestions } from "../race-eyes-quiz";
import { nextMove } from "../reveal";
import {
  defenseFor,
  isPlayOutRace,
  judgeEyesMove,
  judgeMove,
  judgeRaceApply,
  koPointOf,
  PUZZLE_SIZE,
  puzzleState,
  type RaceWrong,
  solutionOf,
  targetOf,
  targetsOf,
} from "../study";
import { explainSolved } from "../study-explain";
import { BadukBoard } from "./BadukBoard";

/** 유가무가·큰 눈 판단 고르기의 맞음·틀림 말 */
const JUDGE_FEEDBACK = { right: "맞았어요.", wrong: "다시 세어 봐요." };

/** 바둑 문제 하나. 흑이 둔다 */
export function BadukPuzzleScreen({
  puzzleId,
  onExit,
  onOpen,
  review,
}: {
  puzzleId: string;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const found = findInSets<BadukPuzzle>(BADUK_PUZZLE_SETS, puzzleId);
  if (!found) return null;
  return (
    <BadukPuzzleRun
      set={found.set as BadukPuzzleSet}
      index={found.index}
      puzzle={found.puzzle}
      onExit={onExit}
      onOpen={onOpen}
      review={review}
    />
  );
}

function BadukPuzzleRun({
  set,
  index,
  puzzle,
  onExit,
  onOpen,
  review,
}: {
  set: BadukPuzzleSet;
  index: number;
  puzzle: BadukPuzzle;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const solve = useBadukStudyProgress((s) => s.solve);
  const miss = useBadukStudyProgress((s) => s.miss);
  const [aim, setAim] = useState<number | null>(null);
  const [placed, setPlaced] = useState(0);
  // 수상전 응용: 마지막 틀린 수의 까닭(화면 글을 고른다)
  const [raceWrong, setRaceWrong] = useState<RaceWrong>("lose");
  // 유가무가·큰 눈: 마지막 틀린 수를 두기 앞 판의 도움말
  const [eyesMiss, setEyesMiss] = useState("");
  // 따내기: 마지막 틀린 수의 글
  const [captureMiss, setCaptureMiss] = useState({ text: "", hint: "" });
  // 유가무가·큰 눈: 판단 고르기를 맞혔나
  const [judgedOk, setJudgedOk] = useState(false);
  const eyes =
    puzzle.kind === "race" && puzzle.eyes
      ? { ...puzzle, eyes: puzzle.eyes }
      : null;
  const judgment = eyes ? eyesJudgment(eyes) : null;
  const run = usePuzzleRun<BadukState, number>({
    initial: () => puzzleState(puzzle),
    sounds: { move: "stone", capture: "badukCapture" },
    judge: (state, move, at) => {
      if (puzzle.kind === "capture") {
        const verdict = judgeMove(puzzle, state, move, at);
        if (verdict === "wrong")
          setCaptureMiss({
            text: captureWrongText(
              captureWrong(puzzle, state, move, at),
              puzzle.within - at,
              at,
            ),
            hint:
              at === 0
                ? CAPTURE_TEXT[puzzle.theme].hint
                : captureMidHintText(
                    captureMidHint(puzzle, state, at),
                    targetsOf(puzzle).length > 1,
                  ),
          });
        return verdict;
      }
      if (puzzle.kind !== "race" || !isPlayOutRace(puzzle))
        return judgeMove(puzzle, state, move, at);
      const judged = puzzle.eyes
        ? judgeEyesMove(puzzle, state, move, at)
        : judgeRaceApply(puzzle, state, move, at);
      if (judged.reason) {
        setRaceWrong(judged.reason);
        setEyesMiss(eyesHint(puzzle, state.board));
      }
      return judged.verdict;
    },
    apply: (state, move) => {
      const result = step(state, 0, { type: "place", at: move });
      if (!result.ok) return null;
      setPlaced((n) => n + 1);
      return {
        state: result.state,
        capture: result.state.prisoners[1] > state.prisoners[1],
      };
    },
    reply: (state) => {
      const answer = defenseFor(puzzle, state, placed - 1);
      const result = step(state, 1, answer);
      if (!result.ok) return null;
      return {
        state: result.state,
        move: answer.type === "place" ? answer.at : null,
        capture: result.state.prisoners[2] > state.prisoners[2],
      };
    },
    explain: (before, move) =>
      explainSolved(puzzle, before.board, move, placed + 1),
    guide: (state, at) => nextMove(puzzle, state, at),
    solve: () => solve(puzzle.id),
    miss: () => miss(puzzle.id),
  });
  const { state, status, shown } = run;
  const nextId = set.puzzles[index + 1]?.id ?? null;
  const answer = solutionOf(puzzle);
  const target = targetOf(puzzle);

  const legal = status === "play" ? legalPoints(state) : [];
  // 정답 보기 뒤에는 보인 자리 하나만 겨누고 둔다: 겨눔은 늘 그 자리이고, 다른 자리 겨눔(손가락·화살표)은 받지 않는다
  const aimAt = shown ?? aim;
  const aimTo = (at: number | null) => {
    if (shown === null) setAim(at);
  };
  const place = (at: number) => {
    if (shown !== null && at !== shown) return;
    setAim(null);
    run.play(at);
  };
  const capture = puzzle.kind === "capture" ? CAPTURE_TEXT[puzzle.theme] : null;
  const ko = puzzle.kind === "kofight" ? KO_FIGHT_TEXT[puzzle.mode] : null;
  const koMiss = ko && run.step > 0 ? KO_RETAKE_MISS : ko;
  const endgame = puzzle.kind === "endgame" ? ENDGAME_TEXT[puzzle.mode] : null;
  const wrongSpot =
    puzzle.kind === "endgame" && status === "wrong"
      ? endgameWrong(puzzle, run.lastMove, state.board)
      : null;
  const live = puzzle.kind === "life" && puzzle.goal === "live";
  const race =
    puzzle.kind !== "race"
      ? null
      : puzzle.eyes
        ? RACE_EYES_TEXT
        : puzzle.playOut
          ? RACE_APPLY_TEXT
          : RACE_TEXT;
  const turnText = ko ?? endgame;
  const goal = turnText
    ? run.step === 0
      ? turnText.prompt
      : turnText.follow
    : puzzle.kind === "capture"
      ? run.step === 0
        ? capturePrompt(puzzle)
        : (capture?.follow ?? CAPTURE_FOLLOW)
      : race
        ? run.step > 0 && "follow" in race
          ? eyes
            ? eyesFollow(state)
            : race.follow
          : race.prompt
        : live
          ? "△ 흑 무리를 살리세요."
          : "△ 백 무리를 잡으세요.";
  const marks: Record<number, string> = {};
  if (puzzle.kind === "endgame") {
    for (const { label, at } of labelsLeft(puzzle, state.board))
      marks[at] = label;
  } else if (puzzle.kind === "kofight") {
    // 팻감 쓰기: 첫 수 앞에는 되따낼 수 없는 자리를 ×로. 팻감 받기: 노림받은 흑 돌을 △로
    if (puzzle.mode === "threat" && run.step === 0 && status !== "solved")
      marks[koPointOf(puzzle)] = "×";
    if (puzzle.mode !== "threat" && state.board[target]) marks[target] = "△";
  } else {
    if (state.board[target]) marks[target] = "△";
    if (puzzle.kind === "capture" && puzzle.also) {
      const also = pointAt(puzzle.also, PUZZLE_SIZE);
      if (state.board[also]) marks[also] = "△";
    }
    if (puzzle.kind === "capture")
      for (const name of [
        ...(puzzle.breaker ? [puzzle.breaker] : []),
        ...(puzzle.breakers ?? []),
      ]) {
        const breaker = pointAt(name, PUZZLE_SIZE);
        if (state.board[breaker]) marks[breaker] = "□";
      }
  }
  // 유가무가·큰 눈: 판단을 맞히기 전에는 판에 두지 않는다. 백이 따내는 판은 판단을 맞히면 푼 것이다
  const judging = eyes !== null && !judgedOk;
  const judgeSolved = eyes !== null && judgedOk && judgment?.winner === 2;
  if (eyes) {
    const mine = pointAt(eyes.mine, PUZZLE_SIZE);
    if (state.board[mine]) marks[mine] = "□";
  }
  // 손가락은 한 번 겨누고 다시 눌러 둔다(대국 화면과 같다).
  const prompt = judging ? RACE_EYES_TEXT.judge : goal;
  const shownStatus = judgeSolved ? "solved" : status;

  return (
    <PuzzleScreen
      game="baduk"
      setTitle={set.title}
      index={index}
      total={set.puzzles.length}
      boardClassName="aspect-square w-[min(100%,calc(100dvh-16rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]"
      board={
        <BadukBoard
          board={state.board}
          size={PUZZLE_SIZE}
          myStone={1}
          canPlay={status === "play" && !judging && !judgeSolved}
          legal={shown !== null ? [shown] : legal}
          // 정답 보기 뒤에는 매 수 둘 자리에 초록 고리를 둘러, 백이 받은 뒤에도 둘 자리를 보인다
          hint={shown}
          lastMove={run.lastMove}
          aim={aimAt}
          onAim={aimTo}
          onPlace={place}
          marks={marks}
        />
      }
      extraButtons={
        // 겨눈 자리(손가락 첫 누름·화살표·힌트)는 대국 화면처럼 확정 단추로도 둔다.
        aimAt !== null &&
        state.board[aimAt] === 0 && (
          <button
            type="button"
            onClick={() => place(aimAt)}
            className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
          >
            여기 두기
          </button>
        )
      }
      status={shownStatus}
      prompt={prompt}
      waitingText="백이 받는 중…"
      stage={
        judging && eyes ? (
          <Quiz
            items={eyesQuestions(eyes, set.puzzles).map((q) => ({
              q: q.q,
              options: q.options,
              answer: q.answer,
              why: q.why,
            }))}
            feedback={JUDGE_FEEDBACK}
            // 흑 수·백 수를 맞혀야 누가 따내나가 열린다. 처음 틀린 고르기는 판에서 틀린 수와 같이 틀림으로 남긴다
            inOrder
            onWrong={run.noteMiss}
            onPass={() => {
              setJudgedOk(true);
              if (judgment?.winner === 2) solve(puzzle.id);
            }}
          />
        ) : undefined
      }
      solvedText={
        judgeSolved
          ? RACE_EYES_TEXT.judged
          : endgame
            ? "끝내기를 잘 골랐어요!"
            : ko
              ? ko.solved
              : capture
                ? "따냈어요!"
                : race
                  ? race.solved
                  : live
                    ? "살았어요!"
                    : "잡았어요!"
      }
      wrongText={
        endgame
          ? (wrongSpot?.text ?? endgame.wrong)
          : koMiss
            ? koMiss.wrong
            : capture
              ? captureMiss.text
              : race
                ? "wrong" in race
                  ? race.wrong
                  : RACE_APPLY_WRONG[raceWrong]
                : LIFE_WRONG[live ? "live" : "kill"]
      }
      wrongHint={
        endgame
          ? (wrongSpot?.hint ?? endgame.hint)
          : koMiss
            ? koMiss.hint
            : capture
              ? captureMiss.hint
              : race
                ? "hint" in race
                  ? race.hint
                  : eyesMiss
                : puzzle.kind === "life"
                  ? lifeHint(puzzle)
                  : ""
      }
      shown={run.revealed}
      explain={
        judgeSolved
          ? explainSolved(puzzle, puzzleState(puzzle).board, answer, 0)
          : run.explain
      }
      canHint={run.step === 0}
      onHint={() => setAim(answer)}
      onReveal={() => {
        run.reveal(answer);
        setPlaced(0);
        setAim(answer);
      }}
      onRestart={() => {
        run.restart();
        setPlaced(0);
        setAim(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      review={review}
      onExit={onExit}
    />
  );
}
