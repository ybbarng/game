/*
 * 퀸 대 폰 연습과 수순(docs/26 6절 「퀸 대 폰」). 강의·연습·bench가 함께 쓴다.
 * 판은 기물 짜임과 판(`tablebase.ts`)으로 둔다. 연습 중 짜임은 셋 가운데 하나다:
 * - 킹+퀸 대 킹+폰(폰은 2번째 가로줄): 값은 `kqkp.ts` 표
 * - 킹+퀸 대 킹(폰을 잡음): 기물 셋 표. 백이 이기면 연습 성공
 * - 킹+퀸 대 킹+승급한 기물: 흑이 승급한 뒤. 승급한 판의 값은 `kqkp.ts`처럼 짧게 읽어(`PROMOTION_PLIES`) 정한다.
 *   bench가 승급한 판마다 짧게 읽은 값이 승급 뒤 표의 값과 같은지 본다. 그다음 판들은 남은 깊이만큼 읽는다
 *   (연습은 「승급하면 그 깊이 안에 기물을 잡거나 메이트한다」를 판정한다)
 * 흑은 표로 가장 오래 버티는 수를 둔다(`qpDefense`). 백이 이기지 못하게 되는 수가 있으면 그 수를 둔다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import {
  KQKP,
  KQKP_PAWN_ROW,
  kqkpValue,
  PROMOTION_PLIES,
  shallowValue,
} from "./kqkp";
import {
  type TbBoard,
  type TbMaterial,
  type TbMove,
  tbInCheck,
  tbMoves,
  tbValue,
} from "./tablebase";

/** 연습 판: 기물 짜임, 판, 흑이 승급한 뒤 지난 플라이(승급 전 0) */
export interface QpState {
  m: TbMaterial;
  s: TbBoard;
  /** 승급한 판(백 차례)부터 둔 플라이. 남은 깊이는 `PROMOTION_PLIES - since` */
  since: number;
}

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 칸 이름 */
export const qpSquareName = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

/** 시작 판(백 차례): 백 킹·퀸, 흑 킹·폰 칸 이름 */
export function qpStart(wk: string, q: string, bk: string, p: string): QpState {
  return {
    m: KQKP,
    s: { stm: "w", wk: square(wk), bk: square(bk), a: square(q), b: square(p) },
    since: 0,
  };
}

/** 판의 값(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함) */
export function qpValue(st: QpState): number {
  const { m, s } = st;
  if (!m.white) return 0;
  if (!m.black) return tbValue(m, "w", s);
  if (m.black === "P") {
    if (s.b >> 3 !== KQKP_PAWN_ROW)
      throw new Error("폰이 2번째 가로줄이 아니다");
    return kqkpValue({ stm: s.stm, wk: s.wk, bk: s.bk, q: s.a, p: s.b });
  }
  const left = PROMOTION_PLIES - st.since;
  return left > 0 ? shallowValue(m, s, left) : 0;
}

