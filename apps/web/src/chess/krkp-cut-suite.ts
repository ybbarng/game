// 시험 도우미(시험에서만 불러 쓴다): 「룩 대 폰」 자르기 문제(판에서 칸 고르기)의 지름길 풀이.
// 공용 지름길 표 틀(`tutorial/option-shortcuts.ts`)의 고르기·빼기에 판 칸의 겉모습 값을 끼운다. 고를 칸이 여럿이면 기대값으로
// 센다. 겉모습 값:
// - 보기 차례: 흑 킹에서·폰에서 가까운 차례(킹 걸음, 세로줄 수), 판 가로줄(위·아래), 가운데(2·3번째)
// - 룩 이동 거리: 가장 멀리·가깝게 가는 수
// - 겉모습: 흑 킹 곁(킹 걸음 1), 흑 킹 바로 옆 세로줄, 폰 뒤, 같은 세로줄(흑 킹·폰·룩이 있던 세로줄), 흑 킹과 같은 가로줄
import {
  type Chooser,
  type Drop,
  dropOf,
  extreme,
  type FeatureDef,
  type FeatureFacts,
  hitChance,
  type KthDef,
  kth,
  type ShortcutTable,
  shortcutTable,
  tableHits,
} from "@/tutorial/option-shortcuts";

import { type RpCase, rpBehind, rpCutAnswer, rpKingSteps } from "./krkp-cases";

type Key =
  | "distBk"
  | "distPawn"
  | "fileBk"
  | "filePawn"
  | "rank"
  | "move"
  | "nearBk"
  | "besideFile"
  | "behind"
  | "fileOfBk"
  | "fileOfPawn"
  | "fileOfRook"
  | "rankOfBk";

type Facts = FeatureFacts<Key>;

const fileOf = (s: string) => s.charCodeAt(0) - 97;
const rankOf = (s: string) => Number(s[1]);
const yes = (b: boolean) => (b ? 1 : 0);

/** 고를 칸 하나의 겉모습 값 */
export function rpCutFacts(
  c: Pick<RpCase, "wk" | "r" | "bk" | "p">,
  sq: string,
): Facts {
  const fileBk = Math.abs(fileOf(sq) - fileOf(c.bk));
  const filePawn = Math.abs(fileOf(sq) - fileOf(c.p));
  return {
    distBk: rpKingSteps(sq, c.bk),
    distPawn: rpKingSteps(sq, c.p),
    fileBk,
    filePawn,
    rank: rankOf(sq),
    move: rpKingSteps(sq, c.r),
    nearBk: yes(rpKingSteps(sq, c.bk) === 1),
    besideFile: yes(fileBk === 1),
    behind: yes(rpBehind({ r: sq, p: c.p })),
    fileOfBk: yes(fileBk === 0),
    fileOfPawn: yes(filePawn === 0),
    fileOfRook: yes(fileOf(sq) === fileOf(c.r)),
    rankOfBk: yes(rankOf(sq) === rankOf(c.bk)),
  };
}

const FEATURES: FeatureDef<Key>[] = [
  {
    key: "distBk",
    min: "흑 킹에서 가장 가까운 칸",
    max: "흑 킹에서 가장 먼 칸",
  },
  { key: "distPawn", min: "폰에서 가장 가까운 칸", max: "폰에서 가장 먼 칸" },
  {
    key: "fileBk",
    min: "흑 킹 세로줄에서 가장 가까운 칸",
    max: "흑 킹 세로줄에서 가장 먼 칸",
  },
  {
    key: "filePawn",
    min: "폰 세로줄에서 가장 가까운 칸",
    max: "폰 세로줄에서 가장 먼 칸",
  },
  { key: "rank", min: "가장 아래 칸", max: "가장 위 칸" },
  {
    key: "move",
    min: "룩이 가장 가깝게 가는 칸",
    max: "룩이 가장 멀리 가는 칸",
  },
  { key: "nearBk", min: "흑 킹 곁이 아닌 칸", max: "흑 킹 곁 칸" },
  {
    key: "besideFile",
    min: "흑 킹 바로 옆 세로줄이 아닌 칸",
    max: "흑 킹 바로 옆 세로줄 칸",
  },
  { key: "behind", min: "폰 뒤가 아닌 칸", max: "폰 뒤 칸" },
  { key: "fileOfBk", min: "흑 킹 세로줄이 아닌 칸", max: "흑 킹 세로줄 칸" },
  { key: "fileOfPawn", min: "폰 세로줄이 아닌 칸", max: "폰 세로줄 칸" },
  { key: "fileOfRook", min: "룩 세로줄이 아닌 칸", max: "룩 세로줄 칸" },
  {
    key: "rankOfBk",
    min: "흑 킹 가로줄이 아닌 칸",
    max: "흑 킹 가로줄 칸",
  },
];

