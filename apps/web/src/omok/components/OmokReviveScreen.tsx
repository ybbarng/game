"use client";

import {
  createOmokScenario,
  type OmokState,
  pointAt,
  pointName,
  step,
} from "@game/omok-engine";
import { useState } from "react";

import { LineScreen, useLineRun } from "@/components/study/LineScreen";
import { PuzzleScreen, usePuzzleRun } from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";

import { useOmokStudyProgress } from "../progress";
import {
  bansOf,
  choicesOf,
  type ReviveState,
  reviveApply,
  reviveChoices,
  reviveExplain,
  reviveHint,
  revivePrompt,
  reviveSolved,
  reviveStart,
  reviveWrong,
  stoneOf,
} from "../revive";
import {
  REVIVE_IDS,
  REVIVE_LINE,
  REVIVE_LINE_SCENE,
  REVIVE_PUZZLES,
  REVIVE_SET,
  type RevivePuzzle,
} from "../revive-puzzles";
import { OmokBoard } from "./OmokBoard";

interface RunProps {
  index: number;
  nextId: string | null;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}

const BOARD_SIZE =
  "aspect-square w-[min(100%,calc(100dvh-16rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]";

/** 수 배우기 「되살아나는 셋(흑)」의 문제 하나, 또는 끝에 따라 두는 장면 */
export function OmokReviveScreen({
  id,
  ...rest
}: { id: string } & Omit<RunProps, "index" | "nextId">) {
  const index = REVIVE_IDS.indexOf(id);
  const place = { ...rest, index, nextId: REVIVE_IDS[index + 1] ?? null };
  if (id === REVIVE_LINE.id) return <ReviveLineRun {...place} />;
  const puzzle = REVIVE_PUZZLES[index];
  return puzzle ? <RevivePuzzleRun puzzle={puzzle} {...place} /> : null;
}

