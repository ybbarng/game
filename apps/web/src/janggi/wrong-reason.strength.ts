/*
 * 기물을 얻거나 지키는 문제의 틀린 수마다 까닭을 모두 세어, 화면이 읽는 기록(wrong-reason-moves.json)과 같은지 본다.
 * 수가 천 개를 넘고 잃는 수는 일곱 걸음까지 읽어 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/wrong-reason.strength.ts`
 * 로 돈다(이 맥에서 30분쯤). 문제를 더하거나 까닭을 가리는 방법을 바꾸면 `UPDATE=1`을 주고 돌려 기록을 다시 쓴다.
 * 다시 쓸 때는 읽는 코드의 지문이 그대로면 판이 그대로인 문제의 기록을 두고 바뀐 문제만 센다. 지문이 다르면 모두 센다.
 * `UPDATE` 없이 돌리면 늘 모두 다시 세어 견준다.
 */
import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import CHECKED from "./wrong-reason-checked.json";
import { puzzleKey, reasonSourceHash } from "./wrong-reason-hash-suite";
import RECORDED from "./wrong-reason-moves.json";
import { isRead, reasonMoves } from "./wrong-reason-suite";

declare const process: { env: Record<string, string | undefined> };

it("적어 둔 까닭은 엔진으로 다시 센 것과 같다", () => {
  const puzzles = JANGGI_PUZZLE_SETS.flatMap(
    (s): readonly JanggiPuzzle[] => s.puzzles,
  ).filter(isRead);
  const update = process.env.UPDATE === "1";
  const source = reasonSourceHash();
  const before: Record<string, string> = CHECKED.puzzles;
  const recorded: Record<string, ReturnType<typeof reasonMoves>> = RECORDED;
  const fresh: string[] = [];
  const counted = Object.fromEntries(
    puzzles.map((p) => {
      const kept =
        update && CHECKED.source === source && before[p.id] === puzzleKey(p)
          ? recorded[p.id]
          : undefined;
      if (!kept) fresh.push(p.id);
      return [p.id, kept ?? reasonMoves(p)];
    }),
  );
  console.log(`새로 센 문제 ${fresh.length}/${puzzles.length}:`, ...fresh);
  const checked = {
    source,
    puzzles: Object.fromEntries(puzzles.map((p) => [p.id, puzzleKey(p)])),
  };
  if (update)
    for (const [file, value] of [
      ["./wrong-reason-moves.json", counted],
      ["./wrong-reason-checked.json", checked],
    ] as const)
      writeFileSync(
        new URL(file, import.meta.url),
        `${JSON.stringify(value, null, 2)}\n`,
      );
  else {
    expect(RECORDED).toEqual(counted);
    expect(CHECKED).toEqual(checked);
  }
});
