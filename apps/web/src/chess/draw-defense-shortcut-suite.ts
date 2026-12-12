// 시험 도우미(시험에서만 불러 쓴다): 「스테일메이트로 비기는 수비」 문제(판에서 칸 고르기)의 지름길 풀이.
// 공용 지름길 표 틀(`tutorial/option-shortcuts.ts`)의 고르기·빼기에 판 칸의 겉모습 값을 끼운다(룩 대 폰 자르기 `krkp-cut-suite.ts`와
// 같은 꼴). 고를 칸이 여럿이면 기대값으로 센다. 겉모습 값:
// - 보기 차례: 옮길 기물에서·백 킹에서·폰에서 킹 걸음, 판 가로줄(위·아래), 세로줄(왼쪽·오른쪽), 가장자리까지 거리, 가운데(2번째)
// - 겉모습: 구석 칸, 가장자리 칸, 백 킹 곁, 체크, 잡기, 옮길 기물과 같은 세로줄·가로줄
import { applyMove, inCheck, parseFen } from "@game/chess-engine";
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
  tableHits,
} from "@/tutorial/option-shortcuts";

import {
  type DdCase,
  ddAnswer,
  ddKingSteps,
  ddMove,
} from "./draw-defense-cases";

type Key =
  | "move"
  | "distWk"
  | "distPawn"
  | "rank"
  | "file"
  | "edge"
  | "corner"
  | "onEdge"
  | "nearWk"
  | "check"
  | "capture"
  | "samePieceFile"
  | "samePieceRank";

type Facts = FeatureFacts<Key>;

const fileOf = (s: string) => s.charCodeAt(0) - 97;
const rankOf = (s: string) => Number(s[1]);
const yes = (b: boolean) => (b ? 1 : 0);

/** 판에서 기물 자리(칸 이름) */
function whereIs(fen: string, cell: string): string | null {
  const at = parseFen(fen).board.indexOf(cell as never);
  return at < 0
    ? null
    : `${String.fromCharCode(97 + (at & 7))}${8 - (at >> 3)}`;
}

/** 고를 칸 하나의 겉모습 값 */
export function ddFacts(c: DdCase, sq: string): Facts {
  const pos = parseFen(c.fen);
  const wk = whereIs(c.fen, "wK") as string;
  const pawn = whereIs(c.fen, "bP") ?? whereIs(c.fen, "wP");
  const m = ddMove(c, sq);
  const after = applyMove(pos, m);
  const f = fileOf(sq);
  const r = rankOf(sq);
  const edge = Math.min(f, 7 - f, r - 1, 8 - r);
  return {
    move: ddKingSteps(sq, c.piece),
    distWk: ddKingSteps(sq, wk),
    distPawn: c.concept === "stalemate" && pawn ? ddKingSteps(sq, pawn) : null,
    rank: r,
    file: f,
    edge,
    corner: yes((f === 0 || f === 7) && (r === 1 || r === 8)),
    onEdge: yes(edge === 0),
    nearWk: yes(ddKingSteps(sq, wk) === 1),
    check: yes(inCheck(after.board, after.turn)),
    capture: yes(pos.board[m.to] !== ""),
    samePieceFile: yes(f === fileOf(c.piece)),
    samePieceRank: yes(r === rankOf(c.piece)),
  };
}

const FEATURES: FeatureDef<Key>[] = [
  { key: "move", min: "가장 가깝게 가는 칸", max: "가장 멀리 가는 칸" },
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
  { key: "check", min: "체크가 아닌 칸", max: "체크하는 칸" },
  { key: "capture", min: "잡지 않는 칸", max: "잡는 칸" },
  {
    key: "samePieceFile",
    min: "기물 세로줄이 아닌 칸",
    max: "기물 세로줄 칸",
  },
  {
    key: "samePieceRank",
    min: "기물 가로줄이 아닌 칸",
    max: "기물 가로줄 칸",
  },
];

/** 가운데(2번째) 차례 고르기(고를 칸은 셋이나 넷) */
const KTHS: KthDef<Key>[] = (
  ["move", "distWk", "distPawn", "rank", "file", "edge"] as const
).map((key) => ({
  name: `${key} 2번째로 작은 칸`,
  key,
  k: 2,
  want: "small" as const,
}));

/** 지름길 표: 빼기 없이 고르기(depth 0)나 빼기 한 번까지(depth 1) */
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

/** 빼기 없이 고르기만 하는 지름길 표(시험이 3분의 2 기준으로 본다) */
export const DD_SHORTCUTS: ShortcutTable<Facts> = dropTable(0);

/** 빼기를 한 번까지 섞은 표(docs/26에 숫자로 적는다) */
export const DD_SHORTCUTS_ONE_DROP: ShortcutTable<Facts> = dropTable(1);

/** 문제 하나: 고를 칸마다 겉모습 값과 정답 자리 */
export function ddProblem(c: DdCase): { facts: Facts[]; answer: number } {
  return {
    facts: c.choices.map((sq) => ddFacts(c, sq)),
    answer: c.choices.indexOf(ddAnswer(c) ?? ""),
  };
}

/** 문제들에서 지름길마다 맞힌 수의 기대값 */
export const ddShortcutHits = (
  cases: readonly DdCase[],
  table: ShortcutTable<Facts> = DD_SHORTCUTS,
) => tableHits(table, cases.map(ddProblem));