/** 가운데(2·3번째) 차례 고르기 */
const KTHS: KthDef<Key>[] = (
  ["distBk", "distPawn", "fileBk", "filePawn", "rank", "move"] as const
).flatMap((key) =>
  [2, 3].map((k) => ({
    name: `${key} ${k}번째로 작은 칸`,
    key,
    k,
    want: "small" as const,
  })),
);

/**
 * 자르기 문제의 지름길 표(빼기 없이 고르기만): 아무거나, 값마다 가장 작은·큰 칸, 가운데(2·3번째). HQ가 정한 지름길
 * (보기 차례, 룩 이동 거리, 겉모습)을 모두 담는다. 시험이 묶음마다 3분의 2 미만인지 본다.
 * 빼기를 섞은 지름길은 따로 잰다(`RP_CUT_SHORTCUTS_ONE_DROP`, `RP_CUT_SHORTCUTS_TWO_DROPS`). 자르기 칸은 정의상 늘
 * 「흑 킹 바로 옆 세로줄」과 「폰 세로줄」 사이에 있어, 네 칸 가운데 덧붙은 한 칸(체크·반대쪽)을 한 번 빼면 남은 세 칸의 가운데가
 * 곧 개념이다. 그래서 빼기 지름길의 최대값은 시험 기준으로 쓰지 않고 docs/26에 숫자로 적는다
 */
export const RP_CUT_SHORTCUTS: ShortcutTable<Facts> = dropTable(0);

/** 빼기를 한 번까지 섞은 표(docs/26에 적는 숫자) */
export const RP_CUT_SHORTCUTS_ONE_DROP: ShortcutTable<Facts> = dropTable(1);

/** 공용 틀 그대로(빼기 두 번까지) 센 표(docs/26에 적는 숫자) */
export const RP_CUT_SHORTCUTS_TWO_DROPS = shortcutTable<Key, Facts>({
  features: FEATURES,
  kths: KTHS,
});

function dropTable(depth: 0 | 1): ShortcutTable<Facts> {
  const drops: Drop<Facts>[] = FEATURES.flatMap((f) => [
    dropOf<Facts>(`${f.min} 빼기`, extreme(f.key, "min")),
    dropOf<Facts>(`${f.max} 빼기`, extreme(f.key, "max")),
  ]);
  const picks: { name: string; pick: Chooser<Facts> }[] = [
    { name: "아무거나", pick: (left) => [...left] },
    ...FEATURES.flatMap((f) => [
      { name: f.min, pick: extreme<Key>(f.key, "min") },
      { name: f.max, pick: extreme<Key>(f.key, "max") },
    ]),
    ...KTHS.map((d) => ({ name: d.name, pick: kth<Key>(d.key, d.k, d.want) })),
  ];
  const chains: Drop<Facts>[][] =
    depth === 0 ? [[]] : [[], ...drops.map((d) => [d])];
  return {
    names: chains.flatMap((chain) =>
      picks.map((p) => [...chain.map((d) => d.name), p.name].join(" → ")),
    ),
    chances(facts, answer) {
      const out = new Float64Array(chains.length * picks.length);
      let at = 0;
      for (const chain of chains) {
        let left: number[] = facts.map((_, i) => i);
        for (const d of chain) left = d.apply(left, facts);
        for (const p of picks)
          out[at++] = hitChance(p.pick(left, facts), answer);
      }
      return out;
    },
  };
}

/** 문제 하나: 고를 칸마다 겉모습 값과 정답 자리 */
export function rpCutProblem(c: RpCase): { facts: Facts[]; answer: number } {
  const choices = c.choices ?? [];
  return {
    facts: choices.map((sq) => rpCutFacts(c, sq)),
    answer: choices.indexOf(rpCutAnswer(c) ?? ""),
  };
}

/** 자르기 문제들에서 지름길마다 맞힌 수의 기대값 */
export const rpCutShortcutHits = (cases: readonly RpCase[]) =>
  tableHits(RP_CUT_SHORTCUTS, cases.map(rpCutProblem));

/** 가장 많이 맞힌 지름길과 그 기대값 */
export function rpCutWorst(cases: readonly RpCase[]): {
  name: string;
  hits: number;
} {
  let worst = { name: "", hits: -1 };
  for (const [name, hits] of rpCutShortcutHits(cases))
    if (hits > worst.hits) worst = { name, hits };
  return worst;
}
