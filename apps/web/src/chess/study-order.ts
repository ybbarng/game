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
 * 룩 끝내기 기초(docs/60 3절 3번, 커리큘럼 중급): 폰 끝내기 문제 뒤에 둔다. 폰을 퀸으로 만들기·승급을 알고 나서
 * 킹+룩+폰 대 킹+룩을 다룬다. 이기는 쪽 「루세나 자리에서 이기기」 → 지키는 쪽 「필리도르 자리에서 비기기」
 * (이기는 판을 먼저 보면 지키는 쪽이 무엇을 막아야 하는지 알 수 있다)
 */
export const ROOK_ENDING_SET_IDS: readonly string[] = [
  "end-lucena",
  "end-philidor",
];

/**
 * 비숍과 나이트로 메이트(docs/60 2-3절, 커리큘럼 중급): 룩 끝내기 뒤, 종반 맨 끝에 둔다. 기본 메이트 가운데 가장 어렵고
 * 수순(W 기동)이 길어, 퀸·룩 메이트와 「막는 줄」 같은 생각을 먼저 익힌 뒤에 한다
 */
export const KBNK_SET_IDS: readonly string[] = ["end-bn"];

/**
 * 퀸 대 폰(docs/60 2-3절, 커리큘럼 중급): 룩 끝내기 뒤, 비숍과 나이트 앞에 둔다. 「폰을 퀸으로 만들기」의 승급과 퀸 메이트를
 * 알고 나서 하고, 비숍과 나이트처럼 긴 수순을 외우지 않아도 된다. 강의 + 연습(`end-qp`) 뒤에 이기나 비기나 문제(`qp-judge`)
 */
export const QP_SET_IDS: readonly string[] = ["end-qp", "qp-judge"];

/**
 * 룩 대 폰(docs/60 2-3절, 커리큘럼 중급): 퀸 대 폰 뒤, 비숍과 나이트 앞에 둔다. 승급 칸·표·연습 약속을 같은 꼴로 쓴다.
 * 강의 + 연습(`end-rp`) 뒤에 자르기·경주 세기 문제(`rp-judge`)
 */
export const RP_SET_IDS: readonly string[] = ["end-rp", "rp-judge"];

/**
 * 스테일메이트로 비기는 수비(docs/60 2-3절, 커리큘럼 중급): 룩 대 폰 뒤, 비숍과 나이트 앞에 둔다. 퀸 대 폰에서 본 「구석으로 가
 * 스테일메이트를 노림」을 지는 쪽에서 다시 다루고, 무한 체크·요새를 더한다(설명 + 문제 `draw-defense`)
 */
export const DRAW_DEFENSE_SET_IDS: readonly string[] = ["draw-defense"];

/** 기본 끝내기 단원(퀸·룩·룩 둘·폰을 퀸으로)의 묶음 id */
const BASIC_ENDGAME_SET_IDS = ENDGAME_SETS.map((s) => s.id).filter(
  (id) =>
    !ROOK_ENDING_SET_IDS.includes(id) &&
    !KBNK_SET_IDS.includes(id) &&
    !QP_SET_IDS.includes(id) &&
    !RP_SET_IDS.includes(id),
);

/**
 * 중반 단원의 판 읽기 묶음(reading.ts): 폰 구조 낱말 → 열린 줄과 룩 → 전초기지와 나이트 → 좋은 비숍과 나쁜 비숍.
 * 앞 묶음의 낱말(외톨이 폰·구멍·c줄처럼 부르기)을 뒤 묶음이 쓴다.
 */
export const READING_SET_IDS: readonly string[] = [
  "read-pawns",
  "read-files",
  "read-outposts",
  "read-bishops",
];

/**
 * 전술 더하기(2026-12-08, docs/60 3절 2번): 이중 체크 → 지키는 기물 없애기 → 과부하 → 사이에 끼우기 → 중간 수.
 * 이중 체크는 「킹만 움직일 수 있다」 하나로 풀리고 발견 공격을 이어 받아 가장 쉽다. 지키는 기물 없애기는 바로 앞
 * 빗나가게 하기처럼 지키는 기물을 다루되 잡아서 없앤다. 과부하는 한 기물이 지키는 것 둘을 함께 봐야 하고,
 * 사이에 끼우기는 멀리서 지키는 줄까지 찾아야 한다. 중간 수는 눈앞의 잡기를 미루고 체크부터 둬야 해 가장 뒤에 둔다
 * (docs/26 6절 「전술 더하기」).
 */
