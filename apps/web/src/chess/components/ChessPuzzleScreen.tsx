"use client";

import {
  type ChessState,
  kingOf,
  legalFor,
  type Move,
  PROMOTIONS,
  step,
} from "@game/chess-engine";
import { useState } from "react";

import {
  findInSets,
  PuzzleScreen,
  usePuzzleRun,
} from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";

import { useChessStudyProgress } from "../progress";
import {
  CHESS_PUZZLE_SETS,
  type ChessPuzzle,
  type ChessPuzzleSet,
} from "../puzzles";
import { nextMove } from "../reveal";
import { useChessSettings } from "../settings";
import {
  defenseOffThread,
  explainEndgame,
  explainMatePuzzle,
  explainOutside,
  judgeMove,
  puzzleState,
  solutionMove,
} from "../study";
import { explainTactic, TACTIC_NAMES, type Tactic } from "../tactics";
import { ChessBoard } from "./ChessBoard";

/** 전술마다 틀렸을 때 도움말 */
const TACTIC_HINT: Record<Tactic, string> = {
  fork: "한 기물로 두 곳을 함께 노리는 칸을 찾아요.",
  pin: "상대 기물 뒤에 킹이나 값이 더 높은 기물이 있는 줄을 노려요.",
  skewer: "킹이나 퀸을 노려 비키게 하고, 뒤의 기물을 잡아요.",
  discovered: "앞을 막고 있는 기물을 비키며 다른 곳도 노려요.",
  undermining: "다른 흑 기물을 지키고 있는 흑 기물을 찾아 잡아요.",
  overload:
    "흑 기물 하나가 혼자서 두 기물을 지키고 있어요. 그중 하나를 잡아 되잡으러 오게 해요.",
  interference:
    "룩·비숍·퀸이 한 줄로 지키는 흑 기물을 찾아, 그 사이 빈칸에 내 기물을 놓아요.",
  intermezzo: "바로 잡기 전에 흑이 꼭 풀어야 하는 체크를 먼저 둬요.",
  decoy:
    "흑 킹이나 퀸이 잡으러 올 칸에 내 기물을 내줘요. 흑이 잡은 뒤 내 나이트가 한 수로 킹과 퀸을 함께 노릴 수 있는지 봐요.",
  xray: "흑 기물 너머 같은 줄에 선 내 룩·비숍·퀸이 그 칸을 지키는지 봐요.",
  trapped:
    "흑 기물이 갈 수 있는 칸을 하나씩 짚어, 그 칸들까지 노리면서 그 기물을 노리는 수를 찾아요.",
  clearance:
    "내 기물이 막고 있는 칸이나 줄을 비워, 다른 내 기물이 그 길을 쓰게 해요.",
  battery: "룩·비숍·퀸 둘을 한 줄로 붙여 세워, 같은 흑 기물을 함께 노려요.",
  desperado: "어차피 잡힐 내 기물로 흑 기물을 먼저 잡아요.",
};

