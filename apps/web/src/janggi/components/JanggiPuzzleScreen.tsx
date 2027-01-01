"use client";

import { materialOf } from "@game/janggi-ai/endgame-table";
import {
  inCheck,
  type JanggiState,
  kingOf,
  legalFor,
  type Move,
  step,
} from "@game/janggi-engine";
import { useMemo, useState } from "react";

import {
  findInSets,
  PuzzleScreen,
  usePuzzleRun,
} from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";
import { useJanggiStudyProgress } from "@/study/progress";
import { facingWrong, mateBehindWrong } from "../bikjang";
import { useEndgameReady } from "../endgame-load";
import {
  JANGGI_PUZZLE_SETS,
  type JanggiPuzzle,
  type JanggiPuzzleSet,
} from "../puzzles";
import { nextMove } from "../reveal";
import { useJanggiSettings } from "../settings";
import {
  defenseOffThread,
  endgameBest,
  endgameDefense,
  endgameMovesLeft,
  endgameVerdict,
  explainSolved,
  judgeMove,
  parseMove,
  puzzleState,
} from "../study";
import { materialWrong, type WrongReason } from "../wrong-reason";
import { JanggiBoard } from "./JanggiBoard";

/** 문제 종류마다 보이는 글 */
const TEXT: Record<
  JanggiPuzzle["kind"],
  { prompt: string; solved: string; wrong: string; wrongHint: string }