/** 수를 둔 판 */
export function qpPlay(st: QpState, mv: TbMove): QpState {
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
export const qpMoves = (st: QpState) => tbMoves(st.m, st.s);

/** 흑 킹이 체크메이트됐나(흑 차례) */
export const qpMated = (st: QpState) =>
  st.s.stm === "b" && tbMoves(st.m, st.s).length === 0 && tbInCheck(st.m, st.s);

/** 스테일메이트인가(흑 차례) */
export const qpStalemate = (st: QpState) =>
  st.s.stm === "b" &&
  tbMoves(st.m, st.s).length === 0 &&
  !tbInCheck(st.m, st.s);

/** 가운데(d4·d5·e4·e5)에서 떨어진 정도 */
const fromCenter = (at: number) =>
  Math.abs(2 * (at & 7) - 7) + Math.abs(2 * (at >> 3) - 7);

/** 흑 수의 차례 값(같은 값일 때 고르는 차례): 퀸으로 승급, 그 밖 승급, 킹 수(가운데 가까운 칸), 칸 번호 */
const tieRank = (mv: TbMove) =>
  (mv.promotion === "Q" ? 0 : mv.promotion ? 1 : 2) * 10_000 +
  fromCenter(mv.to) * 100 +
  mv.to;

/**
 * 흑이 가장 오래 버티는 수(흑 차례). 둘 수가 없으면 null.
 * 백이 이기지 못하게 되는 수가 있으면 그 수, 모두 지면 메이트까지 가장 먼 수. 같으면 `tieRank`가 작은 수(늘 같은 수)
 */
export function qpDefense(st: QpState): TbMove | null {
  let best: TbMove | null = null;
  let bestScore = -1;
  for (const mv of qpMoves(st)) {
    const v = qpValue(qpPlay(st, mv));
    const score = v === 0 ? 1000 : v;
    if (
      !best ||
      score > bestScore ||
      (score === bestScore && tieRank(mv) < tieRank(best))
    ) {
      best = mv;
      bestScore = score;
    }
  }
  return best;
}

/** 백이 메이트를 가장 빨리 하는 수(백 차례, 같으면 앞에 나온 수). 이기는 수가 없으면 null */
export function qpFastest(st: QpState): TbMove | null {
  let best: TbMove | null = null;
  let bestV = Number.POSITIVE_INFINITY;
  for (const mv of qpMoves(st)) {
    const v = qpValue(qpPlay(st, mv));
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
 * - won: 폰(또는 승급한 기물)을 잡아 킹+퀸 대 킹이 됐고 백이 이긴다
 * - stalemate: 스테일메이트(비김)
 * - lost: 흑이 퀸을 잡을 수 있다(백이 이기지 못한다)
 * - draw: 흑이 바르게 받으면 백이 이기지 못하는 판(표). 승급한 뒤에는 남은 깊이 안에 기물을 잡거나 메이트하지 못하는 수
 * - next: 그 밖(흑이 받는다)
 */
export function qpVerdict(
  st: QpState,
  mv: TbMove,
): "mate" | "won" | "stalemate" | "lost" | "draw" | "next" {
  const a = qpPlay(st, mv);
  if (qpMated(a)) return "mate";
  if (qpStalemate(a)) return "stalemate";
  if (!a.m.black) return qpValue(a) > 0 ? "won" : "draw";
  if (qpMoves(a).some((x) => x.capture && x.material.white === null))
    return qpValue(a) > 0 ? "next" : "lost";
  return qpValue(a) > 0 ? "next" : "draw";
}

/** 수순 단계: 퀸 다가가기, 흑 킹을 폰 앞에 세우기, 내 킹 다가가기, 폰 잡기(또는 메이트) */
export type QpStage = "approach" | "front" | "king" | "finish";

/** 백의 수 하나 */
export interface QpLineMove {
  from: number;
  to: number;
  stage: QpStage;
}

/** 수순: 시작 판, 백의 수와 그 뒤 흑의 수(마지막 수 뒤에는 흑 수가 없다) */
export interface QpLine {
  start: QpState;
  white: QpLineMove[];
  black: { from: number; to: number; promotion?: string }[];
}

/** 폰 앞 칸(승급 칸) */
export const qpPromotionSquare = (s: TbBoard) => s.b + 8;

/** 이 수를 이 판에서 찾는다(칸 쌍, 승급은 기물까지) */
export function qpFind(
  st: QpState,
  from: number,
  to: number,
  promotion?: string,
): TbMove | null {
  return (
    qpMoves(st).find(
      (m) =>
        m.from === from &&
        m.to === to &&
        (m.promotion ?? undefined) === (promotion ?? undefined),
    ) ?? null
  );
}

/**
 * 백 수의 단계(판에서 정함): 폰이나 승급한 기물을 잡거나 메이트하면 finish, 킹을 옮기면 king,
 * 두고 나서 흑이 받은 수가 흑 킹을 폰 앞 칸으로 옮기면 front, 그 밖(퀸 수)은 approach
 */
export function qpStageOf(
  st: QpState,
  mv: TbMove,
  reply: { to: number } | undefined,
): QpStage {
  const a = qpPlay(st, mv);
  if (qpMated(a) || (st.m.black && !a.m.black)) return "finish";
  if (mv.from === st.s.wk) return "king";
  if (st.m.black === "P" && reply && reply.to === qpPromotionSquare(st.s))
    return "front";
  return "approach";
}

/** 글로 적은 수순(「Qh4 Kd2 Qd4 …」, 백 수·흑 수 차례, 승급은 「e1=Q」)을 수순 자료로 */
export function qpParseLine(start: QpState, text: string): QpLine {
  let st = start;
  const white: QpLineMove[] = [];
  const black: QpLine["black"] = [];
  const words = text.split(" ");
  words.forEach((w, k) => {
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
    const mv = qpFind(st, from, to, promo);
    if (!mv) throw new Error(`수순에서 둘 수 없는 수: ${k + 1}번째 ${w}`);
    if (mine) {
      const next = words[k + 1];
      const replyTo = next
        ? square((next.split("=")[0] as string).slice(-2))
        : undefined;
      white.push({
        from,
        to,
        stage: qpStageOf(
          st,
          mv,
          replyTo === undefined ? undefined : { to: replyTo },
        ),
      });
    } else black.push({ from, to, ...(promo ? { promotion: promo } : {}) });
    st = qpPlay(st, mv);
  });
  return { start, white, black };
}

/** 수순에서 백 수 `played`개와 그 흑 응수를 둔 뒤의 판(백 차례) */
export function qpLineState(line: QpLine, played: number): QpState {
  let st = line.start;
  for (let i = 0; i < played; i++) {
    const w = line.white[i] as QpLineMove;
    st = qpPlay(st, qpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) break;
    st = qpPlay(st, qpFind(st, b.from, b.to, b.promotion) as TbMove);
  }
  return st;
}

const kingSteps = (a: number, b: number) =>
  Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));

/**
 * 수순 만들기(수순 자료를 처음 고를 때와 bench가 쓴다): 흑은 `qpDefense`, 백은 값이 지금보다 작아지는(메이트에 가까워지는)
 * 수 가운데 단원 단계에 맞는 수를 고른다.
 * ① 메이트하거나 폰·승급한 기물을 잡아 이기는 수 ② 흑 킹이 폰 앞 칸에 있으면 폰에 가장 가까워지는 킹 수
 * ③ 흑이 가장 오래 버티는 응수가 흑 킹을 폰 앞 칸으로 옮기는 수 ④ 가장 빠른 수.
 * 같은 단계 안에서는 값이 작은 수(같으면 앞에 나온 수). 값이 늘 줄어 끝난다
 */
export function qpPlanLine(start: QpState): QpLine {
  let st = start;
  const white: QpLineMove[] = [];
  const black: QpLine["black"] = [];
  for (let n = 0; n < 200; n++) {
    const now = qpValue(st);
    if (now === 0) throw new Error("수순 시작 판에서 백이 이기지 못한다");
    const cands = qpMoves(st)
      .map((mv) => ({ mv, v: qpValue(qpPlay(st, mv)) }))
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
        const a = qpPlay(st, c.mv);
        return qpMated(a) || (st.m.black !== null && a.m.black === null);
      }),
    );
    const front =
      st.m.black === "P" && st.s.bk === qpPromotionSquare(st.s)
        ? (() => {
            const kings = cands.filter((c) => c.mv.from === st.s.wk);
            if (kings.length === 0) return null;
            const d = Math.min(...kings.map((c) => kingSteps(c.mv.to, st.s.b)));
            return pick(kings.filter((c) => kingSteps(c.mv.to, st.s.b) === d));
          })()
        : null;
    const forcing =
      st.m.black === "P"
        ? pick(
            cands.filter((c) => {
              const a = qpPlay(st, c.mv);
              return qpDefense(a)?.to === qpPromotionSquare(st.s);
            }),
          )
        : null;
    const chosen = finishing ?? front ?? forcing ?? pick(cands);
    if (!chosen) throw new Error("이기는 수가 없다");
    const a = qpPlay(st, chosen.mv);
    const reply = qpMated(a) || !a.m.black ? null : qpDefense(a);
    white.push({
      from: chosen.mv.from,
      to: chosen.mv.to,
      stage: qpStageOf(st, chosen.mv, reply ?? undefined),
    });
    if (!reply) return { start, white, black };
    black.push({
      from: reply.from,
      to: reply.to,
      ...(reply.promotion ? { promotion: reply.promotion } : {}),
    });
    st = qpPlay(a, reply);
  }
  throw new Error("수순이 끝나지 않는다");
}

