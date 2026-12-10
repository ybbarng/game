/*
 * 룩 대 폰 연습과 수순(docs/26 6절 「룩 대 폰」). 판정·수순 틀은 퀸 대 폰과 함께 쓰는 `stop-line.ts`이고, 이 파일은 룩 대 폰에
 * 맞는 것만 둔다: 폰이 있는 판의 값(`krkp.ts` 연습 표, 폰 세로줄 하나), 수의 단계(룩·내 킹·폰 잡기), 룩이 흑 킹을 잘랐는지.
 * 수순 만들기는 잡기·메이트 다음에 메이트가 가장 빠른 수를 둔다(먼저 고를 수 없음).
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import { KRKP, krkpValue } from "./krkp";
import {
  type StopLine,
  type StopLineMove,
  type StopState,
  stopKit,
  stopSquareName,
} from "./stop-line";
import { type TbBoard, tbHits } from "./tablebase";

/** 연습 판: 기물 짜임, 판, 흑이 승급한 뒤 지난 플라이(승급 전 0) */
export type RpState = StopState;

/** 수순 단계: 룩으로 흑 킹 자르기·막기(rook), 내 킹 다가가기(king), 폰 잡기(finish) */
export type RpStage = "rook" | "king" | "finish";

/** 백의 수 하나 */
export type RpLineMove = StopLineMove<RpStage>;

/** 수순: 시작 판, 백의 수와 그 뒤 흑의 수 */
export type RpLine = StopLine<RpStage>;

const kit = stopKit<RpStage>({
  material: KRKP,
  letter: "R",
  pawnValue: (s) => {
    const v = krkpValue(s);
    if (v < 0) throw new Error("폰이 표 범위 밖이다");
    return v;
  },
  /** 폰이나 승급한 기물을 잡거나 메이트하면 finish, 킹을 옮기면 king, 룩을 옮기면 rook */
  stageOf: (k, st, mv) => {
    const a = k.play(st, mv);
    if (k.mated(a) || (st.m.black && !a.m.black)) return "finish";
    return mv.from === st.s.wk ? "king" : "rook";
  },
});

/** 칸 이름 */
export const rpSquareName = stopSquareName;
/** 시작 판(백 차례): 백 킹·룩, 흑 킹·폰 칸 이름 */
export const rpStart = kit.start;
/** 판의 값(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함) */
export const rpValue = kit.value;
export const rpPlay = kit.play;
export const rpMoves = kit.moves;
export const rpMated = kit.mated;
export const rpStalemate = kit.stalemate;
export const rpDefense = kit.defense;
export const rpFastest = kit.fastest;
export const rpVerdict = kit.verdict;
export const rpFind = kit.find;
export const rpStageOf = kit.stageOf;
export const rpParseLine = kit.parseLine;
export const rpLineState = kit.lineState;
export const rpPlanLine = kit.planLine;
export const rpLineText = kit.lineText;
export const rpLineMove = kit.lineMove;

/**
 * 룩이 흑 킹을 폰에서 잘라 놓았나: 룩이 흑 킹과 폰 사이 세로줄에 있고, 흑 킹과 룩 사이에 세로줄이 한 줄 이상 있다
 * (흑 킹이 룩 세로줄 바로 옆이면 룩을 노리거나 내 킹 길을 막아 자르기가 풀리기 쉽다). 폰이 바로 잡을 수 있는 룩은 뺀다.
 * 가로줄로 자르는 꼴은 이 단원에서 다루지 않는다. 이렇게 자른 판이 표에서 거의 모두 이긴다는 것은 bench 기록
 * (`apps/web` `krkp-checked.json` `families`)에 있다
 */
export function rpCutOff(s: TbBoard): boolean {
  if (s.a < 0 || s.b < 0) return false;
  const rf = s.a & 7;
  const kf = s.bk & 7;
  const pf = s.b & 7;
  const between = (kf < rf && rf < pf) || (pf < rf && rf < kf);
  const taken = s.a >> 3 === (s.b >> 3) + 1 && Math.abs(rf - pf) === 1;
  return between && Math.abs(kf - rf) >= 2 && !taken;
}

/** 룩이 이 칸을 노리나(다른 기물이 길을 막는지 본다) */
export const rpRookHits = (s: TbBoard, to: number) =>
  tbHits("R", s.a, to, s.wk, s.bk, s.b);
