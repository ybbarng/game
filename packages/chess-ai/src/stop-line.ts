/*
 * 흑 폰을 기물 하나로 막는 연습(퀸 대 폰 `kqkp-line.ts`, 룩 대 폰 `krkp-line.ts`)이 함께 쓰는 판정·수순 틀.
 * 짜임은 셋 가운데 하나다:
 * - 킹+기물 대 킹+폰: 값은 단원마다 다른 연습 표(`pawnValue`)
 * - 킹+기물 대 킹(폰이나 승급한 기물을 잡음): 기물 셋 표. 백이 이기면 연습 성공
 * - 킹+기물 대 킹+승급한 기물: 연습 규칙 「흑이 승급하면 백은 다음 수에 그 기물을 잡거나 메이트한다」로 짧게 읽는다
 *   (`shallowValue`, `PROMOTION_PLIES`)
 * 흑은 표로 가장 오래 버티는 수를 둔다(`defense`). 백이 이기지 못하게 되는 수가 있으면 그 수를 둔다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import {
  type TbBoard,
  type TbMaterial,
  type TbMove,
  tbInCheck,
  tbMoves,
  tbValue,
} from "./tablebase";

/** 승급한 판(백 차례)을 읽는 깊이(플라이): 연습 규칙 「흑이 승급하면 백은 바로 다음 수에 그 기물을 잡거나 메이트한다」대로 백의 한 수 */
export const PROMOTION_PLIES = 1;

/**
 * 짧게 읽은 값: 이 판(짜임 m)에서 `plies` 플라이 안에 메이트하거나 기물이 잡혀 기물 셋 판이 되는 길만 본다.
 * 기물 셋 판은 그 표의 값(정확). 백이 이기면 플라이 + 1, 그 안에 정해지지 않으면 0.
 * 퀸 대 폰·룩 대 폰의 연습 표(`kqkp.ts`·`krkp.ts`)와 연습 판정(`stopKit`)이 함께 쓴다
 */
export function shallowValue(m: TbMaterial, s: TbBoard, plies: number): number {
  // 깊이를 다 쓴 판은 흑이 메이트됐는지만 본다(체크가 아니면 수를 만들지 않는다)
  if (plies <= 0)
    return s.stm === "b" && tbInCheck(m, s) && tbMoves(m, s).length === 0
      ? 1
      : 0;
  const moves = tbMoves(m, s);
  if (moves.length === 0) return s.stm === "b" && tbInCheck(m, s) ? 1 : 0;
  if (s.stm === "w") {
    let best = 0;
    for (const mv of moves) {
      const v =
        mv.material === m
          ? shallowValue(m, mv.after, plies - 1)
          : tbValue(mv.material, "w", mv.after);
      if (v > 0 && (best === 0 || v + 1 < best)) best = v + 1;
    }
    return best;
  }
  let worst = 0;
  for (const mv of moves) {
    const v =
      mv.material === m
        ? shallowValue(m, mv.after, plies - 1)
        : tbValue(mv.material, "w", mv.after);
    if (v === 0) return 0;
    if (v > worst) worst = v;
  }
  return worst + 1;
}

/** 연습 판: 기물 짜임, 판, 흑이 승급한 뒤 지난 플라이(승급 전 0) */
export interface StopState {
  m: TbMaterial;
  s: TbBoard;
  since: number;
}

/** 백의 수 하나와 그 단계 */
export interface StopLineMove<S extends string> {
  from: number;
  to: number;
  stage: S;
}

/** 수순: 시작 판, 백의 수와 그 뒤 흑의 수(마지막 수 뒤에는 흑 수가 없다) */
export interface StopLine<S extends string> {
  start: StopState;
  white: StopLineMove<S>[];
  black: { from: number; to: number; promotion?: string }[];
}

/** 연습 판정(내 수를 둔 뒤): `stopKit`의 `verdict` 머리 주석 */
export type StopVerdict =
  | "mate"
  | "won"
  | "stalemate"
  | "lost"
  | "draw"
  | "next";

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 칸 이름 */
export const stopSquareName = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

