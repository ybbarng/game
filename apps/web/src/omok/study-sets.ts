// 오목 수 배우기 목록에 보일 묶음과 그 안의 번호. 화면(OmokLearn)과 번호 고정 시험(study/issued-puzzles.test.ts)이 함께 쓴다.

import { OMOK_PUZZLE_SETS } from "./puzzles";
import { REVIVE_IDS, REVIVE_SET } from "./revive-puzzles";

export const OMOK_STUDY_SETS = [
  ...OMOK_PUZZLE_SETS.map((s) => ({
    id: s.id,
    title: s.title,
    summary: s.summary,
    puzzleIds: s.puzzles.map((p) => p.id),
  })),
  {
    id: REVIVE_SET.id,
    title: REVIVE_SET.title,
    summary: REVIVE_SET.summary,
    puzzleIds: REVIVE_IDS,
  },
];
