/*
 * 시험 도우미: 내 화면이 똑같은 판을 모두 늘어놓아 확률을 센다. 단원의 셈(odds-quiz.ts)과 조합 공식(card-odds.ts)을 쓰지 않는다.
 *
 * 못 본 카드마다 갈 수 있는 자리는 엔진 규칙으로 정하고(void-worlds-suite.ts), 카드를 한 장씩 놓으며 자리마다 남은 장수를 맞춘다.
 * 남은 장수와 지금까지 본 것(`track`)이 같은 판은 한데 모아 세므로, 판이 몇조 가지여도 빠짐없이 센 값이 바로 나온다.
 */
import type { Card } from "@game/mighty-engine";

import type { RecordGame } from "./mighty-record";
import { BURIED, Worlds } from "./void-worlds-suite";

/** 자리마다(`BURIED`까지) 찾는 카드 */
export type Found = readonly (readonly Card[])[];

/** 될 수 있는 판의 수와, 그 가운데 찾는 카드가 `ok`대로 놓인 판의 수 */
export function countWorlds(
  game: RecordGame,
  watch: (card: Card) => boolean,
  ok: (found: Found) => boolean,
): { hits: bigint; all: bigint } {
  const worlds = new Worlds(game);
  const { places, sizes } = worlds;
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
    Array.from({ length: BURIED + 1 }, () => []),
  );
  return total;
}
