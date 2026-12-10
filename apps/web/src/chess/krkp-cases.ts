/*
 * 룩 대 폰 문제 판과 판정에 쓰는 셈(docs/26 6절 「룩 대 폰」). 모두 백 차례이고, 백은 킹·룩, 흑은 킹·폰이다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다.
 * - cut(룩으로 자르기, 「이기나 비기나」): 룩이 흑 킹과 폰 사이 세로줄에 서고 흑 킹이 룩 세로줄에서 두 줄 넘게 떨어져 있으면
 *   이긴다. 비김 문제는 흑 킹이 폰 곁에 있고 룩이 폰 뒤(같은 세로줄)에 있는 판이다. 정답은 bench가 정확한 표로 센 값이고
 *   (`krkp-checked.json`), 단위 시험이 이 단원의 판정(`rpJudge`)과 같은지 본다
 * - race(내 킹 경주, 「몇 수 늦나·빠르나」): 흑 킹이 폰 곁에 있고 룩으로 자르지 못한 판. 정답은 경주 셈(`rpLate`) 자체이고,
 *   오답은 이름 붙은 틀린 셈(`RP_MISTAKES`)에서만 나온다. 해설이 말하는 이김·비김(`result`)은 bench가 정확한 표와 견준다
 * 판정 규칙: 경주로 늦지 않으면 이기고, 폰이 3·2번째 가로줄에 있는데 세 수 넘게(세 수 포함) 늦으면 비긴다.
 * 규칙이 표와 얼마나 맞는지(가족별 이기는 비율)는 bench 기록 `families`에 있다.
 */

/** 문제가 가르치는 개념(머리 주석) */
export type RpConcept = "cut" | "race";

/** 문제 판 하나: 백 킹, 룩, 흑 킹, 흑 폰 칸과 개념 */
export interface RpCase {
  id: string;
  wk: string;
  r: string;
  bk: string;
  p: string;
  concept: RpConcept;
  /** 경주 문제의 정확한 표 결과(해설에 쓴다, bench 기록과 시험이 견준다) */
  result?: "win" | "draw";
}

const fileOf = (s: string) => s.charCodeAt(0) - 97;
const rankOf = (s: string) => Number(s[1]);

/** 두 칸 사이 킹 걸음 수(칸 이름) */
export const rpKingSteps = (a: string, b: string) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** 승급 칸: 흑 폰 바로 앞 칸들을 지나 닿는 1번째 가로줄 칸 */
export const rpPromotionSquare = (p: string) => `${p[0]}1`;

/** 폰이 승급할 때까지 남은 수(2번째 가로줄이면 1) */
export const rpPawnMoves = (p: string) => rankOf(p) - 1;

/** 내 킹이 승급 칸까지 가는 걸음 */
export const rpKingMoves = (c: Pick<RpCase, "wk" | "p">) =>
  rpKingSteps(c.wk, rpPromotionSquare(c.p));

/** 내 킹이 폰보다 늦는 수(0 이하면 늦지 않는다) */
export const rpLate = (c: Pick<RpCase, "wk" | "p">) =>
  rpKingMoves(c) - rpPawnMoves(c.p);

/**
 * 룩이 흑 킹을 폰에서 잘라 놓았나: 룩이 흑 킹과 폰 사이 세로줄에 있고, 흑 킹이 룩 세로줄에서 두 줄 넘게 떨어져 있다
 * (`@game/chess-ai` `rpCutOff`와 같은 셈, 시험이 견준다)
 */
export function rpCut(c: Pick<RpCase, "r" | "bk" | "p">): boolean {
  const rf = fileOf(c.r);
  const kf = fileOf(c.bk);
  const pf = fileOf(c.p);
  const between = (kf < rf && rf < pf) || (pf < rf && rf < kf);
  // 폰이 바로 잡을 수 있는 룩(폰 앞 대각선 칸)은 자른 것으로 치지 않는다
  const taken = rankOf(c.r) === rankOf(c.p) - 1 && Math.abs(rf - pf) === 1;
  return between && Math.abs(kf - rf) >= 2 && !taken;
}

/** 룩이 폰 뒤(같은 세로줄, 폰보다 위 가로줄)에 있나 */
export const rpBehind = (c: Pick<RpCase, "r" | "p">) =>
  c.r[0] === c.p[0] && rankOf(c.r) > rankOf(c.p);

/** 경주를 잘못 세는 이름 붙은 셈(경주를 모르는 풀이) */
export type RpMistake = "pawn" | "no-minus-one" | "black-first" | "diagonal";

/** 틀린 셈의 이름(해설·문서·시험이 함께 쓴다) */
export const RP_MISTAKES: Readonly<Record<RpMistake, string>> = {
  pawn: "승급 칸 대신 폰까지 셈",
  "no-minus-one": "폰의 남은 수에서 1을 빼지 않음",
  "black-first": "내 차례를 빼먹고 폰이 먼저 간다고 셈",
  diagonal: "대각선을 두 걸음으로 셈",
};

