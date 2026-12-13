// 시험 도우미(시험과 문제 고르기가 함께 쓴다. 화면은 쓰지 않는다): 오목 판에서 자리 하나를 누르는 문제의 지름길 풀이.
// 판을 읽지 않고 자리의 겉모습만 보고 고르는 풀이다. 공용 지름길 표 틀(`tutorial/option-shortcuts.ts` `shortcutTable`,
// 빼기 두 번까지)에 자리 하나의 겉모습 값을 끼운다(체스 「스테일메이트로 비기는 수비」 `draw-defense-shortcut-suite.ts`와 같은 꼴).
// 고를 자리: 흑이 둘 수 있는 빈칸 가운데 돌에서 두 칸 안(가로·세로·대각선 걸음)인 자리. 사람이 실제로 둘레를 보고 고르는 범위다.
// 정답이 여럿이면 고른 자리 가운데 정답의 몫(맞힐 확률)을 더한다. 겉모습 값:
// - 흑 돌 잇기: 그 자리를 지나는 줄 가운데 네 칸 안 흑 돌이 가장 많은 줄의 돌 수, 네 줄의 합
// - 백 돌 잇기(막기): 같은 셈을 백 돌로
// - 곁 돌: 둘레 여덟 칸의 흑·백 돌 수
// - 흑 넷이 되는 자리, 흑 셋 위협(엔진 `makesThreeThreat`)이 되는 자리
// - 판 가운데(H8)까지 걸음, 가장 가까운 흑 금지 자리(문제 화면에 ×로 보인다)까지 걸음
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  legalMoves,
  makesThreeThreat,
  pointName,
  SIZE,
  xyOf,
} from "@game/omok-engine";

import {
  type Chooser,
  type Drop,
  dropOf,
  extreme,
  type FeatureDef,
  type FeatureFacts,
  type KthDef,
  kth,
  type ShortcutTable,
  shortcutTable,
} from "@/tutorial/option-shortcuts";

type Key =
  | "blackLine"
  | "blackSum"
  | "whiteLine"
  | "whiteSum"
  | "blackNear"
  | "whiteNear"
  | "four"
  | "three"
  | "center"
  | "toBan";

type Facts = FeatureFacts<Key>;

const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

const cellAt = (x: number, y: number) =>
  x >= 0 && x < SIZE && y >= 0 && y < SIZE ? y * SIZE + x : -1;

/** `at`을 지나는 줄마다 네 칸 안 `s` 돌 수(상대 돌을 넘지 않는다) */
function lineCounts(board: readonly Cell[], at: number, s: 1 | 2): number[] {
  const [x, y] = xyOf(at);
  return DIRS.map(([dx, dy]) => {
    let count = 0;
    for (const sign of [-1, 1])
      for (let k = 1; k <= 4; k++) {
        const q = cellAt(x + sign * k * dx, y + sign * k * dy);
        if (q < 0) break;
        const v = board[q];
        if (v === s) count++;
        else if (v !== 0) break;
      }
    return count;
  });
}

const chebyshev = (p: number, q: number) => {
  const [px, py] = xyOf(p);
  const [qx, qy] = xyOf(q);
  return Math.max(Math.abs(px - qx), Math.abs(py - qy));
};

/** 고를 자리: 흑이 둘 수 있는 빈칸 가운데 돌에서 두 칸 안 */
export function pointChoices(board: readonly Cell[]): number[] {
  const stones = board.flatMap((c, at) => (c === 0 ? [] : [at]));
  return legalMoves(board, 1, "renju").filter((at) =>
    stones.some((s) => chebyshev(s, at) <= 2),
  );
}

/** 지금 흑에게 금지인 빈칸(문제 화면에 ×로 보인다) */
export const blackBans = (board: readonly Cell[]) =>
  board.flatMap((c, q) =>
    c === 0 && forbiddenReason(board, q, 1, "renju") !== null ? [q] : [],
  );

