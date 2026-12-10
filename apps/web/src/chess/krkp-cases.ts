/*
 * 룩 대 폰 문제 판과 판정에 쓰는 셈(docs/26 6절 「룩 대 폰」). 모두 백 차례이고, 백은 킹·룩, 흑은 킹·폰이다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다.
 * - cut(룩으로 자르기, 「어느 룩 수가 흑 킹을 자르나요?」): 고리를 두른 칸(`choices`) 넷 가운데 룩을 옮겨 흑 킹을 자르는 칸을
 *   고른다. 정답은 자르기 정의(`rpCut`)에 맞는 칸이고, 그 수를 두면 정확한 표로 백이 이기는 판만 골랐다(bench 기록이 본다).
 *   오답 칸은 이름 붙은 틀린 생각(`RP_CUT_MISTAKES`)이 고른 칸뿐이다: 흑 킹 바로 옆 세로줄, 폰 뒤, 폰 반대쪽, 체크만
 * - race(내 킹 경주, 「몇 수 늦나·빠르나」): 흑 킹이 폰 곁에 있고 룩으로 자르지 못한 판. 정답은 경주 셈(`rpLate`) 자체이고,
 *   오답은 이름 붙은 틀린 셈(`RP_MISTAKES`)에서만 나온다. 해설이 말하는 이김·비김(`result`)은 bench가 정확한 표와 견준다
 * 판정 규칙(`rpJudge`, 강의와 경주 해설이 쓴다): 자르면 이기고, 경주로 늦지 않으면 이기고, 폰이 3·2번째 가로줄에 있는데
 * 세 수 이상 늦으면 비긴다. 규칙이 표와 얼마나 맞는지(갈래별 이기는 비율)는 bench 기록 `families`에 있다.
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
  /** 자르기 문제의 고를 칸(룩을 옮길 칸, 고리를 두른다). 정답 하나와 틀린 생각마다 하나 */
  choices?: readonly string[];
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
 * 룩이 흑 킹을 폰에서 잘라 놓았나: 룩이 흑 킹과 폰 사이 세로줄에 있고, 흑 킹과 룩 사이에 빈 세로줄이 한 줄 이상 있다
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
 * 이 단원의 판정(강의 갈래, 경주 해설, bench 갈래 셈). 자르면 이기고, 흑 킹이 폰 곁이면 경주로 가린다.
 * 자르지 못했고 흑 킹이 폰 곁이 아니거나, 내 킹이 한두 수 늦거나, 폰이 4번째 가로줄 뒤인데 늦으면 이 판정은 모른다("unsure").
 * 흑 킹이 폰 곁도 아니고 자르지도 못한 판은 강의가 따로 갈래로 다룬다(`rpLooseOf`)
 */
export function rpJudge(
  c: Pick<RpCase, "wk" | "r" | "bk" | "p">,
): "win" | "draw" | "unsure" {
  if (rpCut(c)) return "win";
  if (rpKingSteps(c.bk, c.p) > 1) return "unsure";
  const late = rpLate(c);
  if (late <= 0) return "win";
  if (late >= 3 && rpPawnMoves(c.p) <= 2) return "draw";
  return "unsure";
}

/** 흑 킹이 폰 곁도 아니고 자르지도 못한 판의 칸: 흑 킹과 폰 거리(두 걸음, 세 걸음 이상)와 내 킹이 경주에서 늦는 정도 */
export interface RpLoose {
  near: "two" | "three";
  late: "none" | "one-two" | "three";
}

/**
 * 흑 킹이 폰 곁도 아니고 자르지도 못한 판이면 그 칸(강의 넷째 갈래), 아니면 null. 이 판정은 이기는지 가리지 않고, 강의가
 * 칸마다 표로 센 이기는 비율(bench 기록 `families.loose`)을 알린다
 */
export function rpLooseOf(
  c: Pick<RpCase, "wk" | "r" | "bk" | "p">,
): RpLoose | null {
  const near = rpKingSteps(c.bk, c.p);
  if (rpCut(c) || near <= 1) return null;
  const late = rpLate(c);
  return {
    near: near >= 3 ? "three" : "two",
    late: late <= 0 ? "none" : late <= 2 ? "one-two" : "three",
  };
}

/* ───────────────────────── 자르기 문제: 룩을 어디로 옮기나 ───────────────────────── */

/** 룩을 옮길 칸을 고르는 생각: 자르기(정답)와 이름 붙은 틀린 생각 넷 */
export type RpCutIdea = "cut" | "beside" | "behind" | "far" | "check";

/** 틀린 생각의 이름(해설·문서·시험이 함께 쓴다) */
export const RP_CUT_MISTAKES: Readonly<
  Record<Exclude<RpCutIdea, "cut">, string>
> = {
  beside: "흑 킹 바로 옆 세로줄",
  behind: "폰 뒤",
  far: "폰 반대쪽",
  check: "체크만",
};

/** 흑 킹에서 폰 쪽으로 가는 세로줄 방향(+1이면 h쪽) */
const towardPawn = (c: Pick<RpCase, "bk" | "p">) =>
  Math.sign(fileOf(c.p) - fileOf(c.bk));

/** 룩을 `sq`에 두면 흑 킹이 체크를 받나(룩이 떠난 칸은 비고, 내 킹·폰이 길을 막는다) */
export function rpChecks(
  c: Pick<RpCase, "wk" | "r" | "bk" | "p">,
  sq: string,
): boolean {
  const [sf, sr, kf, kr] = [fileOf(sq), rankOf(sq), fileOf(c.bk), rankOf(c.bk)];
  if (sf !== kf && sr !== kr) return false;
  const df = Math.sign(kf - sf);
  const dr = Math.sign(kr - sr);
  const blockers = [c.wk, c.p].filter((x) => x !== sq);
  for (let f = sf + df, r = sr + dr; f !== kf || r !== kr; f += df, r += dr)
    if (blockers.includes(`${String.fromCharCode(97 + f)}${r}`)) return false;
  return true;
}

