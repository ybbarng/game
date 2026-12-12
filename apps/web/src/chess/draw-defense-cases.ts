/*
 * 「스테일메이트로 비기는 수비」 문제 판(docs/26 6절). 자료만 둔다: 판정·도우미는 `draw-defense-judge.ts`.
 * 증명 기록(`draw-defense-checked.json`)의 소스 지문이 이 파일을 덮는다(판이 바뀌면 bench를 다시 돌린다).
 * 모두 흑 차례이고 흑이 지는 쪽이다. 고를 칸은 흑 킹이 갈 수 있는 모든 칸이다.
 * - corner(구석으로): 퀸이 흑 킹과 c·f 폰을 한 가로줄에서 노리는 판. 흑 킹이 폰 옆 구석(a1·h1)으로 가면 퀸이 폰을 잡을 때
 *   스테일메이트다
 * - promo(승급 칸으로): 백 폰이 7번째 가로줄이고 백 킹이 폰 곁에 있는 판. 흑 킹이 승급 칸에 서면 백 킹이 폰 바로 뒤 칸으로 올 때
 *   스테일메이트다
 */

/** 문제가 가르치는 개념 */
export type DdConcept = "corner" | "promo";

/** 문제 판 하나 */
export interface DdCase {
  id: string;
  /** 흑 차례 판 */
  fen: string;
  concept: DdConcept;
  /** 옮길 흑 킹 자리 */
  piece: string;
  /** 고를 칸(흑 킹이 갈 수 있는 모든 칸, 칸 이름 차례) */
  choices: readonly string[];
}

const make = (
  n: number,
  concept: DdConcept,
  fen: string,
  piece: string,
  choices: readonly string[],
): DdCase => ({
  id: `draw-defense-${n}`,
  fen,
  concept,
  piece,
  choices: [...choices].sort(),
});

/**
 * 문제 판(묶음 차례, 개념이 섞이게). 후보는 표로 「비기는 수가 하나뿐이고 그 수 뒤에만 백에게 스테일메이트를 만드는 수가 있는」
 * 판(구석 8·승급 칸 20, 룩 폰과 6번째 가로줄 폰은 뺌)이고, 그 가운데 빼기 두 번까지 판 칸 지름길과 같은 칸 이름 고르기가 가장
 * 적게 맞히는 다섯을 골랐다(여섯은 4.00/6이라 기준을 넘음, docs/26)
 */
export const DD_CASES: readonly DdCase[] = [
  make(1, "corner", "8/8/8/3K4/8/8/1kp1Q3/8 b - - 0 1", "b2", [
    "a1",
    "a2",
    "a3",
    "b1",
    "b3",
    "c1",
    "c3",
  ]),
  make(2, "promo", "1k6/2P5/3K4/8/8/8/8/8 b - - 0 1", "b8", [
    "a7",
    "a8",
    "b7",
    "c8",
  ]),
  make(3, "promo", "6k1/5P2/4K3/8/8/8/8/8 b - - 0 1", "g8", [
    "f8",
    "g7",
    "h7",
    "h8",
  ]),
  make(4, "corner", "8/8/8/4K3/8/8/3Q1pk1/8 b - - 0 1", "g2", [
    "f1",
    "f3",
    "g1",
    "g3",
    "h1",
    "h2",
    "h3",
  ]),
  make(5, "promo", "8/5kP1/7K/8/8/8/8/8 b - - 0 1", "f7", [
    "e6",
    "e7",
    "e8",
    "f6",
    "g8",
  ]),
];
