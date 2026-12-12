/*
 * 전술 더하기 정적 전술 여섯의 문제 판 고르기(tactics-select-suite.ts)를 다시 센다. 무작위 판을 많이 읽어 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-select.strength.ts`로 돈다.
 * 전술마다 씨앗별로 판을 만들어 후보를 모으고 묶음을 골라 찍는다. SELECT_TACTICS·SELECT_SEEDS·SELECT_BOARDS 환경 변수로 범위를
 * 바꿀 수 있다. 기본은 문제 판을 고를 때 쓴 범위(`USED`)이고, 그대로 돌리면 고른 판이 문제 판과 같다(이 맥에서 갇힌 기물
 * 12분쯤, 길 비우기 55분쯤. 길 비우기는 여덟을 못 찾아 넷을 고른다). 묶음이 없는 전술은 docs/26 6절에 적은 씨앗을 넘겨 다시 센다.
 */
import { readFileSync } from "node:fs";
import { parseFen } from "@game/chess-engine";
import { describe, it } from "vitest";
import type { StaticTactic } from "./tactics-ideas-suite";

import {
  candidateOf,
  findCandidates,
  selectSet,
  type TacticCandidate,
} from "./tactics-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

/** 문제 판을 고를 때 쓴 씨앗과 씨앗마다 판 수 */
const USED: Partial<Record<StaticTactic, { seeds: number[]; boards: number }>> =
  {
    trapped: {
      seeds: [71, 72, 73, 74, 75, 76, 77, 78, 79, 80],
      boards: 300_000,
    },
    clearance: { seeds: [51, 52, 53, 54, 55, 56, 57, 58], boards: 300_000 },
  };

describe("전술 더하기 정적 전술 여섯: 문제 판 고르기", () => {
  it("전술마다 후보를 모아 묶음을 고른다", () => {
    const tactics = (process.env.SELECT_TACTICS?.split(",") ??
      Object.keys(USED)) as StaticTactic[];
    for (const t of tactics) {
      const seeds = process.env.SELECT_SEEDS
        ? process.env.SELECT_SEEDS.split(",").map(Number)
        : (USED[t]?.seeds ?? [1]);
      const boards = Number(
        process.env.SELECT_BOARDS ?? USED[t]?.boards ?? 20_000,
      );
      const stats: Record<string, number> = {};
      const all: TacticCandidate[] = [];
      // SELECT_FROM: 앞서 찍은 「후보 …」 줄 파일에서 후보를 다시 읽어 고르기만 한다
      if (process.env.SELECT_FROM)
        for (const line of readFileSync(process.env.SELECT_FROM, "utf8").split(
          "\n",
        )) {
          const m = line.match(/^후보 (\S+) (.+ w - - 0 30) (\S+)( .*)?$/);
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
      for (const c of all)
        console.log(
          `후보 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
        );
      for (const n of [8, 7, 6, 5, 4]) {
        const r = selectSet(all, n);
        console.log(
          `${t} ${n}문제: ${r ? `${r.worst.hits.toFixed(2)} ${r.ok ? "기준 안" : "기준 넘음"} (${r.worst.name})` : "후보 모자람"}`,
        );
        if (r?.ok) {
          for (const c of r.cases)
            console.log(
              `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
            );
          break;
        }
      }
    }
  });
});
