/*
 * 룩 대 폰 연습과 수순(docs/26 6절 「룩 대 폰」). 강의·연습·bench가 함께 쓴다. 짜임은 셋 가운데 하나다:
 * - 킹+룩 대 킹+폰: 값은 `krkp.ts` 연습 표(폰 세로줄 하나)
 * - 킹+룩 대 킹(폰을 잡음): 기물 셋 표. 백이 이기면 연습 성공
 * - 킹+룩 대 킹+승급한 기물: 퀸 대 폰과 같은 연습 규칙(승급하면 백이 다음 수에 그 기물을 잡거나 메이트한다)으로 짧게 읽는다
 * 흑은 표로 가장 오래 버티는 수를 둔다(`rpDefense`). 백이 이기지 못하게 되는 수가 있으면 그 수를 둔다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import { PROMOTION_PLIES, shallowValue } from "./kqkp";
import { KRKP, krkpValue } from "./krkp";
import {
  type TbBoard,
  type TbMaterial,
  type TbMove,
  tbHits,
  tbInCheck,
  tbMoves,
  tbValue,
} from "./tablebase";

/** 연습 판: 기물 짜임, 판, 흑이 승급한 뒤 지난 플라이(승급 전 0) */
export interface RpState {
  m: TbMaterial;
  s: TbBoard;
  since: number;
}

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 칸 이름 */
export const rpSquareName = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

/** 시작 판(백 차례): 백 킹·룩, 흑 킹·폰 칸 이름 */
export function rpStart(wk: string, r: string, bk: string, p: string): RpState {
  return {
    m: KRKP,
    s: { stm: "w", wk: square(wk), bk: square(bk), a: square(r), b: square(p) },
    since: 0,
  };
}

/** 판의 값(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함) */
export function rpValue(st: RpState): number {
  const { m, s } = st;
  if (!m.white) return 0;
  if (!m.black) return tbValue(m, "w", s);
  if (m.black === "P") {
    const v = krkpValue(s);
    if (v < 0) throw new Error("폰이 표 범위 밖이다");
    return v;
  }
  const left = PROMOTION_PLIES - st.since;
  return left > 0 ? shallowValue(m, s, left) : 0;
}

/** 수를 둔 판 */
export function rpPlay(st: RpState, mv: TbMove): RpState {
  const promoted =
    st.m.black === "P" &&
    mv.material.black !== "P" &&
    mv.material.black !== null;
  return {
    m: mv.material,
    s: mv.after,
    since: promoted ? 0 : st.m.black && st.m.black !== "P" ? st.since + 1 : 0,
  };
}

/** 차례인 편이 둘 수 있는 수 */
export const rpMoves = (st: RpState) => tbMoves(st.m, st.s);

/** 흑 킹이 체크메이트됐나(흑 차례) */
export const rpMated = (st: RpState) =>
  st.s.stm === "b" && tbMoves(st.m, st.s).length === 0 && tbInCheck(st.m, st.s);

/** 스테일메이트인가(흑 차례) */
export const rpStalemate = (st: RpState) =>
  st.s.stm === "b" &&
  tbMoves(st.m, st.s).length === 0 &&
  !tbInCheck(st.m, st.s);

/** 가운데(d4·d5·e4·e5)에서 떨어진 정도 */
const fromCenter = (at: number) =>
  Math.abs(2 * (at & 7) - 7) + Math.abs(2 * (at >> 3) - 7);

/** 흑 수의 차례 값(같은 값일 때 고르는 차례): 퀸으로 승급, 그 밖 승급, 폰 수, 킹 수(가운데 가까운 칸), 칸 번호 */
const tieRank = (st: RpState, mv: TbMove) =>
  (mv.promotion === "Q" ? 0 : mv.promotion ? 1 : mv.from === st.s.b ? 2 : 3) *
    10_000 +
  fromCenter(mv.to) * 100 +
  mv.to;

/**
 * 흑이 가장 오래 버티는 수(흑 차례). 둘 수가 없으면 null.
 * 백이 이기지 못하게 되는 수가 있으면 그 수, 모두 지면 메이트까지 가장 먼 수. 같으면 `tieRank`가 작은 수(늘 같은 수)
 */
export function rpDefense(st: RpState): TbMove | null {
  let best: TbMove | null = null;
  let bestScore = -1;
  for (const mv of rpMoves(st)) {
    const v = rpValue(rpPlay(st, mv));
    const score = v === 0 ? 1000 : v;
    if (
      !best ||
      score > bestScore ||
      (score === bestScore && tieRank(st, mv) < tieRank(st, best))
    ) {
      best = mv;
      bestScore = score;
    }
  }
  return best;
}