/** 수순을 글로(「Qh4 Kd2 …」, 승급은 「e1=Q」) */
export function qpLineText(line: QpLine): string {
  const words: string[] = [];
  let st = line.start;
  line.white.forEach((w, i) => {
    const piece = w.from === st.s.wk ? "K" : "Q";
    words.push(`${piece}${qpSquareName(w.to)}`);
    st = qpPlay(st, qpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) return;
    const bp = b.from === st.s.bk ? "K" : "";
    words.push(
      `${bp}${qpSquareName(b.to)}${b.promotion ? `=${b.promotion}` : ""}`,
    );
    st = qpPlay(st, qpFind(st, b.from, b.to, b.promotion) as TbMove);
  });
  return words.join(" ");
}

const sameState = (x: QpState, y: QpState) =>
  x.m.white === y.m.white &&
  x.m.black === y.m.black &&
  x.s.stm === y.s.stm &&
  x.s.wk === y.s.wk &&
  x.s.bk === y.s.bk &&
  x.s.a === y.s.a &&
  x.s.b === y.s.b;

/** 이 판이 수순 위의 판이면 다음 수(백 수 번호도), 아니면 null */
export function qpLineMove(
  line: QpLine,
  st: QpState,
): { move: QpLineMove; number: number } | null {
  for (let i = 0; i < line.white.length; i++)
    if (sameState(qpLineState(line, i), st))
      return { move: line.white[i] as QpLineMove, number: i + 1 };
  return null;
}
