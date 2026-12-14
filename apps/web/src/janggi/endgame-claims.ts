/*
 * 끝내기 「남은 기물로 이길 수 있나」 소개 글(puzzles.ts 묶음 `endgame`)이 말하는 승패와 그 근거(승패표 기록).
 * endgame-lesson.test.ts가 줄마다 기록(endgame-table-checked.json)의 이기는 판 비율·가장 긴 수와 맞는지,
 * 소개 글에 그 줄의 말(`phrase`)이 있는지 본다. 글을 고치면 이 줄도 함께 고친다.
 */

/**
 * 승패 갈래(초 차례로 놓일 수 있는 판 가운데 초가 외통으로 이기는 판의 비율)
 * - none: 이기는 판이 없다
 * - near: 이기는 판은 초가 두 수 안에 외통하는 판뿐이다(가장 긴 것이 3수 이하)
 * - all: 모든 판을 이긴다
 * - [하한, 상한): 비율이 그 사이이고 두 수 넘게 걸리는 판도 있다(하한이 0이면 비율만 본다)
 */
export type Verdict = "none" | "near" | "all" | readonly [number, number];

export interface EndgameClaim {
  /** 짜임 열쇠(materialKey): 「R+C/0」 = 초 차·포, 한 궁만 */
  key: string;
  rule: "score" | "forbidden";
  verdict: Verdict;
  /** 소개 글에서 이 승패를 말하는 부분 */
  phrase: string;
  /** 이 짜임의 연습이 있다 */
  practice?: boolean;
}

const ONE = ["R", "C", "N", "E", "P"] as const;
const many = (
  keys: readonly string[],
  rule: "score" | "forbidden",
  verdict: Verdict,
  phrase: string,
  practice = false,
): EndgameClaim[] =>
  keys.map((key) => ({
    key,
    rule,
    verdict,
    phrase,
    ...(practice ? { practice } : {}),
  }));

export const ENDGAME_CLAIMS: readonly EndgameClaim[] = [
  // 기본 규칙, 한에 궁만
  ...many(
    ONE.map((k) => `${k}/0`),
    "score",
    "none",
    "기물 하나로는 차라도 이길 수 없어요",
  ),
  ...many(
    [...ONE.map((k) => `${k}+A/0`), "A+A/0"],
    "score",
    "none",
    "사가 함께 남아도 이길 수 없어요",
  ),
  ...many(
    ["R+R/0", "R+N/0", "R+E/0"],
    "score",
    [0.9, 1],
    "차 둘, 차와 마, 차와 상은 열 가지 가운데 아홉 가지 넘게 이겨요",
  ),
  ...many(
    ["R+C/0", "R+N/0", "R+E/0", "R+P/0"],
    "score",
    [0.8, 1],
    "차와 포·마·상·졸 가운데 하나가 함께 남으면 놓을 수 있는 배치 열 가지 가운데 여덟 가지 넘게",
    true,
  ),
  ...many(
    ["N+P/0", "E+P/0"],
    "score",
    [0.5, 0.6],
    "마와 졸, 상과 졸은 절반 남짓",
    true,
  ),
  ...many(["P+P/0"], "score", [0.33, 0.4], "졸 둘은 셋에 하나 남짓", true),
  ...many(
    ["C+N/0", "C+E/0", "C+P/0", "N+N/0", "N+E/0", "E+E/0"],
    "score",
    "near",
    "처음 놓인 자리에서 이미 내가 두 번 안에 외통할 수 있는 경우 말고는 이길 수 없어요",
  ),
  ...many(["C+C/0"], "score", "none", "포 둘"),
  // 기본 규칙, 한에 궁과 사 하나
  ...many(
    ["R+R/1", "R+N/1", "R+E/1"],
    "score",
    [0.9, 1],
    "차 둘, 차와 마, 차와 상은 여전히 열 가지 가운데 아홉 가지 넘게",
  ),
  ...many(
    ["R+C/1", "R+P/1"],
    "score",
    [0.15, 0.2],
    "차와 포, 차와 졸은 여섯 가지에 하나쯤",
  ),
  ...many(
    ["N+P/1", "E+P/1", "P+P/1"],
    "score",
    [0.01, 0.02],
    "백 가지에 한두 가지만",
  ),
  // 기본 규칙, 한에 궁과 사 둘
  ...many(
    ["R+R/2"],
    "score",
    [0.9, 1],
    "한에 사가 둘 남으면 차 둘만 열 가지 가운데 아홉 가지 넘게",
  ),
  ...many(["R+N/2"], "score", [0.3, 0.37], "차와 마는 셋에 하나쯤"),
  ...many(["R+E/2"], "score", [0.15, 0.2], "차와 상은 여섯 가지에 하나쯤"),
  ...many(
    ["R+C/2", "R+P/2"],
    "score",
    [0.05, 0.08],
    "차와 포·차와 졸은 열다섯 가지에 하나쯤",
  ),
  ...many(
    [
      "C+C/2",
      "C+N/2",
      "C+E/2",
      "C+P/2",
      "N+N/2",
      "N+E/2",
      "N+P/2",
      "E+E/2",
      "E+P/2",
      "P+P/2",
    ],
    "score",
    [0, 0.01],
    "차가 없는 조합은 백 가지에 하나도 못 이겨요",
  ),
  // 빅장 금지
  ...many(
    ["R/0", "R/1"],
    "forbidden",
    "all",
    "차 하나로도 궁만 남은 한이나 궁과 사 하나가 남은 한을 늘 이겨요",
  ),
];

/** 기록 한 줄의 승패 갈래가 글의 갈래에 드는가 */
export function verdictOf(r: {
  positions: number;
  wins: number;
  longest: number;
}): (v: Verdict) => boolean {
  return (v) => {
    if (v === "none") return r.wins === 0;
    if (v === "near") return r.wins > 0 && r.longest <= 3;
    if (v === "all") return r.wins === r.positions;
    const ratio = r.wins / r.positions;
    // 하한이 0이면 「~에 하나도 못 이긴다」라 가장 긴 수는 보지 않는다
    return (v[0] === 0 || r.longest > 3) && ratio >= v[0] && ratio < v[1];
  };
}
