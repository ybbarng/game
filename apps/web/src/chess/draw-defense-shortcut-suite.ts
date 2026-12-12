// 시험 도우미(시험에서만 불러 쓴다): 「스테일메이트로 비기는 수비」 문제(판에서 흑 킹을 옮길 칸 고르기)의 지름길 풀이.
// 공용 지름길 표 틀(`tutorial/option-shortcuts.ts` `shortcutTable`, 빼기 두 번까지)에 판 칸의 겉모습 값을 끼운다(룩 대 폰 자르기
// `krkp-cut-suite.ts`와 같은 꼴). 고를 칸이 여럿이면 기대값으로 센다. 겉모습 값:
// - 보기 차례: 백 킹에서·폰에서 킹 걸음, 판 가로줄(위·아래), 세로줄(왼쪽·오른쪽), 가장자리까지 거리, 가운데(2·3번째)
// - 겉모습: 구석 칸, 가장자리 칸, 백 킹 곁, 폰 세로줄, 흑 킹과 같은 세로줄·가로줄
import {
  type FeatureDef,
  type FeatureFacts,
  type KthDef,
  type ShortcutTable,
  shortcutTable,
  tableHits,
} from "@/tutorial/option-shortcuts";

import type { DdCase } from "./draw-defense-cases";
import {
  ddAnswer,
  fileOf,
  isCorner,
  kingSteps,
  pawnOf,
  rankOf,
  whereIs,
} from "./draw-defense-judge";

type Key =
  | "distWk"
  | "distPawn"
  | "rank"
  | "file"
  | "edge"
  | "corner"
  | "onEdge"
  | "nearWk"
  | "pawnFile"
  | "kingFile"
  | "kingRank";

type Facts = FeatureFacts<Key>;

const yes = (b: boolean) => (b ? 1 : 0);

/** 고를 칸 하나의 겉모습 값 */
export function ddFacts(c: DdCase, sq: string): Facts {
  const wk = whereIs(c.fen, "wK") as string;
  const pawn = pawnOf(c);
  const f = fileOf(sq);
  const r = rankOf(sq);
  const edge = Math.min(f, 7 - f, r - 1, 8 - r);
  return {
    distWk: kingSteps(sq, wk),
    distPawn: kingSteps(sq, pawn),
    rank: r,
    file: f,
    edge,
    corner: yes(isCorner(sq)),
    onEdge: yes(edge === 0),
    nearWk: yes(kingSteps(sq, wk) === 1),
    pawnFile: yes(sq[0] === pawn[0]),
    kingFile: yes(sq[0] === c.piece[0]),
    kingRank: yes(sq[1] === c.piece[1]),
  };
}

const FEATURES: FeatureDef<Key>[] = [
  {
    key: "distWk",
    min: "백 킹에서 가장 가까운 칸",
    max: "백 킹에서 가장 먼 칸",
  },
  { key: "distPawn", min: "폰에서 가장 가까운 칸", max: "폰에서 가장 먼 칸" },
  { key: "rank", min: "가장 아래 칸", max: "가장 위 칸" },
  { key: "file", min: "가장 왼쪽 칸", max: "가장 오른쪽 칸" },
  {
    key: "edge",
    min: "가장자리에 가장 가까운 칸",
    max: "가장자리에서 가장 먼 칸",
  },
  { key: "corner", min: "구석이 아닌 칸", max: "구석 칸" },
  { key: "onEdge", min: "가장자리가 아닌 칸", max: "가장자리 칸" },
  { key: "nearWk", min: "백 킹 곁이 아닌 칸", max: "백 킹 곁 칸" },
  { key: "pawnFile", min: "폰 세로줄이 아닌 칸", max: "폰 세로줄 칸" },
  {
    key: "kingFile",
    min: "흑 킹 세로줄이 아닌 칸",
    max: "흑 킹 세로줄 칸",
  },
  {
    key: "kingRank",
    min: "흑 킹 가로줄이 아닌 칸",
    max: "흑 킹 가로줄 칸",
  },
];

/** 가운데(2·3번째) 차례 고르기 */
const KTHS: KthDef<Key>[] = (
  ["distWk", "distPawn", "rank", "file", "edge"] as const
).flatMap((key) =>
  [2, 3].map((k) => ({
    name: `${key} ${k}번째로 작은 칸`,
    key,
    k,
    want: "small" as const,
  })),
);

/** 지름길 표(공용 틀 그대로, 빼기 두 번까지). 시험이 묶음 문제의 3분의 2 미만인지 본다 */
export const DD_SHORTCUTS: ShortcutTable<Facts> = shortcutTable<Key, Facts>({
  features: FEATURES,
  kths: KTHS,
});

/** 문제 하나: 고를 칸마다 겉모습 값과 정답 자리 */
export function ddProblem(c: DdCase): { facts: Facts[]; answer: number } {
  return {
    facts: c.choices.map((sq) => ddFacts(c, sq)),
    answer: c.choices.indexOf(ddAnswer(c) ?? ""),
  };
}

/** 문제들에서 지름길마다 맞힌 수의 기대값 */
export const ddShortcutHits = (cases: readonly DdCase[]) =>
  tableHits(DD_SHORTCUTS, cases.map(ddProblem));

/** 같은 칸 이름을 늘 고르는 풀이(그 칸이 없는 문제는 아무거나)마다 맞힌 수의 기대값 */
export function ddSameNameHits(cases: readonly DdCase[]): Map<string, number> {
  const names = new Set(cases.flatMap((c) => [...c.choices]));
  return new Map(
    [...names].map((sq) => [
      sq,
      cases.reduce(
        (s, c) =>
          s +
          (c.choices.includes(sq)
            ? ddAnswer(c) === sq
              ? 1
              : 0
            : 1 / c.choices.length),
        0,
      ),
    ]),
  );
}

/** 지름길(판 칸 겉모습, 같은 칸 이름) 가운데 가장 많이 맞히는 것과 그 기대값 */
export function ddWorstShortcut(cases: readonly DdCase[]): {
  name: string;
  hits: number;
} {
  let worst = { name: "", hits: -1 };
  for (const [name, hits] of ddShortcutHits(cases))
    if (hits > worst.hits) worst = { name, hits };
  for (const [sq, hits] of ddSameNameHits(cases))
    if (hits > worst.hits) worst = { name: `늘 ${sq}`, hits };
  return worst;
}
