"use client";

import { reviewRunFor } from "@/components/study/review-run";
import { StudyHome } from "@/components/study/StudyHome";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { BADUK_FUSEKI_SET } from "../fuseki";
import { BADUK_JOSEKI_SET } from "../joseki";
import { useBadukStudyProgress, useBadukTutorialProgress } from "../progress";
import { BADUK_PUZZLE_SETS } from "../puzzles";
import { BADUK_STUDY_LESSONS } from "../study-lessons";
import { BADUK_STUDY_UNITS, unitOf, unitSets } from "../study-units";
import type { LearnScreen, Origin, Screen } from "./BadukApp";
import { BadukLineScreen } from "./BadukLineScreen";
import { BadukPuzzleScreen } from "./BadukPuzzleScreen";
import { BadukStudyUnits } from "./BadukStudyUnits";
import { badukStudyLessons, badukTutorial } from "./baduk-tutorial";

/**
 * 바둑 배우기·수 배우기 화면들. 문제·정석·포석·단원 자료가 크므로 첫 화면 묶음에 싣지 않고 「배우기」를 눌렀을 때
 * 불러온다(BadukApp이 next/dynamic으로 부른다, 2026-11-25 첫 화면 가볍게)
 */

/** 「오늘 복습」으로 연 문제의 복습 줄(없으면 보통으로 연 문제) */
type Review = readonly string[] | undefined;

/** 바둑 화면들의 배경(BadukApp과 같다) */
const BG = "bg-[radial-gradient(ellipse_at_center,#57534e_0%,#1c1917_80%)]";

/** 배우기 목록의 「수 배우기」 칸 설명: 단원 수와 그 안의 문제·읽는 단원·따라 두기 수 */
const STUDY_DETAIL = `기초부터 끝내기까지 단원 ${BADUK_STUDY_UNITS.length}개에 돌 잡기·살리기 문제 ${BADUK_PUZZLE_SETS.reduce((n, s) => n + s.puzzles.length, 0)}개, 읽는 단원 ${BADUK_STUDY_LESSONS.length}개, 구석에서 흔히 두는 정해진 수 ${BADUK_JOSEKI_SET.lines.length}개, 빈 판 첫 몇 수 ${BADUK_FUSEKI_SET.lines.length}개가 있어요.`;

/** 문제·수순·읽는 단원에서 나가면 그것이 든 단원의 묶음 목록으로 */
const backTo = (id: string): Screen => ({
  kind: "study",
  unit: unitOf(id)?.id,
});

/** 목록에서 고른 것이 수순이면 수순 화면, 단원이면 단원 화면, 아니면 문제 화면. `origin`은 연 곳 */
const studyScreen = (id: string, review?: Review, origin?: Origin): Screen =>
  id.startsWith("line-")
    ? { kind: "line", lineId: id, review, origin }
    : id.startsWith("lesson-")
      ? { kind: "studyLesson", lessonId: id }
      : { kind: "puzzle", puzzleId: id, review, origin };

/** 「← 목록」으로 돌아갈 곳: 연 곳(단원 화면·단원 목록), 모르면 그 문제가 든 단원 */
const exitTo = (id: string, origin: Origin | undefined): Screen =>
  origin ? { kind: "study", unit: origin.unit } : backTo(id);

/** 배우기 화면 하나(튜토리얼 목록·단원, 수 배우기 목록·문제·수순·단원) */
export function BadukLearn({
  screen,
  setScreen,
  onBack,
}: {
  screen: LearnScreen;
  setScreen: (screen: Screen) => void;
  /** 배우기 목록에서 뒤로(첫 화면) */
  onBack: () => void;
}) {
  // 「오늘 복습」으로 연 문제: 다 풀면 복습 줄의 다음 문제로, 줄 끝이면 복습을 시작한 곳(단원 화면·단원 목록)으로
  const reviewOf = (queue: Review, current: string, origin?: Origin) =>
    reviewRunFor({
      queue,
      current,
      progress: useBadukStudyProgress,
      open: (id, q) => setScreen(studyScreen(id, q, origin)),
      done: () =>
        setScreen({ kind: "study", unit: origin?.unit, reviewDone: true }),
    });

  switch (screen.kind) {
    case "tutorial":
      return (
        <TutorialHome
          tutorial={badukTutorial}
          onBack={onBack}
          onOpen={(lessonId) => setScreen({ kind: "lesson", lessonId })}
          extra={{
            title: "수 배우기",
            detail: STUDY_DETAIL,
            onClick: () => setScreen({ kind: "study" }),
          }}
        />
      );
    case "study": {
      const unit = BADUK_STUDY_UNITS.find((u) => u.id === screen.unit);
      if (!unit)
        return (
          <BadukStudyUnits
            background={BG}
            onOpenUnit={(id) => setScreen({ kind: "study", unit: id })}
            onOpen={(id, review) => setScreen(studyScreen(id, review, {}))}
            onBack={() => setScreen({ kind: "tutorial" })}
            reviewDone={screen.reviewDone ?? false}
          />
        );
      return (
        <StudyHome
          key={unit.id}
          title={unit.title}
          background={BG}
          sets={unitSets(unit)}
          progress={useBadukStudyProgress}
          onOpen={(id, review) =>
            setScreen(studyScreen(id, review, { unit: unit.id }))
          }
          onBack={() => setScreen({ kind: "study" })}
          reviewDone={screen.reviewDone ?? false}
        />
      );
    }
    case "studyLesson":
      return (
        <LessonPlayer
          key={screen.lessonId}
          tutorial={badukStudyLessons}
          lessonId={screen.lessonId}
          onExit={() => {
            // 끝낸 단원은 수 배우기 목록에도 ✓로 남긴다
            const id = screen.lessonId;
            if (useBadukTutorialProgress.getState().completed.includes(id))
              useBadukStudyProgress.getState().solve(id);
            setScreen(backTo(id));
          }}
        />
      );
    case "line":
      return (
        <BadukLineScreen
          key={screen.lineId}
          lineId={screen.lineId}
          onExit={() => setScreen(exitTo(screen.lineId, screen.origin))}
          onOpen={(id) => setScreen(studyScreen(id, undefined, screen.origin))}
          review={reviewOf(screen.review, screen.lineId, screen.origin)}
        />
      );
    case "puzzle":
      return (
        <BadukPuzzleScreen
          key={screen.puzzleId}
          puzzleId={screen.puzzleId}
          onExit={() => setScreen(exitTo(screen.puzzleId, screen.origin))}
          onOpen={(puzzleId) =>
            setScreen({ kind: "puzzle", puzzleId, origin: screen.origin })
          }
          review={reviewOf(screen.review, screen.puzzleId, screen.origin)}
        />
      );
    case "lesson":
      return (
        <LessonPlayer
          key={screen.lessonId}
          tutorial={badukTutorial}
          lessonId={screen.lessonId}
          onExit={() => setScreen({ kind: "tutorial" })}
        />
      );
  }
}
