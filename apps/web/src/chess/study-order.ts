// 체스 수 배우기 목록의 단원과 차례(배우는 차례). 화면(ChessLearn)과 용어 순서 시험(study-order.test.ts)이 함께 쓴다.

import type { StudyUnit } from "@/study/unit";
import { ENDGAME_SETS } from "./endgame";
import { CHESS_OPENING_SETS } from "./openings";

/**
 * 폰 끝내기 문제 묶음. 기본 끝내기 단원 「폰을 퀸으로 만들기」에서 폰의 사각형·이기는 칸·마주 보기를 배운 뒤에 푼다
 * (「킹과 폰」은 이기는 칸으로 킹을 먼저 데려가는 판, 「바깥 패스 폰」은 흑 킹이 폰의 사각형에 붙잡히는 판).
 */
export const PAWN_PUZZLE_SET_IDS: readonly string[] = [
  "king-pawn",
  "outside-pawn",
];

/**
 * 중반 단원의 문제 묶음(쉬운 것부터): 한·두 수 메이트 → 기물을 얻는 전술 넷 → 메이트 주제 둘 → 세 수 메이트.
 * 세 수 메이트는 받는 수를 둘 읽어야 해 가장 어렵다.
 */
export const MIDDLEGAME_SET_IDS: readonly string[] = [
  "mate1",
  "mate2",
  "fork",
  "pin",
  "skewer",
  "discovered",
  "back-rank",
  "deflection",
  "mate3",
];

/** 체스 수 배우기 세 단원(사용자가 정한 짜임, 2026-12-08): 오프닝 → 중반 → 종반. 단원 안은 쉬운 것부터 */
export const CHESS_STUDY_UNITS: readonly StudyUnit[] = [
  {
    id: "opening",
    title: "오프닝",
    summary:
      "이름난 첫 수들을 입문부터 고급까지 등급 차례로 한 수씩 따라 두며, 수마다 왜 그렇게 두는지 익혀요.",
    setIds: CHESS_OPENING_SETS.map((s) => s.id),
  },
  {
    id: "middlegame",
    title: "중반",
    summary: "메이트 수를 찾고, 한 수로 상대 기물을 얻는 전술을 문제로 익혀요.",
    setIds: MIDDLEGAME_SET_IDS,
  },
  {
    id: "endgame",
    title: "종반",
    summary:
      "기물이 적게 남은 판에서 퀸·룩으로 메이트하고, 킹과 폰만으로 폰을 퀸으로 만드는 법을 익혀요.",
    setIds: [...ENDGAME_SETS.map((s) => s.id), ...PAWN_PUZZLE_SET_IDS],
  },
];

/** 목록 차례: 단원 차례대로 묶음 id를 늘어놓는다(문제 묶음·끝내기 단원·오프닝 등급 id는 서로 겹치지 않는다) */
export const CHESS_STUDY_ORDER: readonly string[] = CHESS_STUDY_UNITS.flatMap(
  (u) => u.setIds,
);