/** 전술마다 문제 안내. 전술 이름보다 하는 일을 먼저 쓴다 */
const TACTIC_PROMPT: Record<Tactic, string> = {
  fork: "한 기물로 두 곳을 함께 노려 기물을 얻으세요(포크).",
  pin: "상대 기물 뒤에 값이 더 높은 기물이 있는 줄을 노려, 앞 기물이 비키지 못하게 하세요(핀).",
  skewer: "킹이나 퀸을 노려 비키게 하고 뒤의 기물을 얻으세요(스큐어).",
  discovered: "앞을 막던 기물을 비켜 뒤 기물의 길을 여세요(발견 공격).",
  undermining:
    "지키는 흑 기물을 잡아, 그 기물이 지키던 기물을 얻으세요(지키는 기물 없애기).",
  overload:
    "혼자서 두 기물을 지키는 흑 기물을 찾아, 하나를 잡고 다른 하나까지 얻으세요(과부하).",
  interference:
    "흑 기물이 지키는 줄 사이에 끼어들어 기물을 얻으세요(사이에 끼우기).",
  intermezzo: "바로 잡지 말고 체크를 먼저 끼워 넣어 더 얻으세요(중간 수).",
  decoy:
    "내 기물을 내주어 흑 기물을 끌어들인 다음, 더 비싼 기물을 얻으세요(끌어들이기).",
  xray: "흑 기물 너머로 지키는 내 기물을 믿고 기물을 얻으세요(엑스레이).",
  trapped:
    "흑 기물이 갈 칸까지 막으며 그 기물을 노려, 도망칠 곳 없이 가두세요(갇힌 기물).",
  clearance: "칸을 비워 다른 내 기물의 길을 열고 기물을 얻으세요(길 비우기).",
  battery: "룩·비숍·퀸을 한 줄로 겹쳐 세워 기물을 얻으세요(겹쳐 노리기).",
  desperado: "잡힐 기물로 먼저 흑 기물을 잡으세요(데스페라도).",
};

/** 메이트까지 남은 수를 말로 */
const MATE_IN_WORDS: Record<number, string> = { 2: "두 수", 3: "세 수" };

