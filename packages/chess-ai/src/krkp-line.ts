/*
 * 룩 대 폰 연습과 수순(docs/26 6절 「룩 대 폰」). 판정·수순 틀은 퀸 대 폰과 함께 쓰는 `stop-line.ts`이고, 이 파일은 룩 대 폰에
 * 맞는 것만 둔다: 폰이 있는 판의 값(`krkp.ts` 연습 표, 폰 세로줄 하나), 수의 단계(룩·내 킹·폰 잡기), 룩이 흑 킹을 잘랐는지,
 * 수순 만들기에서 먼저 고를 수(강의 갈래대로, `prefer`).
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import { KRKP, krkpValue } from "./krkp";
import {
  type StopCandidate,
  type StopLine,
  type StopLineMove,
  type StopState,
  stopKit,
  stopSquareName,
} from "./stop-line";
import type { TbBoard } from "./tablebase";

const kingSteps = (a: number, b: number) =>
  Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));

/** 승급 칸(폰 세로줄의 1번째 가로줄) */
const promotionSquare = (s: TbBoard) => 56 + (s.b & 7);

/** 내 킹이 흑 폰 앞(같은 세로줄, 승급 칸 쪽)에 있나 */
const kingInFront = (s: TbBoard) =>
  (s.wk & 7) === (s.b & 7) && s.wk >> 3 > s.b >> 3;

/** 룩이 흑 킹과 폰 사이 세로줄에 있나(빈 세로줄이 있는지는 보지 않는다) */
const rookBetween = (s: TbBoard) => {
  const [rf, kf, pf] = [s.a & 7, s.bk & 7, s.b & 7];
  return s.a >= 0 && ((kf < rf && rf < pf) || (pf < rf && rf < kf));
};

/** 룩이 폰 뒤(같은 세로줄, 폰이 지나온 쪽)에 있나 */
const rookBehind = (s: TbBoard) =>
  s.a >= 0 && (s.a & 7) === (s.b & 7) && s.a >> 3 < s.b >> 3;

/**
 * 수순 만들기에서 먼저 고를 수: 강의 갈래의 셈이 줄어드는 이기는 수(같은 단계 안에서는 메이트가 가장 빠른 수).
 * 셈이 줄어드는 수만 고르므로 수순은 끝난다.
 * - 자르기(룩이 흑 킹을 잘라 놓음): 자르기를 그대로 둔 채 내 킹이 폰에 한 걸음 다가가는 수, 없으면 자르기를 그대로 두는
 *   룩 수(메이트에 가까워지는 것). 흑 킹이 룩 세로줄 바로 옆에 와 자르기가 풀렸으면 다시 자르는 룩 수
 * - 경주(자르지 못함): 내 킹이 폰 앞에 서기 전까지 승급 칸으로 한 걸음 다가가는 수(승급 칸에서 멀어지지 않고 폰 앞에 서는
 *   수가 있으면 그 수 먼저). 그런 수로 이기지 못하면 룩을 폰 뒤로
 *   옮기는 수(강의 「경주: 룩을 폰 뒤로」). 내 킹이 폰 앞을 막았으면 메이트에 가까워지는 룩 수
 * 그 밖은 메이트가 가장 빠른 수
 */
function preferByBranch(
  st: StopState,
  cands: StopCandidate[],
  pick: (cs: StopCandidate[]) => StopCandidate | null,
  wins: StopCandidate[],
): StopCandidate | null {
  const s = st.s;
  if (st.m.black !== "P") return null;
  const kings = wins.filter((c) => c.mv.from === s.wk);
  const rooks = wins.filter((c) => c.mv.from === s.a);
  if (rpCutOff(s)) {
    const d = kingSteps(s.wk, s.b);
    return (
      pick(
        kings.filter(
          (c) => kingSteps(c.mv.to, s.b) < d && rpCutOff(c.mv.after),
        ),
      ) ?? pick(cands.filter((c) => c.mv.from === s.a && rpCutOff(c.mv.after)))
    );
  }
  // 룩은 흑 킹과 폰 사이에 있는데 흑 킹이 룩 세로줄 바로 옆에 와 자르기가 풀렸으면, 룩을 폰 쪽으로 옮겨 다시 자른다
  if (rookBetween(s)) {
    const again = pick(rooks.filter((c) => rpCutOff(c.mv.after)));
    if (again) return again;
  }
  // 내 킹이 폰 앞을 막았으면 킹은 그 자리에 두고 룩으로 흑 킹을 밀어낸다(메이트에 가까워지는 룩 수)
  if (kingInFront(s)) return pick(cands.filter((c) => c.mv.from === s.a));
  const promo = promotionSquare(s);
  const d = kingSteps(s.wk, promo);
  const front = pick(
    kings.filter(
      (c) => kingInFront(c.mv.after) && kingSteps(c.mv.to, promo) <= d,
    ),
  );
  if (front) return front;
  const near = pick(kings.filter((c) => kingSteps(c.mv.to, promo) < d));
  if (near) return near;
  if (rookBehind(s)) return null;
  return pick(rooks.filter((c) => rookBehind(c.mv.after)));
}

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
  prefer: (_k, st, cands, pick, wins) => preferByBranch(st, cands, pick, wins),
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