/** 가운데(d4·d5·e4·e5)에서 떨어진 정도 */
const fromCenter = (at: number) =>
  Math.abs(2 * (at & 7) - 7) + Math.abs(2 * (at >> 3) - 7);

/** 후보 수와 그 수를 둔 판의 값 */
export interface StopCandidate {
  mv: TbMove;
  v: number;
}

/** 단원마다 다른 것: 처음 짜임, 백 기물 글자, 폰이 있는 판의 값, 수의 단계, 수순 만들기에서 먼저 고를 수 */
export interface StopConfig<S extends string> {
  material: TbMaterial;
  letter: "Q" | "R";
  /** 흑 폰이 있는 판의 값(플라이 + 1, 0이면 백이 이기지 못함). 표 범위 밖이면 던진다 */
  pawnValue: (s: TbBoard) => number;
  /** 백 수의 단계. `reply`는 그 수에 흑이 받은 수(수순 글이나 수순 만들기가 안다) */
  stageOf: (
    kit: StopKit<S>,
    st: StopState,
    mv: TbMove,
    reply: { to: number } | undefined,
  ) => S;
  /**
   * 수순 만들기에서 잡기·메이트 다음으로 먼저 고를 수(없으면 메이트가 가장 빠른 수). `cands`는 메이트에 가까워지는 수,
   * `wins`는 이기는 수 모두다(메이트가 가까워지지 않아도 강의의 셈이 줄어드는 수를 고를 때 쓴다. 그런 수는 셈이 줄어드는 것으로
   * 끝이 보장되어야 한다)
   */
  prefer?: (
    kit: StopKit<S>,
    st: StopState,
    cands: StopCandidate[],
    pick: (cs: StopCandidate[]) => StopCandidate | null,
    wins: StopCandidate[],
  ) => StopCandidate | null;
}

export type StopKit<S extends string> = ReturnType<typeof stopKit<S>>;

