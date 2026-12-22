/*
 * 시험 도우미: 못 본 카드를 놓을 수 있는 방법을 모두 늘어놓아 센다. 조합 공식(card-odds.ts)을 쓰지 않는다. 마이티와 하트의 확률 단원이
 * 함께 쓰고, 카드마다 갈 수 있는 자리를 정하는 것은 게임마다의 도우미(엔진 규칙)가 한다.
 *
 * 카드를 한 장씩 놓으며 자리마다 남은 장수를 맞춘다. 남은 장수가 같은 것은 한데 모아 세므로, 방법이 몇조 가지여도 빠짐없이 센
 * 값이 바로 나온다.
 */
import type { Card } from "@game/mighty-engine";

/** 자리마다 찾는 카드 */
export type Found = readonly (readonly Card[])[];

export interface Places {
  /** 못 본 카드마다 갈 수 있는 자리 */
  readonly places: ReadonlyMap<Card, readonly number[]>;
  /** 자리마다 놓을 장수 */
  readonly sizes: readonly number[];
}

/** 될 수 있는 방법의 수와, 그 가운데 찾는 카드가 `ok`대로 놓인 방법의 수 */
export function countDeals(
  { places, sizes }: Places,
  watch: (card: Card) => boolean,
  ok: (found: Found) => boolean,
): { hits: bigint; all: bigint } {
  // 찾는 카드부터 놓고 나머지를 뒤에 놓는다. 나머지는 자리별 남은 장수만 보면 되어 같은 것끼리 모인다
  const cards = [...places.keys()];
  const rest = cards.filter((c) => !watch(c));
  const known = new Map<string, bigint>();
  const fill = (i: number, left: readonly number[]): bigint => {
    const card = rest[i];
    if (card === undefined) return 1n;
    const key = `${i}:${left.join()}`;
    const seen = known.get(key);
    if (seen !== undefined) return seen;
    let ways = 0n;
    for (const to of places.get(card) ?? [])
      if ((left[to] ?? 0) > 0)
        ways += fill(
          i + 1,
          left.map((n, s) => (s === to ? n - 1 : n)),
        );
    known.set(key, ways);
    return ways;
  };
  const watched = cards.filter(watch);
  const total = { hits: 0n, all: 0n };
  const place = (i: number, left: readonly number[], found: Found): void => {
    const card = watched[i];
    if (card === undefined) {
      const ways = fill(0, left);
      total.all += ways;
      if (ok(found)) total.hits += ways;
      return;
    }
    for (const to of places.get(card) ?? [])
      if ((left[to] ?? 0) > 0)
        place(
          i + 1,
          left.map((n, s) => (s === to ? n - 1 : n)),
          found.map((f, s) => (s === to ? [...f, card] : f)),
        );
  };
  place(
    0,
    sizes,
    sizes.map(() => []),
  );
  return total;
}
