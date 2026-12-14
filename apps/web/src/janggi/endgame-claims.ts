/*
 * 끝내기 「남은 기물로 외통할 수 있나」 소개 글(puzzles.ts 묶음 `endgame`)이 말하는 외통 여부와 그 근거(승패표 기록).
 * endgame-lesson.test.ts가 줄마다 기록(endgame-table-checked.json)의 외통하는 배치 비율·가장 긴 수와 맞는지,
 * 소개 글에 그 줄의 말(`phrase`)이 있는지 본다. 글을 고치면 이 줄도 함께 고친다.
 * 글에서 뺀 조합별 비율(한에 사 하나·둘, 빅장 금지)은 docs/60 2-4절 「만든 것」에 있다.
 */

/**
 * 외통 갈래(초 차례로 놓일 수 있는 배치 가운데 초가 외통하는 배치의 비율)
 * - none: 외통하는 배치가 없다
 * - near: 외통하는 배치는 초가 두 번 안에 외통하는 배치뿐이다(가장 긴 것이 3수 이하, 없어도 된다)
 * - all: 모든 배치에서 외통한다
 * - [하한, 상한): 비율이 그 사이이고 두 번 넘게 걸리는 배치도 있다(하한이 0이면 비율만 본다)
 */
export type Verdict = "none" | "near" | "all" | readonly [number, number];

export interface EndgameClaim {
  /** 조합 열쇠(materialKey): 「R+C/0」 = 초 차·포, 한 궁만 */
  key: string;
  rule: "score" | "forbidden";
  verdict: Verdict;
  /** 소개 글에서 이 갈래를 말하는 부분 */
  phrase: string;
  /** 이 조합의 연습이 있다 */
  practice?: boolean;
}

const ONE = ["R", "C", "N", "E", "P"] as const;
/** 차도 졸도 없는 둘 */
const NO_ROOK_NO_PAWN = ["C+C", "C+N", "C+E", "N+N", "N+E", "E+E"] as const;
const many = (
  keys: readonly string[],
  verdict: Verdict,
  phrase: string,
  practice = false,
): EndgameClaim[] =>
  keys.map((key) => ({
    key,
    rule: "score",
    verdict,
    phrase,
    ...(practice ? { practice } : {}),
  }));

const HARDER =
  "한에 사가 남으면 차와 포, 차와 졸, 차가 없는 조합은 외통하기가 훨씬 어려워져요";

/** 모두 기본 규칙(빅장은 점수로) */
export const ENDGAME_CLAIMS: readonly EndgameClaim[] = [
  // 한에 궁만
  ...many(
    ONE.map((k) => `${k}/0`),
    "none",
    "기물 하나로는 차라도 외통할 수 없어요",
  ),
  ...many(
    [...ONE.map((k) => `${k}+A/0`), "A+A/0"],
    "none",
    "사가 함께 남아도 외통할 수 없어요",
  ),
  ...many(
    ["R+C/0", "R+N/0", "R+E/0", "R+P/0"],
    [0.8, 1],
    "차와 포·마·상·졸 가운데 하나가 함께 남으면 놓을 수 있는 배치 열 가지 가운데 여덟 가지 넘게 외통할 수 있어요",
    true,
  ),
  ...many(
    NO_ROOK_NO_PAWN.map((k) => `${k}/0`),
    "near",
    "차가 없으면 졸이 있어야 해요",
  ),
  ...many(["N+P/0", "E+P/0"], [0.5, 0.6], "마와 졸, 상과 졸은 절반 남짓", true),
  ...many(["P+P/0"], [0.33, 0.4], "졸 둘은 셋에 하나 남짓", true),
  // 한에 궁과 사 하나: 궁만일 때(위)보다 비율이 크게 준다
  ...many(["R+C/1", "R+P/1"], [0.15, 0.2], HARDER),
  ...many(["N+P/1", "E+P/1", "P+P/1"], [0.01, 0.02], HARDER),
  ...many(
    [...NO_ROOK_NO_PAWN, "C+P"].map((k) => `${k}/1`),
    [0, 0.01],
    HARDER,
  ),
];

/** 기록 한 줄의 외통 갈래가 글의 갈래에 드는가 */
export function verdictOf(r: {
  positions: number;
  wins: number;
  longest: number;
}): (v: Verdict) => boolean {
  return (v) => {
    if (v === "none") return r.wins === 0;
    if (v === "near") return r.longest <= 3;
    if (v === "all") return r.wins === r.positions;
    const ratio = r.wins / r.positions;
    // 하한이 0이면 「거의 외통하지 못한다」라 가장 긴 수는 보지 않는다
    return (v[0] === 0 || r.longest > 3) && ratio >= v[0] && ratio < v[1];
  };
}
