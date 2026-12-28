"use client";

import { reviewRunFor } from "@/components/study/review-run";
import { StudyHome } from "@/components/study/StudyHome";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { CHESS_OPENINGS } from "../openings";
import { useChessStudyProgress } from "../progress";
import { findReading } from "../reading";
import { CHESS_STUDY_UNITS, MIDDLEGAME_SET_IDS } from "../study-order";
import {
  CHESS_STUDY_SETS,
  ENDGAME_STUDY_SETS,
  PUZZLE_STUDY_SETS,
  READING_STUDY_SETS,
} from "../study-sets";
import type { LearnScreen, Screen } from "./ChessApp";
import { ChessEndgameScreen } from "./ChessEndgameScreen";
import { ChessLineScreen } from "./ChessLineScreen";
import { ChessPuzzleScreen } from "./ChessPuzzleScreen";
import { ChessReadingScreen } from "./ChessReadingScreen";
import { chessTutorial } from "./chess-tutorial";

/**
 * 체스 배우기·수 배우기 화면들. 오프닝·문제·엔드게임 자료가 크므로 「배우기」를 눌렀을 때 불러온다
 * (ChessApp이 next/dynamic으로 부른다, 2026-11-25 첫 화면 가볍게)
 */

/** 「오늘 복습」으로 연 문제의 복습 줄(없으면 보통으로 연 문제) */
type Review = readonly string[] | undefined;

/** 체스 화면들의 배경(ChessApp과 같다) */
const BG = "bg-[radial-gradient(ellipse_at_center,#44403c_0%,#1c1917_80%)]";

/** 단원마다 든 것의 수(배우기 목록의 「수 배우기」 칸 글) */
const countOf = (sets: readonly { puzzleIds: readonly string[] }[]) =>
  sets.reduce((n, s) => n + s.puzzleIds.length, 0);
const MIDDLEGAME_COUNT = countOf(
  PUZZLE_STUDY_SETS.filter((s) => MIDDLEGAME_SET_IDS.includes(s.id)),
);
const READING_COUNT = countOf(READING_STUDY_SETS);
const ENDGAME_COUNT =
  countOf(ENDGAME_STUDY_SETS) +
  countOf(PUZZLE_STUDY_SETS.filter((s) => !MIDDLEGAME_SET_IDS.includes(s.id)));

/** 목록에서 고른 것이 수순이면 수순 화면, 엔드게임 연습이면 연습 화면, 판 읽기 퀴즈면 판 읽기 화면, 아니면 문제 화면 */
const studyScreen = (id: string, review?: Review): Screen =>
  id.startsWith("line-")
    ? { kind: "line", lineId: id, review }
    : id.startsWith("end-")
      ? { kind: "endgame", drillId: id, review }
      : findReading(id)
        ? { kind: "reading", quizId: id, review }
        : { kind: "puzzle", puzzleId: id, review };

/** 배우기 화면 하나(튜토리얼 목록·단원, 수 배우기 목록·문제·수순·엔드게임 연습) */
export function ChessLearn({
  screen,
  setScreen,
  onBack,
}: {
  screen: LearnScreen;
  setScreen: (screen: Screen) => void;
  /** 배우기 목록에서 뒤로(첫 화면) */
  onBack: () => void;
}) {
  // 「오늘 복습」으로 연 문제: 다 풀면 복습 줄의 다음 문제로, 줄 끝이면 목록으로
  const reviewOf = (queue: Review, current: string) =>
    reviewRunFor({
      queue,
      current,
      progress: useChessStudyProgress,
      open: (id, q) => setScreen(studyScreen(id, q)),
      done: () => setScreen({ kind: "study", reviewDone: true }),
    });

  switch (screen.kind) {
    case "tutorial":
      return (
        <TutorialHome
          tutorial={chessTutorial}
          onBack={onBack}
          onOpen={(lessonId) => setScreen({ kind: "lesson", lessonId })}
          extra={{
            title: "수 배우기",
            detail: `오프닝·중반·종반 세 단원이에요. 이름난 첫 수들 ${CHESS_OPENINGS.length}개, 메이트·상대 기물 얻기 문제 ${MIDDLEGAME_COUNT}개와 판 읽기 퀴즈 ${READING_COUNT}개, 메이트하고 폰을 퀸으로 만드는 끝내기 연습·문제 ${ENDGAME_COUNT}개가 있어요.`,
            onClick: () => setScreen({ kind: "study" }),
          }}
        />
      );
    case "study":
      return (
        <StudyHome
          title="체스 수 배우기"
          background={BG}
          sets={CHESS_STUDY_SETS}
          units={CHESS_STUDY_UNITS}
          progress={useChessStudyProgress}
          onOpen={(id, review) => setScreen(studyScreen(id, review))}
          onBack={() => setScreen({ kind: "tutorial" })}
          reviewDone={screen.reviewDone ?? false}
        />
      );
    case "puzzle":
      return (
        <ChessPuzzleScreen
          key={screen.puzzleId}
          puzzleId={screen.puzzleId}
          onExit={() => setScreen({ kind: "study" })}
          onOpen={(puzzleId) => setScreen({ kind: "puzzle", puzzleId })}
          review={reviewOf(screen.review, screen.puzzleId)}
        />
      );
    case "line":
      return (
        <ChessLineScreen
          key={screen.lineId}
          lineId={screen.lineId}
          onExit={() => setScreen({ kind: "study" })}
          onOpen={(id) => setScreen(studyScreen(id))}
          review={reviewOf(screen.review, screen.lineId)}
        />
      );
    case "endgame":
      return (
        <ChessEndgameScreen
          key={screen.drillId}
          drillId={screen.drillId}
          onExit={() => setScreen({ kind: "study" })}
          onOpen={(id) => setScreen(studyScreen(id))}
          review={reviewOf(screen.review, screen.drillId)}
        />
      );
    case "reading":
      return (
        <ChessReadingScreen
          key={screen.quizId}
          quizId={screen.quizId}
          onExit={() => setScreen({ kind: "study" })}
          onOpen={(id) => setScreen(studyScreen(id))}
          review={reviewOf(screen.review, screen.quizId)}
        />
      );
    case "lesson":
      return (
        <LessonPlayer
          key={screen.lessonId}
          tutorial={chessTutorial}
          lessonId={screen.lessonId}
          onExit={() => setScreen({ kind: "tutorial" })}
        />
      );
  }
}
