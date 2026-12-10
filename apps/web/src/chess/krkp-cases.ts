/*
 * 룩 대 폰 문제 판과 판정에 쓰는 셈(docs/26 6절 「룩 대 폰」). 모두 백 차례이고, 백은 킹·룩, 흑은 킹·폰이다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다. 정답(백이 이기나 비기나)은 bench가 정확한 표로 센 값이고
 * (`krkp-checked.json`), 단위 시험이 이 단원의 판정(`rpJudge`)과 같은지 본다.
 * - cut(룩으로 자르기): 룩이 흑 킹과 폰 사이 세로줄에 서고 흑 킹이 룩 세로줄에서 두 줄 넘게 떨어져 있으면 이긴다.
 *   비김 문제는 흑 킹이 폰 곁에 있고 룩이 폰 뒤(같은 세로줄)에 있는 판이다
 * - race(내 킹 경주): 흑 킹이 폰 곁에 있고 룩으로 자르지 못한 판. 내 킹이 승급 칸까지 가는 걸음이 폰이 승급할 때까지 남은
 *   수보다 많지 않으면 이기고, 폰이 3·2번째 가로줄에 있는데 세 수 넘게(세 수 포함) 늦으면 비긴다
 * 두 규칙이 표와 얼마나 맞는지(가족별 이기는 비율)는 bench 기록 `families`에 있다.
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

/**
 * 이 단원의 판정(`krkp-quiz.ts`가 다시 내보낸다). `unknown`을 주면 그 개념 하나를 모르는 풀이로 판정한다(같은 셈을 거친다).
 * 자르지 못했고 흑 킹이 폰 곁이 아니거나, 내 킹이 한두 수 늦거나, 폰이 4번째 가로줄 뒤인데 늦으면 이 판정은 모른다("unsure").
 * - cut을 모름: 자르기 대신 「룩을 폰 뒤(같은 세로줄)에 두면 이긴다」로 본다(흑 킹이 폰 곁인데 룩이 폰 뒤면 이김으로,
 *   룩이 자른 판을 경주로만 세어 비김으로 틀림)
 * - race를 모름: 경주 대신 「내 킹이 폰에서 세 걸음 안이면 이긴다」로 본다(폰에서 네 걸음이지만 승급 칸에 늦지 않은 킹을
 *   비김으로, 폰에서 세 걸음이지만 승급 칸에 세 수 늦은 킹을 이김으로 틀림)
 */
export function rpJudge(
  c: RpCase,
  unknown?: RpConcept,
): "win" | "draw" | "unsure" {
  const cut = unknown === "cut" ? rpBehind(c) : rpCut(c);
  if (cut) return "win";
  if (unknown === "race") return rpKingSteps(c.wk, c.p) <= 3 ? "win" : "draw";
  if (rpKingSteps(c.bk, c.p) > 1) return "unsure";
  const late = rpLate(c);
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
): RpCase => ({ id: `rp-judge-${n}`, wk, r, bk, p, concept });

/**
 * 문제 판(묶음 차례). 개념마다 여섯이고 이김 셋·비김 셋이다. 개념이 섞이게 늘어놓는다.
 * - race: 이김은 폰이 5번째 가로줄이고 내 킹이 폰에서 네 걸음이지만 승급 칸에는 늦지 않는 판, 비김은 폰이 3·2번째 가로줄이고
 *   내 킹이 폰에서 세 걸음이지만 승급 칸에 세 수 늦는 판
 * - cut: 이김은 내 킹이 다섯·여섯 걸음 멀어도 룩이 자른 판, 비김은 룩이 폰 뒤에 있지만 흑 킹이 폰 곁인 판(내 킹은 네 걸음 넘게 멂)
 * 그래서 내 킹과 폰의 킹 걸음 거리 문턱(가까우면 이김)으로는 어느 개념 묶음도 3분의 2 넘게 맞히지 못한다(시험이 봄)
 */
export const RP_CASES: readonly RpCase[] = [
  c(1, "e1", "a7", "c6", "c5", "race"),
  c(2, "h2", "c7", "e3", "b4", "cut"),
  c(3, "d6", "e8", "d3", "c3", "race"),
  c(4, "h7", "d6", "e4", "d3", "cut"),
  c(5, "h1", "f1", "e4", "d5", "race"),
  c(6, "a7", "e4", "b3", "f4", "cut"),
  c(7, "e5", "a1", "f3", "e2", "race"),
  c(8, "a1", "f6", "g2", "f3", "cut"),
  c(9, "b2", "c7", "f4", "f5", "race"),
  c(10, "a4", "e1", "a2", "g3", "cut"),
  c(11, "g6", "c1", "g4", "g3", "race"),
  c(12, "b8", "c4", "b1", "c2", "cut"),
];
