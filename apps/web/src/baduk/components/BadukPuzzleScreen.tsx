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
import { endgameWrong, labelsLeft } from "../endgame-wrong";
import { useBadukStudyProgress } from "../progress";
import {
  BADUK_PUZZLE_SETS,
  type BadukPuzzle,
  type BadukPuzzleSet,
  type CaptureTheme,
  LIFE_SHAPE_NAMES,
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

/** 잡기 문제 모양마다 보이는 글(물음은 `capture-words.ts`). `follow`는 둘째 수부터의 안내(없으면 "계속 몰아 따내세요.") */
const CAPTURE_TEXT: Record<CaptureTheme, { hint: string; follow?: string }> = {
  atari: {
    hint: "단수를 어느 쪽에서 치느냐가 중요해요. 백이 넓은 쪽으로 못 나오게 막아요.",
  },
  ladder: {
    hint: "계속 단수를 치며 몰아요. 백이 뻗을 때마다 활로가 둘을 넘지 않아야 해요.",
  },
  net: {
    hint: "바로 단수를 치면 백이 뻗어 단수에서 벗어나요. 한 칸 떨어져 길을 막아 봐요.",
  },
  snapback: {
    hint: "백 무리에 붙은 빈 자리에 일부러 들어가 봐요. 따이더라도 다시 두면 더 많이 따내요.",
    follow: "같은 자리에 다시 두어 되따내세요.",
  },
  ko: {
    hint: "백 돌 하나를 따내면서 △ 백 돌을 단수로 만드는 자리를 찾아요.",
    follow: "백은 되따내지 못했어요. 이제 따내세요.",
  },
  "long-ladder": {
    hint: "단수를 치면 백은 남은 활로로 뻗어요. 그 자리의 위·아래·왼쪽·오른쪽에 흑 돌이 있어야 뻗어도 활로가 둘뿐이라 다시 단수를 칠 수 있어요.",
  },
  "blocked-net": {
    hint: "두 쪽 단수 모두 축머리에 막혀요. 바로 단수 치지 않고 한 칸 떨어져 백이 나올 길을 막아 봐요.",
  },
  breaker: {
    hint: "단수와 뻗기를 번갈아 둔다고 생각하며 두 쪽 길을 따라가 봐요. 길 위나 바로 옆에 □ 돌이 나오는 쪽은 안 돼요.",
  },
  "throw-in": {
    hint: "바로 단수를 치면 백이 이어 나가요. 백이 이어 나갈 자리에 먼저 한 점을 넣어 봐요.",
  },
  "double-atari": {
    hint: "△ 두 무리의 활로를 하나씩 세어 봐요. 두 무리 모두에 붙은 빈 자리에 두면 둘 다 단수가 돼요.",
    follow: "백이 한쪽을 살렸어요. 남은 쪽을 따내세요.",
  },
  "connect-die": {
    hint: "△ 백 돌의 활로 둘 가운데 한쪽에서 단수를 쳐요. 백이 남은 활로에 두어 이어도, 이어진 무리의 활로가 하나뿐인 쪽을 골라요.",
    follow: "백이 받았어요. 이제 따내세요.",
  },
};

/** 팻감 쓰기에서 백이 받은 뒤(둘째 수)에 틀렸을 때의 글 */
const KO_RETAKE_MISS = {
  wrong: "그 수로는 패를 되따내지 못해요.",
  hint: "팻감을 쓰기 전에 × 표시가 있던 자리에 이제 둘 수 있어요. 그곳에 두면 패를 되따내요.",
};

/** 패로 버티기 글. `follow`는 백이 받은 뒤 */
const KO_FIGHT_TEXT = {
  threat: {
    prompt: "× 자리는 지금 되따낼 수 없어요. 팻감을 쓰세요.",
    follow: "백이 받았어요. 이제 패를 되따내세요.",
    hint: "활로가 둘인 백 돌을 찾아 단수를 쳐요. 백이 받지 않으면 따낼 수 있어야 팻감이에요.",
    solved: "되따냈어요!",
    wrong: "그 수는 팻감이 아니에요.",
  },
  answer: {
    prompt: "백이 팻감을 썼어요. △ 흑 돌을 살려 받으세요.",
    follow: "",
    hint: "△ 흑 돌은 활로가 하나뿐이에요. 그 활로에 두어 이웃 흑 돌과 이어요.",
    solved: "받았어요!",
    wrong: "그 수로는 △ 흑 돌을 잃어요.",
  },
  connect: {
    prompt: "백이 팻감을 썼어요. 받을지, 패를 이을지 골라 두세요.",
    follow: "",
    hint: "△ 흑 돌 수와, 백이 패를 되따내면 잃는 흑 돌 수를 세어 봐요. 잃는 돌이 더 많으면 패를 이어요.",
    solved: "패를 이었어요!",
    wrong: "그 수로는 패를 지고 돌을 더 많이 잃어요.",
  },
} as const;

/** 끝내기 글. `follow`는 선수에 백이 받은 뒤 */
const ENDGAME_TEXT = {
  bigger: {
    prompt: "끝내기가 두 곳(A·B) 남았어요. 큰 곳에 두세요.",
    follow: "",
    hint: "A·B에 흑이 먼저 둘 때와 백이 먼저 둘 때를 견줘, 점수 차가 더 많이 나는 곳을 골라요.",
    wrong: "그곳은 작은 끝내기예요.",
  },
  sente: {
    prompt: "끝내기가 두 곳(A·B) 남았어요. 먼저 둘 곳에 두세요.",
    follow: "백이 받았어요. 남은 곳에 두세요.",
    hint: "두면 백 돌이 단수가 되는 곳이 있나 봐요. 백이 받아야 하는 수(선수)부터 둬요.",
    wrong: "그 수는 후수라 백이 남은 곳을 먼저 둬요.",
  },
  reverse: {
    prompt: "끝내기가 세 곳(A·B·C) 남았어요. 먼저 둘 곳에 두세요.",
    follow: "백이 뒀어요. 남은 곳에 두세요.",
    hint: "백이 두면 흑 돌이 단수가 되는 곳(백의 선수)이 있나 봐요. 그곳을 흑이 먼저 막아요.",
    wrong: "그곳부터 두면 백이 선수로 두고 남은 곳까지 가져가요.",
  },
  double: {
    prompt: "끝내기가 세 곳(A·B·C) 남았어요. 먼저 둘 곳에 두세요.",
    follow: "백이 받았어요. 남은 곳에 두세요.",
    hint: "흑이 두어도, 백이 두어도 상대 돌이 단수가 되는 곳을 찾아요. 그곳부터 둬요.",
    wrong: "그곳부터 두면 백이 양선수 자리에 선수로 둬요.",
  },
  compare: {
    prompt: "끝내기가 세 곳(A·B·C) 남았어요. 어디부터 둘지 첫 수만 두세요.",
    follow: "",
    hint: "역끝내기 크기에 남은 작은 후수 크기를 더해, 큰 후수 크기와 견줘 봐요. 큰 쪽부터 둬요.",
    wrong: "그곳부터 두면 다른 순서보다 흑이 손해예요.",
  },
  four: {
    prompt: "끝내기가 네 곳(A·B·C·D) 남았어요. 어디부터 둘지 첫 수만 두세요.",
    follow: "",
    hint: "곳마다 크기와, 두면 상대가 꼭 받아야 하는지 봐요. 양선수, 흑의 선수, 큰 후수 차례로 둬요.",
    wrong: "그곳부터 두면 다른 순서보다 흑이 손해예요.",
  },
  "four-reverse": {
    prompt: "끝내기가 네 곳(A·B·C·D) 남았어요. 어디부터 둘지 첫 수만 두세요.",
    follow: "",
    hint: "백의 선수 자리부터 막을 때와 가장 큰 후수부터 둘 때, 흑이 먼저 두는 두 곳의 크기를 더해 견줘 봐요.",
    wrong: "그곳부터 두면 다른 순서보다 흑이 손해예요.",
  },
} as const;

/** 수상전 글 */
const RACE_TEXT = {
  prompt: "수상전이에요. △ 백 무리를 먼저 따내세요.",
  solved: "수상전에서 이겼어요!",
  wrong: "그 수로는 백이 먼저 흑 무리를 따내요.",
  hint: "두 무리가 함께 쓰는 공동 공배를 메우면 흑 공배도 줄어요. 백 무리에만 붙은 바깥 공배를 찾아요.",
} as const;

/** 수상전 응용(끝까지 두어 따내기): 백이 받은 뒤에도 흑이 따낼 때까지 둔다 */
const RACE_APPLY_TEXT = {
  prompt: "수상전을 끝까지 두어 △ 백 무리를 따내세요.",
  follow: "백이 흑 공배를 메웠어요. 계속 두어 △ 백 무리를 따내세요.",
  solved: "수상전을 끝까지 두어 이겼어요!",
  hint: "백이 두면 넓은 빈 곳으로 나가거나 약한 백 돌과 이어지는 자리, 흑이 두면 약한 흑 돌과 이어져 흑 공배가 느는 자리를 먼저 찾아요. 그다음은 메운 돌이 단수가 되지 않는 백의 바깥 공배부터 메우고, 공동 공배는 마지막에 메워요.",
} as const;

/** 유가무가·큰 눈: 먼저 수를 세어 판단하고, 흑이 따내는 판이면 이어서 끝까지 둔다 */
const RACE_EYES_TEXT = {
  judge:
    "흑이 먼저 둘 때 □ 흑 무리와 △ 백 무리의 수를 세고, 누가 먼저 따낼지 골라요.",
  prompt: "판단대로 흑이 먼저 따내요. 끝까지 두어 △ 백 무리를 따내세요.",
  follow: "백이 받았어요. 계속 두어 △ 백 무리를 따내세요.",
  solved: "수상전을 끝까지 두어 이겼어요!",
  judged: "수를 바르게 세어 판단했어요!",
  hint: "백 공배를 하나씩 메워요. 둘 때마다 두 무리의 수를 다시 세어, 흑 수가 백 수보다 적어지지 않는 수를 골라요. 내 눈은 메우지 않아요.",
} as const;

/** 유가무가·큰 눈 판단 고르기의 맞음·틀림 말 */
const JUDGE_FEEDBACK = { right: "맞았어요.", wrong: "다시 세어 봐요." };

/**
 * 수상전 응용의 틀린 수 글: 판정이 돌려준 까닭(`judgeRaceApply`)마다 다르다.
 * 까닭과 읽기 결과가 맞는지는 race-apply-play-suite.ts가 모든 수순에서 본다
 */
const RACE_APPLY_WRONG: Record<RaceWrong, string> = {
  lose: "그 수로는 백이 먼저 흑 무리를 따내요.",
  noCapture: "그 수는 백 무리의 공배를 메우지 않아요.",
  selfAtari:
    "그 자리를 지금 메우면 메운 흑 돌이 단수가 되어 백이 따낼 수 있어요.",
};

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
      if (judged.reason) setRaceWrong(judged.reason);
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
  const shape = puzzle.kind === "life" ? puzzle.shape : undefined;
  const widen = puzzle.kind === "life" && puzzle.widen === true;
  const narrow = puzzle.kind === "life" && puzzle.narrow === true;
  const falseEye = puzzle.kind === "life" && puzzle.falseEye === true;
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
        : (capture?.follow ?? "계속 몰아 따내세요.")
      : race
        ? run.step > 0 && "follow" in race
          ? race.follow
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
                : live
                  ? "그 수로는 살 수 없어요."
                  : "그 수로는 백이 살아요."
      }
      wrongHint={
        endgame
          ? (wrongSpot?.hint ?? endgame.hint)
          : koMiss
            ? koMiss.hint
            : capture
              ? captureMiss.hint
              : race
                ? race.hint
                : shape
                  ? `${LIFE_SHAPE_NAMES[shape]}의 급소를 먼저 차지해요.`
                  : widen
                    ? "눈 자리가 좁아요. 판 맨 끝 줄에서 백이 들어올 길목을 먼저 막아요."
                    : narrow
                      ? "백이 판 맨 끝 줄에 두면 눈 자리가 넓어져요. 그 길목을 먼저 막아요."
                      : falseEye
                        ? "사방이 백 돌로 막힌 빈 자리 둘레를 봐요. 둘레 백 돌이 이어질 자리에 흑이 먼저 둬요."
                        : live
                          ? "눈 자리를 둘로 나누는 곳을 찾아요."
                          : "백이 두면 두 눈이 되는 자리(급소)를 먼저 차지해요."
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