/**
 * 경주 셈(내 킹이 폰보다 늦는 수, 0 이하면 늦지 않음). `mistake`를 주면 그 틀린 셈으로 센다.
 * - pawn: 내 킹 걸음을 승급 칸 대신 폰이 선 칸까지 센다
 * - no-minus-one: 폰의 남은 수를 가로줄 번호 그대로 센다(1을 빼지 않음)
 * - black-first: 백 차례인데 폰이 먼저 한 칸 간다고 보아 한 수 더 늦게 센다
 * - diagonal: 킹의 대각선 한 걸음을 가로 한 걸음 + 세로 한 걸음으로 센다
 */
export function rpLateBy(
  c: Pick<RpCase, "wk" | "p">,
  mistake?: RpMistake,
): number {
  const promo = rpPromotionSquare(c.p);
  switch (mistake) {
    case "pawn":
      return rpKingSteps(c.wk, c.p) - rpPawnMoves(c.p);
    case "no-minus-one":
      return rpKingSteps(c.wk, promo) - rankOf(c.p);
    case "black-first":
      return rpLate(c) + 1;
    case "diagonal":
      return (
        Math.abs(fileOf(c.wk) - fileOf(promo)) +
        Math.abs(rankOf(c.wk) - rankOf(promo)) -
        rpPawnMoves(c.p)
      );
    default:
      return rpLate(c);
  }
}

/**
 * 이 단원의 판정(`krkp-quiz.ts`가 다시 내보낸다). `unknown`을 주면 모르는 풀이로 판정한다(같은 셈을 거친다).
 * 자르지 못했고 흑 킹이 폰 곁이 아니거나, 내 킹이 한두 수 늦거나, 폰이 4번째 가로줄 뒤인데 늦으면 이 판정은 모른다("unsure").
 * - "cut"(자르기를 모름): 자르기 대신 「룩을 폰 뒤(같은 세로줄)에 두면 이긴다」로 본다(흑 킹이 폰 곁인데 룩이 폰 뒤면 이김으로,
 *   룩이 자른 판을 경주로만 세어 비김으로 틀림)
 * - 틀린 경주 셈(`RpMistake`, 경주를 모름): 경주를 그 셈으로 센다
 */
export function rpJudge(
  c: RpCase,
  unknown?: "cut" | RpMistake,
): "win" | "draw" | "unsure" {
  const cut = unknown === "cut" ? rpBehind(c) : rpCut(c);
  if (cut) return "win";
  if (rpKingSteps(c.bk, c.p) > 1) return "unsure";
  const late = rpLateBy(c, unknown === "cut" ? undefined : unknown);
  if (late <= 0) return "win";
  if (late >= 3 && rpPawnMoves(c.p) <= 2) return "draw";
  return "unsure";
}

const c = (
  n: number,
  wk: string,
  r: string,
  bk: string,
  p: string,
  concept: RpConcept,
  result?: "win" | "draw",
): RpCase => ({
  id: `rp-judge-${n}`,
  wk,
  r,
  bk,
  p,
  concept,
  ...(result ? { result } : {}),
});

/**
 * 문제 판(묶음 차례). 개념마다 여섯이고 개념이 섞이게 늘어놓는다.
 * - race(몇 수 늦나·빠르나): 폰 2~5번째 가로줄, 늦는 수 −3~3(한두 수 늦어 표로만 갈리는 판 포함). 틀린 셈 넷의 값이 모두
 *   정답과 달라 어느 틀린 셈으로도 틀린다. 보기는 넷이고 정답은 작은 차례로 둘째 셋·셋째 셋이라 순위 지름길이 3분의 2를 넘지 않는다
 * - cut(이기나 비기나): 이김 셋·비김 셋. 폰이 2·3번째 가로줄로 섞이고(이김 2·2·3, 비김 3·3·2), 내 킹과 폰의 거리도
 *   섞여(이김 6·7·5, 비김 6·5·4) 가로줄·거리 문턱 지름길이 3분의 2를 넘지 않는다(시험이 봄)
 */
export const RP_CASES: readonly RpCase[] = [
  c(1, "c4", "d8", "a4", "b3", "race", "win"),
  c(2, "a8", "e8", "c2", "g2", "cut"),
  c(3, "h7", "e4", "g5", "g4", "race", "draw"),
  c(4, "h3", "b8", "a4", "b3", "cut"),
  c(5, "c5", "d8", "a6", "b5", "race", "win"),
  c(6, "a8", "f6", "d2", "h2", "cut"),
  c(7, "e4", "c4", "h3", "g2", "race", "draw"),
  c(8, "f8", "b7", "a3", "b3", "cut"),
  c(9, "e5", "d8", "a5", "b4", "race", "win"),
  c(10, "h8", "e6", "g3", "c3", "cut"),
  c(11, "a2", "d8", "a6", "b5", "race", "win"),
  c(12, "a6", "e8", "d2", "e2", "cut"),
];
