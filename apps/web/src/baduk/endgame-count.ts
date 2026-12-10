/*
 * 끝내기 셈(docs/25 7-1 「곳이 넷일 때의 역끝내기 셈」): 곳마다 크기와 선수인지만 보고, 두 편이 끝까지 가장 좋게 두었을 때
 * 흑이 먼저 둔 곳의 크기 합에서 백이 먼저 둔 곳의 크기 합을 뺀 값으로 어디부터 둘지 정한다.
 * - 후수: 두면 차례가 상대에게 넘어간다
 * - 선수: 두면 상대가 받아야 해서 다시 내 차례다. 흑의 선수는 흑이 둘 때, 백의 선수(흑에게는 역끝내기 자리)는 백이 둘 때 선수다.
 *   양선수는 누가 두어도 선수다
 * 끝내기 한 곳은 누가 먼저 두느냐에 따라 점수 차가 그곳 크기만큼 달라진다. 그래서 흑이 먼저 둔 곳은 +크기, 백이 먼저 둔 곳은 −크기로
 * 더한 값의 차이가 두 순서의 점수 차 차이의 두 배다(크기는 흑이 먼저 둘 때와 백이 먼저 둘 때의 점수 차 차이라 한쪽이 크기의 절반씩).
 * 이 셈은 선수를 두면 상대가 꼭 받는다고 본다. 노리는 돌이 작은 선수는 더 큰 후수가 남으면 상대가 받지 않아 엔진과 어긋나니,
 * 설명 그림은 이 셈과 엔진 끝내기 읽기(`endgameReader`)가 첫 수마다 같은 점수 차를 내는 판만 쓴다(endgame-note.test.ts).
 *
 * 규칙 하나를 끈 셈(개념을 모르는 풀이)도 같은 함수로 센다.
 * - reverse(역끝내기를 후수처럼 세는 풀이): 백의 선수 자리를 백이 두어도 흑이 받지 않아도 되는 후수로 본다
 * - sente(선수를 후수처럼 세는 풀이): 흑의 선수를 흑이 두어도 백이 받지 않아도 되는 후수로 본다
 * 양선수는 두 풀이 모두 양선수로 센다.
 */

/** 셈에 쓰는 곳 하나: 크기, 흑이 두면 선수인지, 백이 두면 선수인지 */
export interface CountSpot {
  size: number;
  blackSente: boolean;
  whiteSente: boolean;
}

/** 셈에서 끌 수 있는 규칙(개념) */
export type CountConcept = "reverse" | "sente";

/** 셈 규칙: 백의 선수 자리를 선수로 보는지, 흑의 선수를 선수로 보는지 */
export interface CountRules {
  reverse: boolean;
  sente: boolean;
}

export const FULL_COUNT: CountRules = { reverse: true, sente: true };

/** 그 개념 하나만 모르는 규칙 */
export const countWithout = (concept: CountConcept): CountRules => ({
  ...FULL_COUNT,
  [concept]: false,
});

/** 규칙대로 본 곳(양선수는 늘 양선수) */
function seen(spots: readonly CountSpot[], rules: CountRules): CountSpot[] {
  return spots.map((s) => {
    const both = s.blackSente && s.whiteSente;
    return {
      size: s.size,
      blackSente: both || (rules.sente && s.blackSente),
      whiteSente: both || (rules.reverse && s.whiteSente),
    };
  });
}

/** 남은 곳(비트)에서 `turn` 차례로 두 편이 끝까지 가장 좋게 둔 값(흑이 먼저 둔 곳 +크기, 백이 먼저 둔 곳 −크기) */
function playOut(
  spots: readonly CountSpot[],
  mask: number,
  turn: 1 | 2,
  memo: Map<number, number>,
): number {
  if (mask === 0) return 0;
  const key = mask * 2 + turn;
  const known = memo.get(key);
  if (known !== undefined) return known;
  let best = turn === 1 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  for (let i = 0; i < spots.length; i++) {
    if (!(mask & (1 << i))) continue;
    const s = spots[i] as CountSpot;
    const keep = turn === 1 ? s.blackSente : s.whiteSente;
    const next: 1 | 2 = keep ? turn : turn === 1 ? 2 : 1;
    const v =
      (turn === 1 ? s.size : -s.size) +
      playOut(spots, mask & ~(1 << i), next, memo);
    best = turn === 1 ? Math.max(best, v) : Math.min(best, v);
  }
  memo.set(key, best);
  return best;
}

/** 흑이 곳마다 그곳부터 둘 때 끝까지 둔 값(곳 차례) */
export function firstValues(
  spots: readonly CountSpot[],
  rules: CountRules = FULL_COUNT,
): number[] {
  const use = seen(spots, rules);
  const all = (1 << use.length) - 1;
  const memo = new Map<number, number>();
  return use.map(
    (s, i) =>
      s.size + playOut(use, all & ~(1 << i), s.blackSente ? 1 : 2, memo),
  );
}

/** 값이 가장 큰 곳들(곳 차례) */
export function bestSpots(
  spots: readonly CountSpot[],
  rules: CountRules = FULL_COUNT,
): number[] {
  const vals = firstValues(spots, rules);
  const top = Math.max(...vals);
  return vals.flatMap((v, i) => (v === top ? [i] : []));
}

/** 흑이 `first`부터 둘 때 두 편이 끝까지 가장 좋게 둔 차례(곳 번호와 둔 편, 같은 값이면 앞 곳) */
export function playLine(
  spots: readonly CountSpot[],
  first: number,
  rules: CountRules = FULL_COUNT,
): { spot: number; by: 1 | 2 }[] {
  const use = seen(spots, rules);
  const memo = new Map<number, number>();
  const line: { spot: number; by: 1 | 2 }[] = [{ spot: first, by: 1 }];
  let mask = ((1 << use.length) - 1) & ~(1 << first);
  let turn: 1 | 2 = (use[first] as CountSpot).blackSente ? 1 : 2;
  while (mask !== 0) {
    const target = playOut(use, mask, turn, memo);
    let pick = -1;
    for (let i = 0; i < use.length && pick < 0; i++) {
      if (!(mask & (1 << i))) continue;
      const s = use[i] as CountSpot;
      const keep = turn === 1 ? s.blackSente : s.whiteSente;
      const next: 1 | 2 = keep ? turn : turn === 1 ? 2 : 1;
      const v =
        (turn === 1 ? s.size : -s.size) +
        playOut(use, mask & ~(1 << i), next, memo);
      if (v === target) pick = i;
    }
    const s = use[pick] as CountSpot;
    line.push({ spot: pick, by: turn });
    mask &= ~(1 << pick);
    const keep = turn === 1 ? s.blackSente : s.whiteSente;
    turn = keep ? turn : turn === 1 ? 2 : 1;
  }
  return line;
}