export const MORE_TACTIC_SET_IDS: readonly string[] = [
  "double-check",
  "undermining",
  "overload",
  "interference",
  "intermezzo",
];

/**
 * 전술 더하기 둘째 묶음(2026-12-12, docs/26 6절 「전술 더하기 둘째 묶음」): 갇힌 기물 → 길 비우기. 갇힌 기물은 노린 기물이 갈
 * 칸을 하나하나 보면 된다(데스페라도는 문제 없이 이 묶음 소개에서 설명한다). 길 비우기는 첫 수로 비켜 놓고 다음 수에 다른 기물이
 * 그 길을 쓰는 것까지 두 수를 읽어야 해 뒤에 둔다. 끌어들이기(2026-12-27)는 내준 기물을 흑이 잡은 뒤의 포크까지 읽어 길 비우기
 * 다음이다. 엑스레이(2026-12-16)는 흑 기물 너머의 내 기물까지 세어 잡기 손익을 따져야 해 맨 뒤에 둔다
 */
export const STATIC_TACTIC_SET_IDS: readonly string[] = [
  "trapped",
  "clearance",
  "decoy",
  "xray",
];

/**
 * 중반 단원의 묶음(쉬운 것부터): 한·두 수 메이트 → 기물을 얻는 전술 넷 → 메이트 주제 둘 → 전술 더하기 다섯 → 전술 더하기 둘째 묶음
 * → 판 읽기 넷 → 세 수 메이트.
 * 계산(메이트·전술)을 판 읽기보다 앞에 둔다. 기물을 공짜로 잃지 않고 메이트를 놓치지 않는 것이 먼저이고(커리큘럼 입문·초급),
 * 판 읽기는 그다음에 「무엇을 노리고 둘까」를 정하는 낱말이다(커리큘럼에서 폰 구조·열린 줄은 초급 뒤쪽, 전초기지·비숍은 중급).
 * 세 수 메이트는 받는 수를 둘 읽어야 해 가장 어려워 맨 뒤에 둔다(docs/26 6절 「세 단원」).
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
  ...MORE_TACTIC_SET_IDS,
  ...STATIC_TACTIC_SET_IDS,
  ...READING_SET_IDS,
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
    summary:
      "메이트 수를 찾고 한 수로 상대 기물을 얻는 전술을 문제로 익혀요. 이어서 폰 배치와 기물을 둘 자리를 판에서 알아보는 낱말을 퀴즈로 익혀요.",
    setIds: MIDDLEGAME_SET_IDS,
  },
  {
    id: "endgame",
    title: "종반",
    summary:
      "기물이 적게 남은 판에서 퀸·룩으로 메이트하고, 킹과 폰만으로 폰을 퀸으로 만드는 법을 익혀요. 이어서 룩과 폰이 남은 판에서 이기는 법과 비기는 법, 퀸이나 룩으로 폰을 막는 법, 지는 쪽에서 스테일메이트와 무한 체크로 비기는 법, 비숍과 나이트로 메이트하는 법을 익혀요.",
    setIds: [
      ...BASIC_ENDGAME_SET_IDS,
      ...PAWN_PUZZLE_SET_IDS,
      ...ROOK_ENDING_SET_IDS,
      ...QP_SET_IDS,
      ...RP_SET_IDS,
      ...DRAW_DEFENSE_SET_IDS,
      ...KBNK_SET_IDS,
    ],
  },
];

/** 목록 차례: 단원 차례대로 묶음 id를 늘어놓는다(문제 묶음·끝내기 단원·오프닝 등급 id는 서로 겹치지 않는다) */
export const CHESS_STUDY_ORDER: readonly string[] = CHESS_STUDY_UNITS.flatMap(
  (u) => u.setIds,
);