/** 체스 문제 하나. 백이 둘 차례다 */
export function ChessPuzzleScreen({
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
  const found = findInSets<ChessPuzzle>(CHESS_PUZZLE_SETS, puzzleId);
  if (!found) return null;
  return (
    <ChessPuzzleRun
      set={found.set as ChessPuzzleSet}
      index={found.index}
      puzzle={found.puzzle}
      onExit={onExit}
      onOpen={onOpen}
      review={review}
    />
  );
}

function ChessPuzzleRun({
  set,
  index,
  puzzle,
  onExit,
  onOpen,
  review,
}: {
  set: ChessPuzzleSet;
  index: number;
  puzzle: ChessPuzzle;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const coordinates = useChessSettings((s) => s.coordinates);
  const solve = useChessStudyProgress((s) => s.solve);
  const miss = useChessStudyProgress((s) => s.miss);
  const [selected, setSelected] = useState<number | null>(null);
  const run = usePuzzleRun<ChessState, Move>({
    initial: () => puzzleState(puzzle),
    judge: (state, move, at) => judgeMove(puzzle, state, move, at),
    apply: (state, move) => {
      const result = step(state, 0, { type: "move", ...move });
      if (!result.ok) return null;
      return {
        state: result.state,
        capture: Boolean(state.position.board[move.to]),
      };
    },
    reply: async (state) => {
      // 고수가 받는 수를 워커에서 센다(화면이 멈추지 않게)
      const answer = await defenseOffThread(state);
      const result = step(state, 1, answer);
      if (!result.ok) return null;
      const move =
        answer.type === "move" ? { from: answer.from, to: answer.to } : null;
      return {
        state: result.state,
        move,
        capture: Boolean(move && state.position.board[move.to]),
      };
    },
    explain: (before, move) =>
      puzzle.kind === "tactic"
        ? explainTactic(
            before.position,
            move,
            puzzle.tactic,
            puzzle.line,
            puzzle.more,
          )
        : puzzle.kind === "endgame"
          ? explainEndgame(before.position, move)
          : puzzle.kind === "outside"
            ? explainOutside(before.position, move)
            : explainMatePuzzle(puzzle, before.position, move),
    guide: (state, at) => nextMove(puzzle, state, at),
    solve: () => solve(puzzle.id),
    miss: () => miss(puzzle.id),
  });
  const { state, status, shown } = run;
  const nextId = set.puzzles[index + 1]?.id ?? null;
  const answer = solutionMove(puzzle);

  /** 문제에는 승급 수가 없지만, 고르면 퀸으로 둔다 */
  const play = (picked: Move) => {
    const move =
      legalFor(state, 0).find(
        (m) =>
          m.from === picked.from &&
          m.to === picked.to &&
          (m.promotion === undefined || m.promotion === PROMOTIONS[0]),
      ) ?? picked;
    run.play(move);
  };

  const legal = status === "play" ? legalFor(state, 0) : [];
  const tactic = puzzle.kind === "tactic" ? puzzle.tactic : null;
  /** 킹과 폰·바깥 패스 폰: 이기는 수 하나를 찾는 끝내기 문제 */
  const endgame = puzzle.kind === "endgame" || puzzle.kind === "outside";
  const prompt = tactic
    ? TACTIC_PROMPT[tactic]
    : endgame
      ? "백이 이기는 단 하나의 수를 찾으세요."
      : puzzle.kind === "mate" && puzzle.mateIn === 1
        ? "한 수로 체크메이트하세요."
        : puzzle.kind === "mate" && run.step === 0
          ? `${MATE_IN_WORDS[puzzle.mateIn]} 만에 메이트: 첫 수를 두세요.`
          : puzzle.kind === "mate" && run.step < puzzle.mateIn - 1
            ? `메이트까지 ${MATE_IN_WORDS[puzzle.mateIn - run.step]}: 다음 수를 두세요.`
            : "이제 체크메이트하세요.";

  return (
    <PuzzleScreen
      game="chess"
      setTitle={set.title}
      index={index}
      total={set.puzzles.length}
      boardClassName="aspect-square w-[min(100%,calc(100dvh-16rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]"
      board={
        <ChessBoard
          board={state.position.board}
          flipped={false}
          legal={
            shown
              ? legal.filter((m) => m.from === shown.from && m.to === shown.to)
              : legal
          }
          selected={selected}
          onSelect={setSelected}
          onMove={(m) => {
            setSelected(null);
            play(m);
          }}
          // 정답 보기 뒤에는 매 수 둘 기물과 갈 칸에 초록 고리를 둘러, 흑이 받은 뒤에도 둘 수를 보인다
          hint={shown ? { from: shown.from, to: shown.to } : null}
          lastMove={run.lastMove}
          checkedKing={
            status === "solved" && !tactic && !endgame
              ? kingOf(state.position.board, "b")
              : null
          }
          coordinates={coordinates}
        />
      }
      status={status}
      prompt={prompt}
      waitingText="흑이 받는 중…"
      solvedText={
        tactic
          ? `${TACTIC_NAMES[tactic]}!`
          : endgame
            ? "이기는 수예요!"
            : "체크메이트!"
      }
      wrongText={
        tactic
          ? // 전술 문제에는 길게 두면 메이트가 되는 다른 수가 있을 수 있어(docs/26 6절 「깊은 읽기」) 나쁜 수라고 단정하지 않는다
            "이 문제에서 찾는 수가 아니에요."
          : puzzle.kind === "outside"
            ? "그 수로는 이기지 못해요."
            : endgame
              ? "그 수는 흑이 막아 비겨요."
              : "메이트가 아니에요."
      }
      wrongHint={
        tactic
          ? TACTIC_HINT[tactic]
          : puzzle.kind === "outside"
            ? "바깥 패스 폰이 흑 킹을 붙잡아 두는 사이 내 킹이 반대쪽 흑 폰을 잡으러 가요. 흑 킹이 그 폰 바로 옆이면 폰을 한 칸 더 밀어 흑 킹을 더 멀리 끌고 가요."
            : endgame
              ? "폰보다 킹이 먼저예요. 흑 킹과 한 칸 띄우고 마주 서거나, 폰 바로 앞 칸을 내 킹으로 차지해요."
              : "체크를 걸고, 킹이 피할 칸을 모두 막아야 해요."
      }
      shown={run.revealed}
      explain={run.explain}
      canHint={run.step === 0}
      onHint={() => setSelected(answer.from)}
      onReveal={() => {
        run.reveal(answer);
        setSelected(answer.from);
      }}
      onRestart={() => {
        run.restart();
        setSelected(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      review={review}
      onExit={onExit}
    />
  );
}
