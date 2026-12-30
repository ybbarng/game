/*
 * 기존 전술 여덟(포크~중간 수)과 둘째 묶음(갇힌 기물·길 비우기)의 문제 가운데 기물 셈 기준(docs/26 6절 「기존 전술 묶음 다시
 * 고르기」)에 걸린 문제를 다시 고른다.
 * 고르기 도구(`tactics-select-suite.ts` `candidateOf`·`replaceSome`)로 씨앗을 정한 무작위 판에서 후보를 모으고, 묶음의 남는 문제와
 * 대칭으로 같은 판·같은 정답 수를 빼고 묶음 전체의 가장 센 지름길이 가장 작아지게 고른다. 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-reselect.strength.ts`로
 * 돈다. 기본은 문제 판을 고를 때 쓴 범위(`USED`)이고, 그대로 돌리면 고른 판이 문제 판과 같다.
 * SELECT_TACTICS·SELECT_SEEDS·SELECT_BOARDS 환경 변수로 범위를 바꿀 수 있다.
 */
import { appendFileSync } from "node:fs";
import { legalMoves, moveToSan, parseFen } from "@game/chess-engine";
import { describe, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { deepReader, pickDeep } from "./tactic-deep-suite";
import { cleanProblems } from "./tactic-gain";
import type { Tactic } from "./tactics";
import {
  branchOf,
  findCandidates,
  replaceSome,
  type TacticCandidate,
} from "./tactics-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

/** 진행 줄: vitest는 시험이 끝나야 console을 보여 주므로 SELECT_PROGRESS 파일에도 바로 적는다 */
function progress(text: string) {
  console.log(text);
  if (process.env.SELECT_PROGRESS)
    appendFileSync(
      process.env.SELECT_PROGRESS,
      `${new Date().toISOString()} ${text}\n`,
    );
}

/** `start`부터 `count`개의 씨앗 */
const seedsFrom = (start: number, count: number) =>
  Array.from({ length: count }, (_, i) => start + i);

/**
 * 다시 고른 문제(바꾸기 전 번호)와 그때 쓴 씨앗·씨앗마다 판 수. 시간 상한(전술마다 18분)에 멈춘 전술은 마지막 씨앗에서 읽은 판 수를
 * `last`에 적어 두어, 그대로 돌리면 같은 판을 읽고 같은 문제를 고른다(2026-12-13 실행). `allow`는 깔끔한 판 기준 가운데 봐주는
 * 흠(정규식 글)이고, 깔끔한 후보가 모자랄 때만 흠이 적은 후보부터 쓴다(이름 붙은 예외는 `tactics-old-sets.test.ts` `CLEAN_SKIPPED`)
 */
const USED: Partial<
  Record<
    Tactic,
    {
      replaced: string[];
      seeds: number[];
      boards: number;
      last?: number;
      allow?: string;
    }
  >
> = {
  fork: {
    replaced: ["fork-6"],
    seeds: seedsFrom(101, 9),
    boards: 30_000,
    last: 15_360,
  },
  pin: {
    replaced: ["pin-5", "pin-7"],
    seeds: seedsFrom(101, 10),
    boards: 30_000,
  },
  skewer: {
    replaced: ["skewer-2", "skewer-5", "skewer-6", "skewer-7"],
    seeds: seedsFrom(101, 10),
    boards: 30_000,
  },
  discovered: {
    replaced: ["discovered-2", "discovered-8", "discovered-6"],
    seeds: seedsFrom(101, 7),
    boards: 30_000,
    last: 26_624,
  },
  undermining: {
    replaced: ["undermining-7"],
    seeds: seedsFrom(101, 22),
    boards: 100_000,
    last: 81_920,
  },
  overload: {
    replaced: ["overload-4"],
    seeds: seedsFrom(101, 30),
    boards: 100_000,
  },
  // 사이에 끼우기: interference-4(Nf7+)는 2026-12-13 첫 실행(씨앗 101~160)에서 고른 판이었다(2026-12-30 뺌). 그 범위의 깔끔한 후보는 그것 하나뿐이라,
  // interference-1은 모양부터 짓는 판(bench `tactics-shaped.strength.ts`)에서 다시 골랐다(2026-12-14)
  intermezzo: {
    replaced: ["intermezzo-9", "intermezzo-4"],
    seeds: seedsFrom(101, 10),
    boards: 30_000,
  },
  trapped: {
    replaced: ["trapped-4"],
    seeds: seedsFrom(71, 10),
    boards: 300_000,
  },
  // 끝 탐색이 승급 위협 아래 조용한 체크까지 읽자 clearance-4(Qa5+)가 메이트로 드러났다. 고를 때 쓴 씨앗 51~58의 남은 후보는
  // 모두 「룩이 비키고 퀸이 씀」이라 갈래 상한(절반)에 걸려, 새 씨앗에서 고른다. 깔끔한 후보가 없었다
  clearance: {
    replaced: ["clearance-4"],
    seeds: [59, 60],
    boards: 300_000,
    allow: "공짜로 잡힘|전술과 상관없는 기물",
  },
};

/**
 * 깊은 읽기(`tactic-deep-suite.ts`)에 걸려 다시 고른 문제(2026-12-27, `DEEP=1`로 돌린다). 고른 후보마다 깊게 읽어, 걸리면 빼고
 * 다시 고른다. 위 `USED`가 고른 옛 discovered-4·intermezzo-2도 여기서 바뀌었다. 바꾼 문제는 새 번호를 받으므로(`puzzles.ts`
 * `no`) 두 목록의 `replaced`에는 지금 번호를 적는다
 */
const DEEP_USED: typeof USED = {
  // discovered-8은 씨앗 201~205에서 골랐다(`replaced`를 discovered-8로 두고 다시 돌리면 된다). 9번은 해설의 백 수까지 읽기 시작한 뒤
  // 바꾼 문제다
  discovered: {
    replaced: ["discovered-9"],
    seeds: seedsFrom(211, 6),
    boards: 30_000,
  },
  overload: {
    replaced: ["overload-9"],
    seeds: seedsFrom(201, 10),
    boards: 100_000,
  },
  // intermezzo-9는 씨앗 201~205에서 먼저 골랐다. 그때 함께 고른 판이 받기 뒤 읽기에 걸려, 씨앗을 늘려 10번을 다시 골랐다
  intermezzo: {
    replaced: ["intermezzo-10"],
    seeds: seedsFrom(201, 14),
    boards: 30_000,
  },
};
const DEEP = process.env.DEEP === "1";

const readDeep = deepReader(progress);

/** 깔끔한 판 기준에서 걸린 흠의 수(0이면 깔끔한 판) */
function flawCount(c: TacticCandidate): number {
  const pos = parseFen(c.fen);
  const move = legalMoves(pos).find((m) => moveToSan(pos, m) === c.solution);
  return move
    ? cleanProblems(pos, move, c.tactic, c.line).length
    : Number.POSITIVE_INFINITY;
}

/** 문제 자료를 후보 꼴로(남기는 문제) */
function asCandidate(
  tactic: Tactic,
  p: { fen: string; solution: string },
): TacticCandidate {
  const pos = parseFen(p.fen);
  const move = legalMoves(pos).find((m) => moveToSan(pos, m) === p.solution);
  return {
    tactic,
    fen: p.fen,
    solution: p.solution,
    line: ["", ""],
    branch: move ? branchOf(tactic, pos, move) : "",
  };
}

describe("기존 전술 묶음: 걸린 문제 다시 고르기", () => {
  it("전술마다 후보를 모아 바꿀 문제를 고른다", () => {
    const tactics = (process.env.SELECT_TACTICS?.split(",") ??
      Object.keys(DEEP ? DEEP_USED : USED)) as Tactic[];
    for (const t of tactics) {
      const used = (DEEP ? DEEP_USED : USED)[t];
      const replaced = process.env.SELECT_REPLACE
        ? process.env.SELECT_REPLACE.split(",")
        : (used?.replaced ?? []);
      // 피할 판: 다른 문제 모두(바꿀 자리에 지금 든 판은 빼야 그대로 돌렸을 때 같은 판을 다시 고른다)
      const allFens = CHESS_PUZZLE_SETS.flatMap((s) =>
        s.puzzles.flatMap((p) =>
          p.kind === "tactic" && !replaced.includes(p.id) ? [p.fen] : [],
        ),
      );
      const seeds = process.env.SELECT_SEEDS
        ? process.env.SELECT_SEEDS.split(",").map(Number)
        : (used?.seeds ?? [1]);
      const boards = Number(process.env.SELECT_BOARDS ?? used?.boards ?? 5_000);
      const set = CHESS_PUZZLE_SETS.find((s) => s.id === t);
      const kept = (set?.puzzles ?? [])
        .filter((p) => !replaced.includes(p.id))
        .map((p) => asCandidate(t, p));
      const stats: Record<string, number> = {};
      const all: TacticCandidate[] = [];
      // 시간 상한(분, 전술마다). 넘기면 그때까지 모은 후보로 고르고 「시간 상한에 멈춤」을 찍는다
      const deadline =
        Date.now() + Number(process.env.SELECT_LIMIT_MIN ?? 18) * 60_000;
      const allowRe = used?.allow ? new RegExp(used.allow) : null;
      for (const [i, seed] of seeds.entries()) {
        const last =
          !process.env.SELECT_SEEDS && i === seeds.length - 1 && used?.last;
        const found = findCandidates(
          t,
          seed,
          last || boards,
          stats,
          deadline,
          allowRe
            ? { clean: true, allow: (p) => allowRe.test(p) }
            : { clean: true },
        );
        all.push(...found);
        progress(
          `${t} 씨앗 ${seed}: 후보 ${found.length} (모두 ${all.length})`,
        );
        for (const c of found)
          progress(`후보 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")}`);
        if (Date.now() > deadline) {
          progress(`${t} 시간 상한에 멈춤`);
          break;
        }
      }
      for (const key of Object.keys(stats).sort())
        if (!key.includes("보기")) console.log(`단계 ${key}: ${stats[key]}`);
      for (const c of all)
        console.log(
          `후보 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
        );
      // 봐주는 흠이 있으면 깔끔한 후보만으로 먼저 고르고, 모자랄 때만 흠이 적은 후보부터 넓혀 쓴다
      const flaws = new Map(
        all.map((c) => [c.fen, allowRe ? flawCount(c) : 0]),
      );
      const limits = [...new Set(flaws.values())].sort((a, b) => a - b);
      let r = replaceSome(kept, [], replaced.length, allFens);
      for (const limit of limits) {
        const cands = all.filter((c) => (flaws.get(c.fen) ?? 0) <= limit);
        const pick = (left: readonly TacticCandidate[]) =>
          replaceSome(kept, left, replaced.length, allFens);
        r = (DEEP ? pickDeep(cands, pick, readDeep) : null) ?? pick(cands);
        if (r.cases.length === replaced.length) break;
      }
      console.log(
        `${t} 바꿀 ${replaced.length} 고름 ${r.cases.length} 묶음 지름길 ${r.worst.hits.toFixed(2)} (${r.worst.name})`,
      );
      for (const c of r.cases)
        console.log(
          `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
        );
    }
  });
});
