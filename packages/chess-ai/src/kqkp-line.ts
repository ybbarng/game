/*
 * 퀸 대 폰 연습과 수순(docs/26 6절 「퀸 대 폰」). 판정·수순 틀은 룩 대 폰과 함께 쓰는 `stop-line.ts`이고, 이 파일은 퀸 대 폰에
 * 맞는 것만 둔다: 폰이 있는 판의 값(`kqkp.ts` 표, 폰은 2번째 가로줄), 수의 단계(퀸 다가가기·흑 킹을 폰 앞에 세우기·내 킹 다가가기·
 * 폰 잡기), 수순 만들기에서 먼저 고를 수(흑 킹이 승급 칸이면 폰에 가장 가까워지는 킹 수, 흑 킹을 승급 칸으로 옮기게 하는 수).
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import { KQKP, KQKP_PAWN_ROW, kqkpValue } from "./kqkp";
import {
  type StopLine,
  type StopLineMove,
  type StopState,
  stopKit,
  stopSquareName,
} from "./stop-line";
import type { TbMove } from "./tablebase";

/** 연습 판: 기물 짜임, 판, 흑이 승급한 뒤 지난 플라이(승급 전 0) */
export type QpState = StopState;

/** 수순 단계: 퀸 다가가기, 흑 킹을 폰 앞에 세우기, 내 킹 다가가기, 폰 잡기(또는 메이트) */
export type QpStage = "approach" | "front" | "king" | "finish";

/** 백의 수 하나 */
export type QpLineMove = StopLineMove<QpStage>;

/** 수순: 시작 판, 백의 수와 그 뒤 흑의 수 */
export type QpLine = StopLine<QpStage>;

const kingSteps = (a: number, b: number) =>
  Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));

const kit = stopKit<QpStage>({
  material: KQKP,
  letter: "Q",
  pawnValue: (s) => {
    if (s.b >> 3 !== KQKP_PAWN_ROW)
      throw new Error("폰이 2번째 가로줄이 아니다");
    return kqkpValue({ stm: s.stm, wk: s.wk, bk: s.bk, q: s.a, p: s.b });
  },
  /**
   * 백 수의 단계(판에서 정함): 폰이나 승급한 기물을 잡거나 메이트하면 finish, 킹을 옮기면 king,
   * 두고 나서 흑이 받은 수가 흑 킹을 폰 앞 칸으로 옮기면 front, 그 밖(퀸 수)은 approach
   */
  stageOf: (k, st, mv, reply) => {
    const a = k.play(st, mv);
    if (k.mated(a) || (st.m.black && !a.m.black)) return "finish";
    if (mv.from === st.s.wk) return "king";
    if (st.m.black === "P" && reply && reply.to === k.promotionSquare(st.s))
      return "front";
    return "approach";
  },
  /** 흑 킹이 폰 앞 칸에 있으면 폰에 가장 가까워지는 킹 수, 아니면 흑이 가장 오래 버티는 응수가 흑 킹을 폰 앞 칸으로 옮기는 수 */
  prefer: (k, st, cands, pick) => {
    if (st.m.black !== "P") return null;
    if (st.s.bk === k.promotionSquare(st.s)) {
      const kings = cands.filter((c) => c.mv.from === st.s.wk);
      if (kings.length > 0) {
        const d = Math.min(...kings.map((c) => kingSteps(c.mv.to, st.s.b)));
        return pick(kings.filter((c) => kingSteps(c.mv.to, st.s.b) === d));
      }
    }
    return pick(
      cands.filter(
        (c) => k.defense(k.play(st, c.mv))?.to === k.promotionSquare(st.s),
      ),
    );
  },
});

/** 칸 이름 */
export const qpSquareName = stopSquareName;
/** 시작 판(백 차례): 백 킹·퀸, 흑 킹·폰 칸 이름 */
export const qpStart = kit.start;
/** 판의 값(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함) */
export const qpValue = kit.value;
export const qpPlay = kit.play;
export const qpMoves = kit.moves;
export const qpMated = kit.mated;
export const qpStalemate = kit.stalemate;
export const qpDefense = kit.defense;
export const qpFastest = kit.fastest;
export const qpVerdict = kit.verdict;
export const qpFind = kit.find;
/** 폰 앞 칸(승급 칸) */
export const qpPromotionSquare = kit.promotionSquare;
export const qpStageOf = (
  st: QpState,
  mv: TbMove,
  reply: { to: number } | undefined,
) => kit.stageOf(st, mv, reply);
export const qpParseLine = kit.parseLine;
export const qpLineState = kit.lineState;
export const qpPlanLine = kit.planLine;
export const qpLineText = kit.lineText;
export const qpLineMove = kit.lineMove;
