/*
 * 전술 더하기 정적 전술 여섯의 문제 판 고르기(tactics-select-suite.ts)를 다시 센다. 무작위 판을 많이 읽어 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-select.strength.ts`로 돈다.
 * 전술마다 씨앗별로 판을 만들어 후보를 모으고 묶음을 골라 찍는다. SELECT_TACTICS·SELECT_SEEDS·SELECT_BOARDS 환경 변수로 범위를
 * 바꿀 수 있다(기본은 문제 판을 고를 때 쓴 범위).
 */
import { readFileSync } from "node:fs";
import { parseFen } from "@game/chess-engine";
import { describe, it } from "vitest";
import { STATIC_TACTICS, type StaticTactic } from "./tactics-ideas-suite";

import {
  candidateOf,
  findCandidates,
  selectSet,
  type TacticCandidate,
} from "./tactics-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

describe("전술 더하기 정적 전술 여섯: 문제 판 고르기", () => {
  it("전술마다 후보를 모아 묶음을 고른다", () => {
    const tactics = (process.env.SELECT_TACTICS?.split(",") ??
      STATIC_TACTICS) as StaticTactic[];
    const seeds = (process.env.SELECT_SEEDS ?? "1").split(",").map(Number);
    const boards = Number(process.env.SELECT_BOARDS ?? "20000");
    for (const t of tactics) {
      const stats: Record<string, number> = {};
      const all: TacticCandidate[] = [];
      // SELECT_FROM: 앞서 찍은 「후보 …」 줄 파일에서 후보를 다시 읽어 고르기만 한다
      if (process.env.SELECT_FROM)
        for (const line of readFileSync(process.env.SELECT_FROM, "utf8").split(
          "\n",
        )) {
          const m = line.match(/^후보 (\S+) (.+ w - - 0 30) (\S+)$/);
          // 지금 판정으로 다시 거른다(판정을 고친 뒤에도 옛 후보를 쓸 수 있게)
          const again =
            m && m[1] === t ? candidateOf(t, parseFen(m[2] as string)) : null;
          if (again && !all.some((c) => c.fen === again.fen)) all.push(again);
        }
      for (const seed of process.env.SELECT_FROM ? [] : seeds) {
        const found = findCandidates(t, seed, boards, stats);
        all.push(...found);
        console.log(`${t} 씨앗 ${seed}: 후보 ${found.length}`);
      }
      for (const key of Object.keys(stats).sort())
        console.log(`단계 ${key}: ${stats[key]}`);
      for (const c of all) console.log(`후보 ${t} ${c.fen} ${c.solution}`);
      for (const n of [8, 7, 6, 5, 4]) {
        const r = selectSet(all, n);
        console.log(
          `${t} ${n}문제: ${r ? `${r.worst.hits.toFixed(2)} ${r.ok ? "기준 안" : "기준 넘음"} (${r.worst.name})` : "후보 모자람"}`,
        );
        if (r?.ok) {
          for (const c of r.cases)
            console.log(`  고름 ${t} ${c.fen} ${c.solution}`);
          break;
        }
      }
    }
  });
});