/** 백이 메이트를 가장 빨리 하는 수(백 차례, 같으면 앞에 나온 수). 이기는 수가 없으면 null */
export function rpFastest(st: RpState): TbMove | null {
  let best: TbMove | null = null;
  let bestV = Number.POSITIVE_INFINITY;
  for (const mv of rpMoves(st)) {
    const v = rpValue(rpPlay(st, mv));
    if (v > 0 && v < bestV) {
      best = mv;
      bestV = v;
    }
  }
  return best;
}

/**
 * 연습 판정(내 수를 둔 뒤).
 * - mate: 체크메이트
 * - won: 폰(또는 승급한 기물)을 잡아 킹+룩 대 킹이 됐고 백이 이긴다
 * - stalemate: 스테일메이트(비김)
 * - lost: 흑이 룩을 잡을 수 있다(백이 이기지 못한다)
 * - draw: 흑이 바르게 받으면 백이 이기지 못하는 판(표). 승급한 뒤에는 다음 수에 기물을 잡거나 메이트하지 못하는 수
 * - next: 그 밖(흑이 받는다)
 */
export function rpVerdict(
  st: RpState,
  mv: TbMove,
): "mate" | "won" | "stalemate" | "lost" | "draw" | "next" {
  const a = rpPlay(st, mv);
  if (rpMated(a)) return "mate";
  if (rpStalemate(a)) return "stalemate";
  if (!a.m.black) return rpValue(a) > 0 ? "won" : "draw";
  if (rpMoves(a).some((x) => x.capture && x.material.white === null))
    return rpValue(a) > 0 ? "next" : "lost";
  return rpValue(a) > 0 ? "next" : "draw";
}

/** 수순 단계: 룩으로 흑 킹 자르기·막기(rook), 내 킹 다가가기(king), 폰 잡기(finish) */
export type RpStage = "rook" | "king" | "finish";

/** 백의 수 하나 */
export interface RpLineMove {
  from: number;
  to: number;
  stage: RpStage;
}

/** 수순: 시작 판, 백의 수와 그 뒤 흑의 수(마지막 수 뒤에는 흑 수가 없다) */
export interface RpLine {
  start: RpState;
  white: RpLineMove[];
  black: { from: number; to: number; promotion?: string }[];
}

/** 이 수를 이 판에서 찾는다(칸 쌍, 승급은 기물까지) */
export function rpFind(
  st: RpState,
  from: number,
  to: number,
  promotion?: string,
): TbMove | null {
  return (
    rpMoves(st).find(
      (m) =>
        m.from === from &&
        m.to === to &&
        (m.promotion ?? undefined) === (promotion ?? undefined),
    ) ?? null
  );
}

/** 백 수의 단계(판에서 정함): 폰이나 승급한 기물을 잡거나 메이트하면 finish, 킹을 옮기면 king, 룩을 옮기면 rook */
export function rpStageOf(st: RpState, mv: TbMove): RpStage {
  const a = rpPlay(st, mv);
  if (rpMated(a) || (st.m.black && !a.m.black)) return "finish";
  return mv.from === st.s.wk ? "king" : "rook";
}

/**
 * 룩이 흑 킹을 폰에서 잘라 놓았나: 룩이 흑 킹과 폰 사이 세로줄에 있고, 흑 킹이 룩 세로줄에서 두 줄 넘게 떨어져 있다
 * (흑 킹이 룩 세로줄 바로 옆이면 룩을 노리거나 내 킹 길을 막아 자르기가 풀리기 쉽다). 가로줄로 자르는 꼴은 이 단원에서 다루지 않는다.
 * 이렇게 자른 판이 표에서 거의 모두 이긴다는 것은 bench 기록(`apps/web` `krkp-checked.json` `families`)에 있다
 */
export function rpCutOff(s: TbBoard): boolean {
  if (s.a < 0 || s.b < 0) return false;
  const rf = s.a & 7;
  const kf = s.bk & 7;
  const pf = s.b & 7;
  const between = (kf < rf && rf < pf) || (pf < rf && rf < kf);
  // 폰이 바로 잡을 수 있는 룩은 자른 것으로 치지 않는다
  const taken = s.a >> 3 === (s.b >> 3) + 1 && Math.abs(rf - pf) === 1;
  return between && Math.abs(kf - rf) >= 2 && !taken;
}

/** 룩이 이 칸을 노리나(다른 기물이 길을 막는지 본다) */
export const rpRookHits = (s: TbBoard, to: number) =>
  tbHits("R", s.a, to, s.wk, s.bk, s.b);

