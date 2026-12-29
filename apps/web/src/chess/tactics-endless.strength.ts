/*
 * 기물을 얻는 전술 문제마다 흑이 체크만 이어 비기는 자리가 있는지 센다(`tactic-endless-suite.ts`).
 * `UPDATE=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-endless.strength.ts`가
 * 모든 문제를 다시 세어 기록(`tactics-endless-checked.json`)을 고치고, 그냥 돌리면 기록과 같은지 본다. `ONLY`에 번호를 주면 그것만 센다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { shownMoves } from "./tactic-deep-suite";
import {
  ENDLESS_BOARDS,
  type EndlessRead,
  endlessRead,
} from "./tactic-endless-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const FILE = fileURLToPath(
  new URL("./tactics-endless-checked.json", import.meta.url),
);

interface EndlessCase extends EndlessRead {
  id: string;
  fen: string;
  solution: string;
  shown: string[];
}

const only = process.env.ONLY?.split(",");
const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" ? [p] : [],
);

describe("기물을 얻는 전술 문제: 끝없는 체크", () => {
  it("문제마다 정답 뒤, 해설의 수 뒤, 흑의 받기마다 센다", () => {
    const kept = new Map(
      (JSON.parse(readFileSync(FILE, "utf8")) as EndlessCase[]).map((c) => [
        c.id,
        c,
      ]),
    );
    for (const p of puzzles) {
      if (only && !only.includes(p.id)) continue;
      const from = Date.now();
      const now: EndlessCase = {
        id: p.id,
        fen: p.fen,
        solution: p.solution,
        shown: shownMoves(p).map((l) => l.join(" ")),
        ...endlessRead(p, shownMoves(p), ENDLESS_BOARDS),
      };
      console.log(
        `${p.id} ${p.solution} 못 벗어남 [${now.held.join(", ")}] 모름 [${now.unknown.join(", ")}] 얻는 수 없음 [${now.quiet.join(", ")}] ${Date.now() - from}ms`,
      );
      if (process.env.UPDATE === "1") {
        kept.set(p.id, now);
        const all = puzzles.flatMap((q) => kept.get(q.id) ?? []);
        writeFileSync(FILE, `${JSON.stringify(all, null, 2)}\n`);
      } else expect(now).toEqual(kept.get(p.id));
    }
  });
});
