"use client";

import {
  type OmokState,
  other,
  pointName,
  step,
  viewOf,
} from "@game/omok-engine";
import { useMemo, useState } from "react";

import {
  findInSets,
  PuzzleScreen,
  usePuzzleRun,
} from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";
import { subj } from "@/lib/josa";

import {
  attackFirstHint,
  attackMidHint,
  attackMidHintText,
  attackPrompt,
  attackWrong,
  attackWrongText,
} from "../attack-words";
import { countWord, escapeWrongText } from "../escape";
import { PICK_WRONG, pickHint } from "../pick-words";
import { useOmokStudyProgress } from "../progress";
import {
  OMOK_PUZZLE_SETS,
  type OmokPuzzle,
  type OmokPuzzleSet,
} from "../puzzles";
import { nextMove } from "../reveal";
import {
  explainMarks,
  explainSolved,
  judgeMove,
  meOf,
  puzzleState,
  replyFor,
  STONE_NAME,
  solutionOf,
} from "../study";
import { OmokBoard } from "./OmokBoard";

/** 오목 문제 하나. 내가 흑으로 둔다(「금지로 이기기」만 백, `meOf`) */
export function OmokPuzzleScreen({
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
  const found = findInSets<OmokPuzzle>(OMOK_PUZZLE_SETS, puzzleId);
  if (!found) return null;
  return (
    <OmokPuzzleRun
      set={found.set as OmokPuzzleSet}
      index={found.index}
      puzzle={found.puzzle}
      onExit={onExit}
      onOpen={onOpen}
      review={review}
    />
  );
}

function OmokPuzzleRun({
  set,
  index,
  puzzle,
  onExit,
  onOpen,
  review,
}: {
  set: OmokPuzzleSet;
  index: number;
  puzzle: OmokPuzzle;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const solve = useOmokStudyProgress((s) => s.solve);
  const miss = useOmokStudyProgress((s) => s.miss);
  const [aim, setAim] = useState<number | null>(null);
  // 금지 자리를 누르면 엔진이 받지 않으므로 까닭을 알린다(틀린 것으로 치지 않는다).
  const [notice, setNotice] = useState<string | null>(null);
  // 공격: 마지막 틀린 수의 글
  const [attackMiss, setAttackMiss] = useState({ text: "", hint: "" });
  const run = usePuzzleRun<OmokState, number>({
    // 오목은 돌 놓는 소리(잡기가 없어 둘 다 같다)
    sounds: { move: "stone", capture: "stone" },
    initial: () => puzzleState(puzzle),
    judge: (state, move, at) => {
      const verdict = judgeMove(puzzle, state.board, move, at);
      if (puzzle.kind === "attack" && verdict === "wrong")
        setAttackMiss({
          text: attackWrongText(
            puzzle,
            attackWrong(puzzle, state.board, move, at),
            at,
          ),
          hint:
            at === 0
              ? (attackFirstHint(puzzle) ?? set.hint)
              : attackMidHintText(
                  puzzle,
                  attackMidHint(puzzle, state.board, at),
                ),
        });
      return verdict;
    },
    apply: (state, move) => {
      const result = step(state, 0, { type: "place", at: move });
      return result.ok ? { state: result.state, capture: false } : null;
    },
    ...(puzzle.kind === "attack"
      ? {
          reply: (state: OmokState) => {
            const block = replyFor(puzzle, state.board);
            if (block === null) return null;
            const result = step(state, 1, { type: "place", at: block });
            if (!result.ok) return null;
            return { state: result.state, move: block, capture: false };
          },
        }
      : {}),
    explain: () => explainSolved(puzzle),
    guide: (state, at) => nextMove(puzzle, state.board, at),
    solve: () => solve(puzzle.id),
    miss: () => miss(puzzle.id),
  });
  const { state, status, shown } = run;
  const view = useMemo(() => viewOf(state, 0), [state]);
  // 해설이 짚는 자리. 푼 뒤에만 보인다.
  const marks = useMemo(
    () => (status === "solved" ? explainMarks(puzzle) : null),
    [status, puzzle],
  );
  const nextId = set.puzzles[index + 1]?.id ?? null;
  const answer = solutionOf(puzzle);
  const result = state.result;
  const me = meOf(puzzle);
  const foeName = STONE_NAME[other(me)];

  const goal =
    (puzzle.kind === "attack" ? attackPrompt(puzzle, run.step) : puzzle.goal) ??
    set.prompt;
  // 손가락은 한 번 겨누고 다시 눌러 둔다(대국 화면과 같다).
  /** 금지 자리면 까닭을 알리고 true(틀린 것으로 치지 않는다) */
  const warnForbidden = (at: number): boolean => {
    if (me !== 1) return false;
    const banned = view.forbidden.find((f) => f.at === at);
    if (!banned) return false;
    setNotice(`${pointName(at)}: 흑은 ${banned.reason} 금지예요.`);
    return true;
  };
  const prompt = notice ?? goal;
  // 정답 보기 뒤에는 보인 자리 하나만 겨누고 둔다: 겨눔은 늘 그 자리이고, 다른 자리 겨눔(손가락·화살표)은 받지 않는다
  const aimAt = shown ?? aim;
  const place = (at: number) => {
    if (shown !== null && at !== shown) return;
    setAim(null);
    if (warnForbidden(at)) return;
    setNotice(null);
    run.play(at);
  };

  return (
    <PuzzleScreen
      game="omok"
      setTitle={set.title}
      index={index}
      total={set.puzzles.length}
      boardClassName="aspect-square w-[min(100%,calc(100dvh-16rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]"
      board={
        <OmokBoard
          board={state.board}
          myStone={me}
          canPlay={status === "play"}
          lastMove={run.lastMove}
          winLine={result?.kind === "five" ? result.line : null}
          forbidden={status === "play" ? view.forbidden : []}
          coords
          marks={status === "solved" ? marks : null}
          // 정답 보기 뒤에는 매 수 둘 자리에 초록 고리를 둘러, 상대가 막은 뒤에도 둘 자리를 보인다
          hint={shown}
          aim={aimAt}
          onAim={(at) => {
            if (shown !== null) return;
            // 금지 자리를 겨누면(손가락 첫 누름·화살표) 바로 까닭을 알린다. 겨눔은 그대로 둬 화살표로 지나갈 수 있다.
            setAim(at);
            if (at === null || !warnForbidden(at)) setNotice(null);
          }}
          onPlace={place}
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
      status={status}
      prompt={prompt}
      waitingText={`${subj(foeName)} 막는 중…`}
      solvedText={
        puzzle.kind === "attack"
          ? "다섯!"
          : puzzle.kind === "pick"
            ? "좋은 수예요!"
            : puzzle.kind === "escape"
              ? `백이 ${countWord(puzzle.within)} 번 안에 다섯을 못 만들어요!`
              : "막았어요!"
      }
      wrongText={
        puzzle.kind === "attack"
          ? attackMiss.text
          : puzzle.kind === "pick"
            ? PICK_WRONG[puzzle.reason]
            : puzzle.kind === "escape"
              ? escapeWrongText(puzzle, run.lastMove)
              : "그 수로는 백의 공격을 못 막아요."
      }
      wrongHint={
        puzzle.kind === "attack"
          ? attackMiss.hint
          : ((puzzle.kind === "pick" ? pickHint(puzzle) : null) ?? set.hint)
      }
      shown={run.revealed}
      explain={run.explain}
      canHint={run.step === 0}
      onHint={() => {
        setNotice(null);
        setAim(answer);
      }}
      onReveal={() => {
        run.reveal(answer);
        setNotice(null);
        setAim(answer);
      }}
      onRestart={() => {
        run.restart();
        setNotice(null);
        setAim(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      review={review}
      onExit={onExit}
    />
  );
}