/**
 * 룩을 `sq`로 옮기는 수가 어느 생각에 맞나(맞는 것 모두). 문제의 고를 칸은 저마다 하나에만 맞는다(시험이 본다).
 * - cut: 자르기 정의(`rpCut`)
 * - beside(흑 킹 바로 옆 세로줄): 흑 킹 세로줄 바로 옆, 폰 쪽 세로줄. 흑 킹과 룩 사이에 빈 세로줄이 없다
 * - behind(폰 뒤): 폰과 같은 세로줄의 폰이 지나온 쪽(`rpBehind`)
 * - far(폰 반대쪽): 폰 세로줄 너머, 흑 킹 반대편 세로줄
 * - check(체크만): 흑 킹을 체크하지만 자르지 못하는 칸
 */
export function rpCutIdeas(
  c: Pick<RpCase, "wk" | "r" | "bk" | "p">,
  sq: string,
): RpCutIdea[] {
  const at = { ...c, r: sq };
  const dir = towardPawn(c);
  const off = (fileOf(sq) - fileOf(c.bk)) * dir;
  const out: RpCutIdea[] = [];
  const cut = rpCut(at);
  if (cut) out.push("cut");
  if (off === 1) out.push("beside");
  if (rpBehind(at)) out.push("behind");
  if ((fileOf(sq) - fileOf(c.p)) * dir > 0) out.push("far");
  if (!cut && rpChecks(c, sq)) out.push("check");
  return out;
}

/**
 * 자르기 문제를 그 생각으로 푼 칸(고를 칸 가운데 그 생각에 맞는 칸이 하나면 그 칸, 아니면 null).
 * 경주를 틀린 셈으로 세는 풀이(`RpMistake`, 경주만 모름)는 자르기를 알아 정답 칸을 고른다
 */
export function rpCutPick(
  c: RpCase,
  idea: RpCutIdea | RpMistake = "cut",
): string | null {
  const want: RpCutIdea = idea in RP_MISTAKES ? "cut" : (idea as RpCutIdea);
  const hits = (c.choices ?? []).filter((sq) =>
    rpCutIdeas(c, sq).includes(want),
  );
  return hits.length === 1 ? (hits[0] as string) : null;
}

/** 자르기 문제의 정답 칸 */
export const rpCutAnswer = (c: RpCase) => rpCutPick(c);

/** 경주 문제 */
const race = (
  n: number,
  wk: string,
  r: string,
  bk: string,
  p: string,
  result: "win" | "draw",
): RpCase => ({ id: `rp-judge-${n}`, wk, r, bk, p, concept: "race", result });

/** 자르기 문제(고를 칸은 세로줄 차례로 적는다) */
const cut = (
  n: number,
  wk: string,
  r: string,
  bk: string,
  p: string,
  choices: readonly string[],
): RpCase => ({
  id: `rp-judge-${n}`,
  wk,
  r,
  bk,
  p,
  concept: "cut",
  choices: [...choices].sort(),
});

/**
 * 문제 판(묶음 차례). 개념마다 여섯이고 개념이 섞이게 늘어놓는다.
 * - race(몇 수 늦나·빠르나): 폰 2~5번째 가로줄, 늦는 수 −3~3(한두 수 늦어 표로만 갈리는 판 포함). 틀린 셈 넷의 값이 모두
 *   정답과 달라 어느 틀린 셈으로도 틀린다. 보기는 넷이고 정답은 작은 차례로 둘째 셋·셋째 셋이라 순위 지름길이 3분의 2를 넘지 않는다
 * - cut(어느 룩 수가 자르나): 고를 칸은 자르는 칸 하나와 「흑 킹 바로 옆 세로줄」·「폰 뒤」, 그리고 「폰 반대쪽」(2·6·10)이나
 *   「체크만」(4·8·12) 하나. 흑 킹은 폰의 왼쪽·오른쪽으로, 룩 처음 자리는 흑 킹 쪽(2·8)·폰 쪽(나머지)으로 섞었다.
 *   체크는 흑 킹 세로줄로 내려 보는 것(4·12)과 흑 킹 가로줄로 옆에서 보는 것(8)이다. 내 킹은 폰에서 세 걸음 이상 떨어져
 *   경주로는 늦는다(자르기가 필요한 판). 지름길(보기 차례·룩 이동 거리·겉모습)은 시험이 본다(`krkp-cut-suite.ts`)
 */
export const RP_CASES: readonly RpCase[] = [
  race(1, "c4", "d8", "a4", "b3", "win"),
  cut(2, "e2", "h8", "g4", "b3", ["d8", "f8", "b8", "a8"]),
  race(3, "h7", "e4", "g5", "g4", "draw"),
  cut(4, "f8", "b7", "h5", "d4", ["f7", "g7", "d7", "h7"]),
  race(5, "c5", "d8", "a6", "b5", "win"),
  cut(6, "a3", "h6", "a5", "f4", ["d6", "b6", "f6", "g6"]),
  race(7, "e4", "c4", "h3", "g2", "draw"),
  cut(8, "c2", "a7", "c4", "g4", ["f7", "d7", "g7", "a4"]),
  race(9, "e5", "d8", "a5", "b4", "win"),
  cut(10, "a1", "h8", "a4", "f5", ["d8", "b8", "f8", "g8"]),
  race(11, "a2", "d8", "a6", "b5", "win"),
  cut(12, "h1", "b8", "g3", "c3", ["d8", "f8", "c8", "g8"]),
];