/** 자리 하나의 겉모습 값. `bans`는 `blackBans(board)` */
export function pointFacts(
  board: readonly Cell[],
  at: number,
  bans: readonly number[],
): Facts {
  const black = lineCounts(board, at, 1);
  const white = lineCounts(board, at, 2);
  const [x, y] = xyOf(at);
  let blackNear = 0;
  let whiteNear = 0;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const q = cellAt(x + dx, y + dy);
      if (q < 0 || q === at) continue;
      if (board[q] === 1) blackNear++;
      if (board[q] === 2) whiteNear++;
    }
  const after = [...board];
  after[at] = 1;
  return {
    blackLine: Math.max(...black),
    blackSum: black.reduce((s, n) => s + n, 0),
    whiteLine: Math.max(...white),
    whiteSum: white.reduce((s, n) => s + n, 0),
    blackNear,
    whiteNear,
    four: fivePoints(after, 1, "renju").length > 0 ? 1 : 0,
    three: makesThreeThreat(board, at, 1, "renju") ? 1 : 0,
    center: chebyshev(at, 7 * SIZE + 7),
    toBan:
      bans.length === 0 ? null : Math.min(...bans.map((b) => chebyshev(b, at))),
  };
}

const FEATURES: FeatureDef<Key>[] = [
  {
    key: "blackLine",
    min: "흑 돌과 가장 덜 잇는 자리",
    max: "흑 돌을 가장 많이 잇는 자리",
  },
  {
    key: "blackSum",
    min: "흑 돌 둘레가 가장 적은 자리",
    max: "흑 돌 둘레가 가장 많은 자리",
  },
  {
    key: "whiteLine",
    min: "백 줄을 가장 덜 막는 자리",
    max: "백 줄을 가장 많이 막는 자리",
  },
  {
    key: "whiteSum",
    min: "백 돌 둘레가 가장 적은 자리",
    max: "백 돌 둘레가 가장 많은 자리",
  },
  {
    key: "blackNear",
    min: "흑 돌과 가장 덜 붙은 자리",
    max: "흑 돌과 가장 많이 붙은 자리",
  },
  {
    key: "whiteNear",
    min: "백 돌과 가장 덜 붙은 자리",
    max: "백 돌과 가장 많이 붙은 자리",
  },
  { key: "four", min: "흑 넷이 안 되는 자리", max: "흑 넷이 되는 자리" },
  {
    key: "three",
    min: "흑 셋 위협이 안 되는 자리",
    max: "흑 셋 위협이 되는 자리",
  },
  {
    key: "center",
    min: "가운데에 가장 가까운 자리",
    max: "가운데에서 가장 먼 자리",
  },
  {
    key: "toBan",
    min: "금지 자리(×)에 가장 가까운 자리",
    max: "금지 자리(×)에서 가장 먼 자리",
  },
];

/** 둘째·셋째로 큰(작은) 값 고르기 */
const KTHS: KthDef<Key>[] = (
  ["blackLine", "blackSum", "whiteLine", "whiteSum", "toBan"] as const
).flatMap((key) =>
  [2, 3].flatMap((k) =>
    (["small", "large"] as const).map((want) => ({
      name: `${key} ${k}번째로 ${want === "small" ? "작은" : "큰"} 자리`,
      key,
      k,
      want,
    })),
  ),
);

/** 지름길 표(공용 틀 그대로, 빼기 두 번까지). 정답이 하나인 문제의 셈이고, 아래 `POINT_TABLE`이 같은 값을 내는지 시험이 본다 */
export const POINT_SHORTCUTS: ShortcutTable<Facts> = shortcutTable<Key, Facts>({
  features: FEATURES,
  kths: KTHS,
});