/** 판에 고리를 두른 자리 가운데서 고르는 문제. 금지 자리 ×는 풀고 난 판에도 보여, 풀린 자리가 드러난다 */
function RevivePuzzleRun({
  puzzle,
  index,
  nextId,
  onExit,
  onOpen,
  review,
}: { puzzle: RevivePuzzle } & RunProps) {
  const solve = useOmokStudyProgress((s) => s.solve);
  const miss = useOmokStudyProgress((s) => s.miss);
  const [aim, setAim] = useState<number | null>(null);
  /** 고리 밖을 눌렀을 때의 안내(틀린 것으로 치지 않는다) */
  const [notice, setNotice] = useState<string | null>(null);
  /** 보기가 서넛뿐이라 「힌트」는 정답 자리를 짚지 않고 무엇을 셀지 글로 말한다 */
  const [hinted, setHinted] = useState(false);
  const answer = pointAt(puzzle.answer);
  const choices = choicesOf(puzzle).map(pointAt);
  const run = usePuzzleRun<ReviveState, number>({
    sounds: { move: "stone", capture: "stone" },
    initial: () => reviveStart(puzzle),
    judge: (_state, move) => (move === answer ? "solved" : "wrong"),
    apply: (state, move) => {
      const next = reviveApply(puzzle, state, move);
      return next && { state: next, capture: false };
    },
    explain: () => reviveExplain(puzzle),
    solve: () => solve(puzzle.id),
    miss: () => miss(puzzle.id),
  });
  const { state, status, shown } = run;
  const playing = status === "play";
  const aimAt = shown ?? aim;
  const reset = (to: number | null) => {
    setNotice(null);
    setAim(to);
  };
  const place = (at: number) => {
    if (shown !== null && at !== shown) return;
    if (!choices.includes(at)) {
      setNotice(reviveChoices(puzzle));
      return;
    }
    reset(null);
    run.play(at);
  };
  // 막힌 셋 알아보기는 막힌 자리가 정답이라 풀기 전에는 짚지 않는다
  const target =
    puzzle.ask === "blocked" && status !== "solved"
      ? []
      : [pointAt(puzzle.target)];

  return (
    <PuzzleScreen
      game="omok"
      setTitle={REVIVE_SET.title}
      index={index}
      total={REVIVE_IDS.length}
      boardClassName={BOARD_SIZE}
      board={
        <OmokBoard
          board={state.board}
          myStone={stoneOf(puzzle)}
          canPlay={playing}
          still
          lastMove={state.last}
          winLine={null}
          forbidden={bansOf(state.board)}
          coords
          marks={{ main: target, other: status === "solved" ? [] : choices }}
          hint={shown}
          aim={aimAt}
          onAim={(at) => {
            if (shown === null) reset(at);
          }}
          onPlace={place}
        />
      }
      extraButtons={
        aimAt !== null &&
        choices.includes(aimAt) && (
          <button
            type="button"
            onClick={() => place(aimAt)}
            className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
          >
            {puzzle.ask === "blocked" ? "여기 고르기" : "여기 두기"}
          </button>
        )
      }
      status={status}
      prompt={notice ?? revivePrompt(puzzle)}
      waitingText=""
      solvedText={reviveSolved(puzzle)}
      wrongText={
        run.lastMove === null
          ? ""
          : (reviveWrong(puzzle, pointName(run.lastMove)) ?? "")
      }
      wrongHint={reviveHint(puzzle)}
      shown={run.revealed}
      explain={run.explain}
      canHint={!hinted}
      onHint={() => setHinted(true)}
      hintText={hinted ? reviveHint(puzzle) : null}
      onReveal={() => {
        run.reveal(answer);
        reset(answer);
      }}
      onRestart={() => {
        run.restart();
        reset(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      review={review}
      onExit={onExit}
    />
  );
}

/** 끝에 따라 두는 장면. 내가 흑이다 */
function ReviveLineRun({ index, nextId, onExit, onOpen, review }: RunProps) {
  const solve = useOmokStudyProgress((s) => s.solve);
  const miss = useOmokStudyProgress((s) => s.miss);
  const [aim, setAim] = useState<number | null>(null);
  const run = useLineRun<OmokState, number>({
    line: REVIVE_LINE,
    sounds: { move: "stone", capture: "stone" },
    initial: () => createOmokScenario(REVIVE_LINE_SCENE),
    parse: (_state, name) => pointAt(name),
    same: (a, b) => a === b,
    apply: (state, at) => {
      const seat = state.moves.length % 2 === 0 ? 0 : 1;
      const result = step(state, seat, { type: "place", at });
      return result.ok ? { state: result.state, capture: false } : null;
    },
    solve: () => solve(REVIVE_LINE.id),
    miss: () => miss(REVIVE_LINE.id),
  });
  const { state, status, shown } = run;
  const aimAt = shown ?? aim;
  const place = (at: number) => {
    if (shown !== null && at !== shown) return;
    setAim(null);
    run.play(at);
  };
  const result = state.result;

  return (
    <LineScreen
      game="omok"
      setTitle={REVIVE_SET.title}
      line={REVIVE_LINE}
      index={index}
      total={REVIVE_IDS.length}
      boardClassName={BOARD_SIZE}
      board={
        <OmokBoard
          board={state.board}
          myStone={1}
          canPlay={status === "play"}
          still
          lastMove={run.lastMove}
          winLine={result?.kind === "five" ? result.line : null}
          forbidden={status === "done" ? [] : bansOf(state.board)}
          coords
          marks={
            status === "done"
              ? null
              : { main: [pointAt(REVIVE_LINE_SCENE.target)], other: [] }
          }
          hint={shown}
          aim={aimAt}
          onAim={(at) => {
            if (shown === null) setAim(at);
          }}
          onPlace={place}
        />
      }
      extraButtons={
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
      history={run.history}
      mistake={run.mistake}
      revealed={run.revealed}
      waitingText="백이 막는 중…"
      onHint={() => setAim(run.expected())}
      onReveal={run.reveal}
      onRestart={() => {
        run.restart();
        setAim(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      review={review}
      onExit={onExit}
    />
  );
}
