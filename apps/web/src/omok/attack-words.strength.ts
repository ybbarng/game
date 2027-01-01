/*
 * 공격 문제의 틀린 수 글이 닿는 판 모두, 둘 수 있는 모든 수에서 참인지(attack-words-suite.ts). 모두 20초쯤 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/attack-words.strength.ts`로
 * 돈다. 공격 문제의 판이나 틀린 수의 글을 고치면 돌린다.
 */
import { expect, it } from "vitest";

import { ATTACKS, checkReasons, spotsOf } from "./attack-words-suite";

declare const console: { log(...args: unknown[]): void };

it.each(ATTACKS)("$id: 틀린 수마다 말한 까닭이 참이다", (puzzle) => {
  const counts: Record<string, number> = {};
  for (const spot of spotsOf(puzzle)) {
    const checked = checkReasons(puzzle, spot);
    expect({ step: spot.step, wrong: checked.wrong }).toEqual({
      step: spot.step,
      wrong: [],
    });
    for (const [kind, n] of Object.entries(checked.counts))
      counts[kind] = (counts[kind] ?? 0) + n;
  }
  console.log(puzzle.id, JSON.stringify(counts));
});
