// 체스 수 배우기 목록에 보일 묶음과 그 안의 번호. 화면(ChessLearn)과 번호 고정 시험(study/issued-puzzles.test.ts)이 함께 쓴다.
// 오프닝·문제·엔드게임 자료를 모두 불러와 크므로, 「배우기」를 누르기 전 화면에서는 부르지 않는다.

import { ENDGAME_SETS } from "./endgame";
import { CHESS_OPENING_SETS, openingLabel } from "./openings";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { READING_SETS } from "./reading";
import { CHESS_STUDY_ORDER } from "./study-order";

/** 문제 묶음 */
export const PUZZLE_STUDY_SETS = CHESS_PUZZLE_SETS.map((s) => ({
  id: s.id,
  title: s.title,
  summary: s.summary,
  puzzleIds: s.puzzles.map((p) => p.id),
}));

/** 기본 엔드게임 연습 묶음(퀸·룩 하나·룩 둘·폰을 퀸으로 만들기) */
export const ENDGAME_STUDY_SETS = ENDGAME_SETS.map((s) => ({
  id: s.id,
  title: s.title,
  summary: s.summary,
  puzzleIds: s.drills.map((d) => d.id),
}));

/** 오프닝 수순 묶음(입문·초급·중급·고급) */
const OPENING_STUDY_SETS = CHESS_OPENING_SETS.map((s) => ({
  id: s.id,
  title: s.title,
  summary: s.summary,
  puzzleIds: s.lines.map((l) => l.id),
  labels: s.lines.map(openingLabel),
}));

/** 판 읽기 묶음(설명 + 퀴즈) */
export const READING_STUDY_SETS = READING_SETS.map((s) => ({
  id: s.id,
  title: s.title,
  summary: s.summary,
  puzzleIds: s.quizzes.map((q) => q.id),
}));

/** 배우는 차례(`CHESS_STUDY_ORDER`)대로 늘어놓은 수 배우기 목록 */
export const CHESS_STUDY_SETS = (() => {
  const all = [
    ...OPENING_STUDY_SETS,
    ...PUZZLE_STUDY_SETS,
    ...READING_STUDY_SETS,
    ...ENDGAME_STUDY_SETS,
  ];
  return CHESS_STUDY_ORDER.map((id) => {
    const set = all.find((s) => s.id === id);
    if (!set) throw new Error(`수 배우기 목록에 없는 묶음: ${id}`);
    return set;
  });
})();