/**
 * 정답이 여럿인 문제의 지름길 표. 공용 `shortcutTable`과 같은 짜임이다: 빼기는 값마다 가장 작은·큰 자리 빼기, 고르기는 아무거나·
 * 값마다 가장 작은·큰 자리·k번째, 빼기를 두 번까지(없음, 하나, 서로 다른 둘) 한 뒤 고른다. 맞힐 확률은 고른 자리 가운데 정답의 몫이다
 * (공용 표에 정답마다 물어 더한 값과 같다. 공용 표의 코드를 바꾸면 그 표를 지문에 넣은 bench 일곱을 다시 돌려야 해서 따로 짠다)
 */
export const POINT_TABLE = (() => {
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
  const chains: Drop<Facts>[][] = [
    [],
    ...drops.map((d) => [d]),
    ...drops.flatMap((a) => drops.filter((b) => b !== a).map((b) => [a, b])),
  ];
  return {
    names: chains.flatMap((chain) =>
      picks.map((p) => [...chain.map((d) => d.name), p.name].join(" → ")),
    ),
    chances(facts: readonly Facts[], answers: readonly number[]): Float64Array {
      const all = facts.map((_, i) => i);
      const out = new Float64Array(chains.length * picks.length);
      let at = 0;
      for (const chain of chains) {
        let left: number[] = all;
        for (const d of chain) left = d.apply(left, facts);
        for (const p of picks) {
          const got = p.pick(left, facts);
          out[at++] =
            got.length === 0
              ? 0
              : got.filter((g) => answers.includes(g)).length / got.length;
        }
      }
      return out;
    },
  };
})();

/** 문제 하나: 고를 자리, 겉모습 값, 정답 자리들(고를 자리 안 번호) */
export interface PointProblem {
  choices: number[];
  facts: Facts[];
  answers: number[];
}

export function pointProblem(
  board: readonly Cell[],
  answers: readonly number[],
): PointProblem {
  const choices = pointChoices(board);
  const bans = blackBans(board);
  return {
    choices,
    facts: choices.map((at) => pointFacts(board, at, bans)),
    answers: answers.map((a) => choices.indexOf(a)),
  };
}

/** 문제 하나에서 지름길마다 맞힐 확률(정답이 여럿이면 고른 자리 가운데 정답의 몫, 공용 표의 이름 차례) */
export const pointChances = (p: PointProblem): Float64Array =>
  POINT_TABLE.chances(
    p.facts,
    p.answers.filter((a) => a >= 0),
  );

/** 묶음 문제에서 지름길마다 맞힌 수의 기대값 */
export function pointShortcutHits(
  problems: readonly PointProblem[],
): Map<string, number> {
  const sums = new Float64Array(POINT_TABLE.names.length);
  for (const p of problems) {
    const c = pointChances(p);
    for (let i = 0; i < sums.length; i++)
      sums[i] = (sums[i] as number) + (c[i] as number);
  }
  return new Map(POINT_TABLE.names.map((n, i) => [n, sums[i] as number]));
}

/** 늘 같은 자리 이름을 고르는 풀이(그 자리가 고를 자리에 없으면 아무거나)마다 맞힌 수의 기대값 */
export function sameNameHits(
  problems: readonly PointProblem[],
): Map<string, number> {
  const names = new Set(problems.flatMap((p) => p.choices.map(pointName)));
  return new Map(
    [...names].map((name) => [
      name,
      problems.reduce((s, p) => {
        const i = p.choices.findIndex((at) => pointName(at) === name);
        if (i < 0)
          return s + p.answers.filter((a) => a >= 0).length / p.choices.length;
        return s + (p.answers.includes(i) ? 1 : 0);
      }, 0),
    ]),
  );
}

/** 지름길(자리 겉모습, 같은 자리 이름) 가운데 가장 많이 맞히는 것과 그 기대값 */
export function worstPointShortcut(problems: readonly PointProblem[]): {
  name: string;
  hits: number;
} {
  let worst = { name: "", hits: -1 };
  for (const [name, hits] of pointShortcutHits(problems))
    if (hits > worst.hits) worst = { name, hits };
  for (const [name, hits] of sameNameHits(problems))
    if (hits > worst.hits) worst = { name: `늘 ${name}`, hits };
  return worst;
}