> = {
  mate: {
    prompt: "한 수로 외통을 만드세요.",
    solved: "외통!",
    wrong: "외통이 아니에요.",
    wrongHint: "장군을 부르고, 궁이 피할 곳을 모두 막아야 해요.",
  },
  fork: {
    prompt: "한 수로 두 곳을 함께 노리세요.",
    solved: "양수겸장!",
    wrong: "두 곳을 노리는 수가 아니에요.",
    wrongHint: "큰 기물 둘(또는 궁과 큰 기물)을 한 번에 노리는 자리를 찾아요.",
  },
  trade: {
    prompt: "이득인 잡기를 고르세요.",
    solved: "이득!",
    wrong: "그 수로는 바로 얻는 이득이 없어요.",
    wrongHint:
      "상대가 다시 잡는지, 처음부터 노려지던 내 다른 기물을 그사이 잃지 않는지 따져 봐요.",
  },
  cannon: {
    prompt: "포 길을 열어 큰 기물을 노리세요.",
    solved: "포 길이 열렸어요!",
    wrong: "그 수로는 포 길이 열리지 않아요.",
    wrongHint:
      "포는 꼭 기물 하나를 넘어야 가요. 포와 상대 기물 사이가 비었으면 넘을 기물(다리)을 놓고, 둘이 막고 있으면 하나를 치워요.",
  },
  escape: {
    prompt: "장군을 손해 없이 푸세요.",
    solved: "잘 풀었어요!",
    wrong: "그 풀기로는 손해를 봐요.",
    wrongHint:
      "궁 비키기·사이 막기·장군 부른 기물 잡기를 모두 견줘 봐요. 풀고 나서 무엇을 잃는지 살펴요.",
  },
  counter: {
    prompt: "장군을 막으면서 한의 궁에 장군을 부르세요.",
    solved: "막으며 장군!",
    wrong: "그 수로는 장군을 되받지 못해요.",
    wrongHint:
      "장군 부른 기물과 내 궁 사이, 마·상이면 멱으로 옮길 수 있는 기물을 모두 찾아요. 옮긴 기물이 한의 궁을 노리는지 봐요. 그 기물을 다리로 쓰는 내 포나, 그 기물이 비킨 자리를 지나가는 내 차·포도 봐요.",
  },
  defend: {
    prompt: "노림을 받는 기물을 지키세요.",
    solved: "잘 지켰어요!",
    wrong: "그 수로는 기물을 잃어요.",
    wrongHint:
      "상대가 무엇을 노리는지 먼저 찾아요. 안전한 곳으로 비키거나, 잡히면 다시 잡을 수 있게 지켜요.",
  },
  palace: {
    prompt: "궁성 대각선을 타고 공격하세요.",
    solved: "궁성 공격!",
    wrong: "그 수로는 바로 얻는 게 없어요.",
    wrongHint:
      "궁성 안에는 대각선 길이 있어요. 차·포·졸이 그 길로 장군을 부르거나 기물을 잡을 수 있는지 봐요.",
  },
  pin: {
    prompt: "묶인 기물을 노리세요.",
    solved: "묶었어요!",
    wrong: "그 수로는 바로 얻는 게 없어요.",
    wrongHint:
      "내 차와 한의 궁 사이를 막고 있어 비키면 궁이 잡히는 기물을 찾아요. 그 기물을 노리면 도망가지 못해요.",
  },
  discover: {
    prompt: "비켜 부르는 장군으로 기물을 얻으세요.",
    solved: "비켜 장군!",
    wrong: "그 수로는 바로 얻는 게 없어요.",
    wrongHint:
      "내 차 앞을 막고 있는 내 기물을 찾아요. 그 기물이 비키며 한의 기물을 잡거나 노리면, 열린 길로 차가 장군을 불러요.",
  },
  facing: {
    prompt:
      "점수를 견줘, 바로 이길 수 있으면 이기고 아니면 한이 바로 이기지 못하게 하세요.",
    solved: "잘 골랐어요!",
    // 앞선 판에서 다른 수를 두었을 때. 뒤진 판의 까닭은 `facingWrong`이 센다
    wrong: "바로 이길 수 있는 수가 있었어요.",
    wrongHint:
      "두 편 점수를 덤까지 넣어 다시 견줘 봐요. 외통이 아니어도 판을 그 자리에서 끝내는 길이 있어요.",
  },
  rooks: {
    prompt: "차 둘로 외통을 만드세요.",
    solved: "외통!",
    wrong: "방법과 다른 수예요.",
    wrongHint:
      "한의 궁이 3번 가로줄에 있으면 어느 차든, 차 하나가 궁 바로 아래 가로줄에 있으면 다른 차로 궁이 있는 가로줄에 장군을 불러요. 아니면 차 하나를 궁 바로 아래 가로줄로 먼저 옮겨요.",
  },
  endgame: {
    prompt: "남은 기물로 한의 궁을 외통하세요.",
    solved: "외통!",
    wrong: "그 수로는 외통할 수 없어요.",
    wrongHint:
      "그 수 뒤에는 한이 끝까지 외통을 피할 길이 생겨요. 두 궁 사이를 비워 빅장이 되게 하는 수, 한의 궁이 빅장을 만들 수 있는 자리, 한의 궁이 내 기물을 잡을 수 있는 자리를 피해요.",
  },
  block: {
    prompt: "멱을 막아 기물을 지키세요.",
    solved: "멱을 막았어요!",
    wrong: "그 수로는 기물을 잃어요.",
    wrongHint:
      "상대 마·상이 지나는 칸(멱)으로 기물을 옮기면 못 와요. 마는 곧게 가는 첫 칸을 봐요. 상은 그 첫 칸과, 그다음 비스듬히 지나는 칸을 둘 다 봐요.",
  },
};

/** 두 수 외통에서 첫 수가 외통 모양부터 아닐 때의 글(점수로 뒤지는 묶음) */
const BEHIND_WRONG = {
  wrong: "그 수로는 두 수 만에 외통할 수 없어요.",
  wrongHint:
    "한이 어떻게 받아도 다음 수에 외통이 되는 첫 수를 먼저 찾아요. 그다음 한의 궁이 빅장을 부를 수 있는지 봐요.",
};

/** 끝내기 연습에서 외통하는 길은 지켰지만 같은 판 세 번·200수로 판이 점수로 끝나는 수의 글 */
const ENDGAME_ENDED = {
  wrong: "그 수로는 판이 점수로 끝나요.",
  wrongHint:
    "같은 판이 세 번 나오거나 두 편의 수가 200수가 되면 판이 점수로 끝나요. 같은 자리를 오가지 말고 한의 궁이 갈 곳을 줄여요.",
};