/** 단원 하나의 판정·수순 함수들 */
export function stopKit<S extends string>(cfg: StopConfig<S>) {
  const start = (wk: string, a: string, bk: string, p: string): StopState => ({
    m: cfg.material,
    s: { stm: "w", wk: square(wk), bk: square(bk), a: square(a), b: square(p) },
    since: 0,
  });

  /** 판의 값(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함) */
  const value = (st: StopState): number => {
    const { m, s } = st;
    if (!m.white) return 0;
    if (!m.black) return tbValue(m, "w", s);
    if (m.black === "P") return cfg.pawnValue(s);
    const left = PROMOTION_PLIES - st.since;
    return left > 0 ? shallowValue(m, s, left) : 0;
  };

  /** 수를 둔 판 */
  const play = (st: StopState, mv: TbMove): StopState => {
    const promoted =
      st.m.black === "P" &&
      mv.material.black !== "P" &&
      mv.material.black !== null;
    return {
      m: mv.material,
      s: mv.after,
      since: promoted ? 0 : st.m.black && st.m.black !== "P" ? st.since + 1 : 0,
    };
  };

  const moves = (st: StopState) => tbMoves(st.m, st.s);
  const mated = (st: StopState) =>
    st.s.stm === "b" &&
    tbMoves(st.m, st.s).length === 0 &&
    tbInCheck(st.m, st.s);
  const stalemate = (st: StopState) =>
    st.s.stm === "b" &&
    tbMoves(st.m, st.s).length === 0 &&
    !tbInCheck(st.m, st.s);

  /** 흑 수의 차례 값(같은 값일 때 고르는 차례): 퀸으로 승급, 그 밖 승급, 폰 수, 킹 수(가운데 가까운 칸), 칸 번호 */
  const tieRank = (st: StopState, mv: TbMove) =>
    (mv.promotion === "Q" ? 0 : mv.promotion ? 1 : mv.from === st.s.b ? 2 : 3) *
      10_000 +
    fromCenter(mv.to) * 100 +
    mv.to;

  /** 흑이 가장 오래 버티는 수(흑 차례). 백이 이기지 못하게 되는 수가 있으면 그 수, 같으면 `tieRank`가 작은 수 */
  const defense = (st: StopState): TbMove | null => {
    let best: TbMove | null = null;
    let bestScore = -1;
    for (const mv of moves(st)) {
      const v = value(play(st, mv));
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
  };

  /** 백이 메이트를 가장 빨리 하는 수(백 차례, 같으면 앞에 나온 수). 이기는 수가 없으면 null */
  const fastest = (st: StopState): TbMove | null => {
    let best: TbMove | null = null;
    let bestV = Number.POSITIVE_INFINITY;
    for (const mv of moves(st)) {
      const v = value(play(st, mv));
      if (v > 0 && v < bestV) {
        best = mv;
        bestV = v;
      }
    }
    return best;
  };

  /**
   * 연습 판정(내 수를 둔 뒤).
   * - mate: 체크메이트 · won: 폰(또는 승급한 기물)을 잡아 기물 셋 판이 됐고 백이 이긴다 · stalemate: 스테일메이트
   * - lost: 흑이 내 기물을 잡을 수 있다(잡을 수 있으면 백은 이기지 못한다)
   * - draw: 흑이 바르게 받으면 백이 이기지 못하는 판(표). 승급한 뒤에는 다음 수에 기물을 잡거나 메이트하지 못하는 수
   * - next: 그 밖(흑이 받는다)
   */
  const verdict = (st: StopState, mv: TbMove): StopVerdict => {
    const a = play(st, mv);
    if (mated(a)) return "mate";
    if (stalemate(a)) return "stalemate";
    if (!a.m.black) return value(a) > 0 ? "won" : "draw";
    if (moves(a).some((x) => x.capture && x.material.white === null))
      return "lost";
    return value(a) > 0 ? "next" : "draw";
  };

  /** 이 수를 이 판에서 찾는다(칸 쌍, 승급은 기물까지) */
  const find = (
    st: StopState,
    from: number,
    to: number,
    promotion?: string,
  ): TbMove | null =>
    moves(st).find(
      (m) =>
        m.from === from &&
        m.to === to &&
        (m.promotion ?? undefined) === (promotion ?? undefined),
    ) ?? null;

  const kit = {
    start,
    value,
    play,
    moves,
    mated,
    stalemate,
    defense,
    fastest,
    verdict,
    find,
    /** 폰 앞 칸(승급 칸 쪽 한 칸) */
    promotionSquare: (s: TbBoard) => s.b + 8,
    /** 백 수의 단계(단원 설정) */
    stageOf: (st: StopState, mv: TbMove, reply?: { to: number }) =>
      cfg.stageOf(kit as StopKit<S>, st, mv, reply),
    /** 글로 적은 수순(「Qh4 Kd2 …」, 백 수·흑 수 차례, 승급은 「e1=Q」)을 수순 자료로 */
    parseLine(st0: StopState, text: string): StopLine<S> {
      let st = st0;
      const white: StopLineMove<S>[] = [];
      const black: StopLine<S>["black"] = [];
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
        const mv = find(st, from, to, promo);
        if (!mv) throw new Error(`수순에서 둘 수 없는 수: ${k + 1}번째 ${w}`);
        if (mine) {
          const next = words[k + 1];
          const replyTo = next
            ? square((next.split("=")[0] as string).slice(-2))
            : undefined;
          white.push({
            from,
            to,
            stage: kit.stageOf(
              st,
              mv,
              replyTo === undefined ? undefined : { to: replyTo },
            ),
          });
        } else black.push({ from, to, ...(promo ? { promotion: promo } : {}) });
        st = play(st, mv);
      });
      return { start: st0, white, black };
    },
    /** 수순에서 백 수 `played`개와 그 흑 응수를 둔 뒤의 판(백 차례) */
    lineState(line: StopLine<S>, played: number): StopState {
      let st = line.start;
      for (let i = 0; i < played; i++) {
        const w = line.white[i] as StopLineMove<S>;
        st = play(st, find(st, w.from, w.to) as TbMove);
        const b = line.black[i];
        if (!b) break;
        st = play(st, find(st, b.from, b.to, b.promotion) as TbMove);
      }
      return st;
    },
    /**
     * 수순 만들기(수순 자료를 처음 고를 때와 bench가 쓴다): 흑은 `defense`. 백은 ① 메이트하거나 폰·승급한 기물을 잡아 이기는 수
     * (메이트까지 더 멀어져도 잡는다, 잡을 수 있는 폰을 두고 돌아가는 기동을 가르치지 않게) ② 단원 설정의 먼저 고를 수
     * ③ 메이트에 가까워지는 수 가운데 가장 빠른 수. 같은 단계 안에서는 값이 작은 수(같으면 앞에 나온 수)
     */
    planLine(st0: StopState): StopLine<S> {
      let st = st0;
      const white: StopLineMove<S>[] = [];
      const black: StopLine<S>["black"] = [];
      const pick = (cs: StopCandidate[]) =>
        cs.length === 0
          ? null
          : cs.reduce((x, y) => (y.v < x.v ? y : x), cs[0] as StopCandidate);
      for (let n = 0; n < 200; n++) {
        const now = value(st);
        if (now === 0) throw new Error("수순 시작 판에서 백이 이기지 못한다");
        const all = moves(st)
          .map((mv) => ({ mv, v: value(play(st, mv)) }))
          .filter((c) => c.v > 0);
        const cands = all.filter((c) => c.v < now);
        const finishing = pick(
          all.filter((c) => {
            const a = play(st, c.mv);
            return mated(a) || (st.m.black !== null && a.m.black === null);
          }),
        );
        const chosen =
          finishing ??
          cfg.prefer?.(kit as StopKit<S>, st, cands, pick, all) ??
          pick(cands);
        if (!chosen) throw new Error("이기는 수가 없다");
        const a = play(st, chosen.mv);
        const reply = mated(a) || !a.m.black ? null : defense(a);
        white.push({
          from: chosen.mv.from,
          to: chosen.mv.to,
          stage: kit.stageOf(st, chosen.mv, reply ?? undefined),
        });
        if (!reply) return { start: st0, white, black };
        black.push({
          from: reply.from,
          to: reply.to,
          ...(reply.promotion ? { promotion: reply.promotion } : {}),
        });
        st = play(a, reply);
      }
      throw new Error("수순이 끝나지 않는다");
    },
    /** 수순을 글로(「Qh4 Kd2 …」, 승급은 「e1=Q」) */
    lineText(line: StopLine<S>): string {
      const words: string[] = [];
      let st = line.start;
      line.white.forEach((w, i) => {
        const piece = w.from === st.s.wk ? "K" : cfg.letter;
        words.push(`${piece}${stopSquareName(w.to)}`);
        st = play(st, find(st, w.from, w.to) as TbMove);
        const b = line.black[i];
        if (!b) return;
        const bp = b.from === st.s.bk ? "K" : "";
        words.push(
          `${bp}${stopSquareName(b.to)}${b.promotion ? `=${b.promotion}` : ""}`,
        );
        st = play(st, find(st, b.from, b.to, b.promotion) as TbMove);
      });
      return words.join(" ");
    },
    /** 이 판이 수순 위의 판이면 다음 수(백 수 번호도), 아니면 null */
    lineMove(
      line: StopLine<S>,
      st: StopState,
    ): { move: StopLineMove<S>; number: number } | null {
      for (let i = 0; i < line.white.length; i++) {
        const x = kit.lineState(line, i);
        if (
          x.m.white === st.m.white &&
          x.m.black === st.m.black &&
          x.s.stm === st.s.stm &&
          x.s.wk === st.s.wk &&
          x.s.bk === st.s.bk &&
          x.s.a === st.s.a &&
          x.s.b === st.s.b
        )
          return { move: line.white[i] as StopLineMove<S>, number: i + 1 };
      }
      return null;
    },
  };
  return kit;
}