/** 글로 적은 수순(「Rd4 Kd2 …」, 백 수·흑 수 차례, 승급은 「e1=Q」)을 수순 자료로 */
export function rpParseLine(start: RpState, text: string): RpLine {
  let st = start;
  const white: RpLineMove[] = [];
  const black: RpLine["black"] = [];
  text.split(" ").forEach((w, k) => {
    const [body, promo] = w.split("=");
    const to = square((body as string).slice(-2));
    const piece = (body as string).length > 2 ? (body as string)[0] : "P";
    const mine = k % 2 === 0;
    const from = mine
      ? piece === "K"
        ? st.s.wk
        : st.s.a
      : piece === "K"
        ? st.s.bk
        : st.s.b;
    const mv = rpFind(st, from, to, promo);
    if (!mv) throw new Error(`수순에서 둘 수 없는 수: ${k + 1}번째 ${w}`);
    if (mine) white.push({ from, to, stage: rpStageOf(st, mv) });
    else black.push({ from, to, ...(promo ? { promotion: promo } : {}) });
    st = rpPlay(st, mv);
  });
  return { start, white, black };
}

/** 수순에서 백 수 `played`개와 그 흑 응수를 둔 뒤의 판(백 차례) */
export function rpLineState(line: RpLine, played: number): RpState {
  let st = line.start;
  for (let i = 0; i < played; i++) {
    const w = line.white[i] as RpLineMove;
    st = rpPlay(st, rpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) break;
    st = rpPlay(st, rpFind(st, b.from, b.to, b.promotion) as TbMove);
  }
  return st;
}

/**
 * 수순 만들기(수순 자료를 처음 고를 때와 bench가 쓴다): 흑은 `rpDefense`, 백은 메이트하거나 폰·승급한 기물을 잡아 이기는 수가
 * 있으면 그 수, 없으면 값이 가장 작아지는 수(같으면 앞에 나온 수, 킹 수가 룩 수보다 먼저 나온다). 값이 늘 줄어 끝난다
 */
export function rpPlanLine(start: RpState): RpLine {
  let st = start;
  const white: RpLineMove[] = [];
  const black: RpLine["black"] = [];
  for (let n = 0; n < 200; n++) {
    const now = rpValue(st);
    if (now === 0) throw new Error("수순 시작 판에서 백이 이기지 못한다");
    const cands = rpMoves(st)
      .map((mv) => ({ mv, v: rpValue(rpPlay(st, mv)) }))
      .filter((c) => c.v > 0 && c.v < now);
    const pick = (cs: typeof cands) =>
      cs.length === 0
        ? null
        : cs.reduce(
            (x, y) => (y.v < x.v ? y : x),
            cs[0] as (typeof cs)[number],
          );
    const finishing = pick(
      cands.filter((c) => {
        const a = rpPlay(st, c.mv);
        return rpMated(a) || (st.m.black !== null && a.m.black === null);
      }),
    );
    const chosen = finishing ?? pick(cands);
    if (!chosen) throw new Error("이기는 수가 없다");
    const a = rpPlay(st, chosen.mv);
    white.push({
      from: chosen.mv.from,
      to: chosen.mv.to,
      stage: rpStageOf(st, chosen.mv),
    });
    if (rpMated(a) || !a.m.black) return { start, white, black };
    const reply = rpDefense(a);
    if (!reply) return { start, white, black };
    black.push({
      from: reply.from,
      to: reply.to,
      ...(reply.promotion ? { promotion: reply.promotion } : {}),
    });
    st = rpPlay(a, reply);
  }
  throw new Error("수순이 끝나지 않는다");
}

/** 수순을 글로(「Rd4 Kd2 …」, 승급은 「e1=Q」) */
export function rpLineText(line: RpLine): string {
  const words: string[] = [];
  let st = line.start;
  line.white.forEach((w, i) => {
    const piece = w.from === st.s.wk ? "K" : "R";
    words.push(`${piece}${rpSquareName(w.to)}`);
    st = rpPlay(st, rpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) return;
    const bp = b.from === st.s.bk ? "K" : "";
    words.push(
      `${bp}${rpSquareName(b.to)}${b.promotion ? `=${b.promotion}` : ""}`,
    );
    st = rpPlay(st, rpFind(st, b.from, b.to, b.promotion) as TbMove);
  });
  return words.join(" ");
}

const sameState = (x: RpState, y: RpState) =>
  x.m.white === y.m.white &&
  x.m.black === y.m.black &&
  x.s.stm === y.s.stm &&
  x.s.wk === y.s.wk &&
  x.s.bk === y.s.bk &&
  x.s.a === y.s.a &&
  x.s.b === y.s.b;

/** 이 판이 수순 위의 판이면 다음 수(백 수 번호도), 아니면 null */
export function rpLineMove(
  line: RpLine,
  st: RpState,
): { move: RpLineMove; number: number } | null {
  for (let i = 0; i < line.white.length; i++)
    if (sameState(rpLineState(line, i), st))
      return { move: line.white[i] as RpLineMove, number: i + 1 };
  return null;
}
