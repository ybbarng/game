/*
 * 오래 걸리는 수상전 여섯의 답이 정한 자리 밖까지 넣어도 그대로인지 본다(race-outside.test.ts와 같은 방법).
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-outside.strength.ts`
 */
import { pointName } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import type { Race } from "./race-outside-suite";
import {
  midgameFalse,
  playsOut,
  RACES_BY_BENCH,
  raceAnswers,
} from "./race-outside-table";
import { PUZZLE_SIZE } from "./study";

const races = BADUK_PUZZLE_SETS.flatMap(
  (s): readonly BadukPuzzle[] => s.puzzles,
).filter((p): p is Race => p.kind === "race" && RACES_BY_BENCH.includes(p.id));
const named = (points: readonly number[]) =>
  points.map((l) => pointName(l, PUZZLE_SIZE));

describe("오래 걸리는 수상전의 정한 자리 밖", () => {
  it.each(races.map((p) => [p.id, p] as const))(
    "%s: 흑이 이기는 첫 수는 문제가 아는 수뿐이고, 나머지는 백이 먼저 따낸다",
    (id, p) => {
      const started = performance.now();
      const { expected, black, open } = raceAnswers(p);
      const ms = Math.round(performance.now() - started);
      console.log(`${id}: 흑이 이김 ${named(black).join(" ")}, ${ms}ms`);
      expect(named(open)).toEqual([]);
      expect(named(black)).toEqual(named(expected));
    },
  );

  it.each(races.filter(playsOut).map((p) => [p.id, p] as const))(
    "%s: 끝까지 두는 도중에 화면이 말한 틀린 까닭은 밖까지 읽어도 참이다",
    (_id, p) => {
      expect(midgameFalse(p)).toEqual([]);
    },
  );
});