/** 이 수가 틀렸을 때 문제 종류의 글 대신 보일 까닭. 없으면 null */
function wrongReason(
  puzzle: JanggiPuzzle,
  state: JanggiState,
  move: Move,
  step: number,
): WrongReason | null {
  if (puzzle.kind === "endgame")
    return endgameVerdict(state, move, puzzle.rule) === "ended"
      ? ENDGAME_ENDED
      : null;
  if (puzzle.kind === "facing") return facingWrong(state.board, move);
  if (puzzle.kind === "mate" && puzzle.behind && step === 0)
    return mateBehindWrong(state.board, move);
  // 맞는 수면 까닭을 읽지 않는다
  return judgeMove(puzzle, state, move, step) === "wrong"
    ? materialWrong(puzzle, state.board, move)
    : null;
}

/** 수 세기 낱말 */
const COUNT: Record<number, string> = { 1: "한", 2: "두", 3: "세" };

/** 장기 문제 하나. 초가 둘 차례다 */
export function JanggiPuzzleScreen({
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
  const found = findInSets<JanggiPuzzle>(JANGGI_PUZZLE_SETS, puzzleId);
  if (!found) return null;
  return (
    <JanggiPuzzleRun
      set={found.set as JanggiPuzzleSet}
      index={found.index}
      puzzle={found.puzzle}
      onExit={onExit}
      onOpen={onOpen}
      review={review}
    />
  );
}

function JanggiPuzzleRun({
  set,
  index,
  puzzle,
  onExit,
  onOpen,
  review,
}: {
  set: JanggiPuzzleSet;
  index: number;
  puzzle: JanggiPuzzle;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const labels = useJanggiSettings((s) => s.labels);
  const solve = useJanggiStudyProgress((s) => s.solve);
  const miss = useJanggiStudyProgress((s) => s.miss);
  const [selected, setSelected] = useState<number | null>(null);
  // 끝내기 연습은 승패표가 판정하고 받는다. 표는 일꾼에서 만들고, 다 만들 때까지 두지 않는다
  const endgame = useMemo(
    () =>
      puzzle.kind === "endgame" ? materialOf(puzzleState(puzzle).board) : null,
    [puzzle],
  );
  const rule = puzzle.kind === "endgame" ? puzzle.rule : "score";
  const ready = useEndgameReady(endgame, rule);
  // 틀린 까닭이 종류마다 하나가 아닌 문제의 안내 글. 판정은 늘 judgeMove로 하고, 까닭은 두는 순간 둔 앞 판에서 따로 센다
  const [why, setWhy] = useState<WrongReason | null>(null);
  const run = usePuzzleRun<JanggiState, Move>({
    initial: () => puzzleState(puzzle),
    judge: (state, move, at) => judgeMove(puzzle, state, move, at),
    apply: (state, move) => {
      const result = step(state, 0, { type: "move", ...move });
      if (!result.ok) return null;
      return { state: result.state, capture: Boolean(state.board[move.to]) };
    },
    reply: async (state) => {
      // 끝내기 연습은 표가 가장 오래 버티는 수를, 다른 문제는 고수가 받는 수를 워커에서 센다(화면이 멈추지 않게)
      const answer =
        puzzle.kind === "endgame"
          ? endgameDefense(state, puzzle.rule)
          : await defenseOffThread(state);
      const result = step(state, 1, answer);
      if (!result.ok) return null;
      const move =
        answer.type === "move" ? { from: answer.from, to: answer.to } : null;
      return {
        state: result.state,
        move,
        capture: Boolean(move && state.board[move.to]),
      };
    },
    explain: (before, move) => explainSolved(puzzle, before.board, move),
    guide: (state, at) => nextMove(puzzle, state, at),
    solve: () => solve(puzzle.id),
    miss: () => miss(puzzle.id),
  });
  const { state, status, shown } = run;
  const text =
    puzzle.kind === "mate" && puzzle.behind && run.step === 0
      ? { ...TEXT.mate, ...BEHIND_WRONG }
      : TEXT[puzzle.kind];
  const nextId = set.puzzles[index + 1]?.id ?? null;
  const answer = parseMove(puzzle.solution);

  const legal = status === "play" && ready ? legalFor(state, 0) : [];
  // 힌트·수 보기: 끝내기 연습은 지금 판(지나온 수 포함)에서 판정이 맞다고 하는 가장 빠른 수, 다른 문제는 첫 정답 수
  const best =
    puzzle.kind === "endgame" && ready ? endgameBest(state, puzzle.rule) : null;
  const left =
    puzzle.kind === "endgame" && ready
      ? endgameMovesLeft(state.board, puzzle.rule)
      : null;
  const prompt = !ready
    ? "승패표를 만드는 중이에요."
    : puzzle.kind === "endgame"
      ? run.step === 0
        ? `${text.prompt} 내가 가장 빨리 두면 ${left}번 만에 외통해요.`
        : `내가 가장 빨리 두면 ${left}번 만에 외통해요.`
      : puzzle.kind === "rooks"
        ? run.step === 0
          ? text.prompt
          : "방법대로 이어 두세요."
        : puzzle.kind !== "mate" || puzzle.mateIn === 1
          ? puzzle.kind === "facing" && inCheck(state.board, "c")
            ? `장군을 받았어요. ${text.prompt}`
            : text.prompt
          : run.step === 0
            ? `${COUNT[puzzle.mateIn]} 수 만에 외통: 첫 수를 두세요.`
            : run.step < puzzle.mateIn - 1
              ? `외통까지 ${COUNT[puzzle.mateIn - run.step]} 수 남았어요.`
              : "이제 외통을 만드세요.";

  return (
    <PuzzleScreen
      game="janggi"
      setTitle={set.title}
      index={index}
      total={set.puzzles.length}
      boardClassName="aspect-[924/1024] w-[min(100%,calc((100dvh-17rem)*0.9))] split:w-[min(calc((100dvh-1.5rem)*0.9),32rem)]"
      board={
        <JanggiBoard
          board={state.board}
          flipped={false}
          legal={
            // 정답 보기(수 보기) 뒤에는 매 수 `nextMove`가 고른 그 수 하나만 둔다(끝내기 연습은 그 배치의 가장 빠른 수)
            shown
              ? legal.filter((m) => m.from === shown.from && m.to === shown.to)
              : legal
          }
          selected={selected}
          onSelect={setSelected}
          onMove={(m) => {
            setSelected(null);
            run.play(m);
            setWhy(wrongReason(puzzle, state, m, run.step));
          }}
          // 수 보기 뒤에는 매 수 둘 기물과 갈 곳에 초록 고리를 둘러, 한이 받은 뒤에도 둘 수를 보인다
          hint={shown}
          lastMove={run.lastMove}
          checkedKing={
            status === "solved" &&
            (puzzle.kind === "mate" ||
              puzzle.kind === "rooks" ||
              puzzle.kind === "endgame")
              ? kingOf(state.board, "h")
              : null
          }
          labels={labels}
        />
      }
      status={status}
      prompt={prompt}
      waitingText="한이 받는 중…"
      solvedText={text.solved}
      wrongText={why?.wrong ?? text.wrong}
      wrongHint={`${why?.hintFirst ? `${why.hintFirst} ` : ""}${why?.wrongHint ?? text.wrongHint}`}
      shown={run.revealed}
      explain={run.explain}
      canHint={puzzle.kind === "endgame" ? best !== null : run.step === 0}
      onHint={() => setSelected(best ? best.from : answer.from)}
      revealLabel={puzzle.kind === "endgame" ? "수 보기" : "정답 보기"}
      onReveal={() => {
        // 끝내기 연습은 지금 판에서 둘 수를 보이고, 틀린 뒤라면(또는 둘 수가 없으면) 처음 판으로 돌려 보인다.
        // 처음 판에서 보일 수도 뒤 수(`nextMove`)와 같은 `endgameBest`로 고른다
        if (puzzle.kind === "endgame") {
          const move =
            status === "play" && best
              ? best
              : endgameBest(puzzleState(puzzle), puzzle.rule);
          if (!move) return;
          run.reveal(move, status === "play" && best !== null);
          setSelected(move.from);
          return;
        }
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
