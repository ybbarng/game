/*
 * 모양부터 짓는 판(shaped-boards.ts)으로 전술 문제 판을 찾고 고른다(docs/26 6절 「모양부터 짓는 판」). 판을 많이 읽어 단위 시험 밖에서
 * `SHAPED_TACTIC=clearance pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-shaped.strength.ts`
 * 로 한 전술씩 돈다.
 *
 * 후보는 고르기 도구(`candidateOf`)의 기준을 모두 지나고(깔끔한 판 기준 켬, 봐주는 흠 없음), 처음 판 값이 어느 쪽으로든 폰 셋을
 * 넘게 기울지 않은 판(`start-balance.ts`)이다. 기존 묶음은 바꿀 문제(`replace`)를 남는 문제와 함께 고르고(`replaceSome`), 묶음이
 * 없는 전술은 새 묶음을 고른다(`selectSet`, 여덟부터 넷까지). 기본은 2026-12-14에 돌린 범위(`USED`)다. 사이에 끼우기·길 비우기는
 * 그대로 돌리면 고른 판이 문제 판과 같고, 묶음이 없는 끌어들이기·엑스레이·겹쳐 노리기는 문서에 적은 판 수·후보 수를 다시 낸다.
 * SHAPED_SEEDS·SHAPED_BOARDS로 범위를,
 * SELECT_LIMIT_MIN(기본 20분)으로 시간 상한을 바꾼다. 진행은 SELECT_PROGRESS 파일에도 바로 적는다.
 */
import { appendFileSync, readFileSync } from "node:fs";
import {
  applyMove,
  inCheck,
  legalMoves,
  moveToSan,
  parseFen,
} from "@game/chess-engine";
import { describe, it } from "vitest";

import { materialGain } from "./material-line";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { SHAPED } from "./shaped-boards";
import {
  lineDrifts,
  lineEndBalance,
  startBalance,
  tilted,
} from "./start-balance";
import type { Tactic } from "./tactics";
import { TACTIC_MISTAKES } from "./tactics-ideas-suite";
import {
  branchOf,
  candidateOf,
  findCandidates,
  replaceSome,
  searchSet,
  selectSet,
  type TacticCandidate,
} from "./tactics-select-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

function progress(text: string) {
  console.log(text);
  if (process.env.SELECT_PROGRESS)
    appendFileSync(
      process.env.SELECT_PROGRESS,
      `${new Date().toISOString()} ${text}\n`,
    );
}

/**
 * 전술마다 쓴 씨앗·씨앗마다 판 수(판을 만들어 보는 횟수)와 할 일. `replace`는 바꿀 문제, `add`는 묶음에 더할 문제 수. 둘 다 없으면
 * 새 묶음을 고른다. 시간 상한에 멈춘 실행은 마지막 씨앗에서 만들어 본 횟수를 `last`에 적어, 그대로 돌리면 같은 판을 읽는다
 */
const USED: Partial<
  Record<
    Tactic,
    {
      seeds: number[];
      boards: number;
      last?: number;
      replace?: string[];
      add?: number;
      /** 앞선 실행에서 찾은 후보 판(지금 고르기 도구로 다시 거른다) */
      pool?: string[];
    }
  >
> = {
  // 2026-12-14: 깔끔하고 기울지 않은 후보 19개, Bf3+를 고름
  interference: {
    seeds: [1, 2, 3],
    boards: 100_000,
    replace: ["interference-1"],
  },
  // 2026-12-14: 판 만들기를 고치며 세 번 돌린 후보(씨앗 1~6 × 20만 번은 흑 기물 보태기 전, 11~16은 무작위 보태기, 21~26은 기물
  // 값 보태기. 깔끔한 후보 108·41·25개 가운데 기울지 않은 것 2·2·12개). 판 만들기가 바뀌어 앞 두 실행은 씨앗으로 다시 낼 수 없어
  // 후보 판을 남긴다. 그대로 돌리면 이 열여섯을 다시 걸러(잡으며 비키는 셋은 빠지고, 수순이 무너지는 둘은 걸림) 같은 다섯을 고른다
  clearance: {
    seeds: [],
    boards: 0,
    // clearance-4는 깔끔한 판을 못 찾았던 이름 붙은 예외, clearance-5~8은 4문제였던 묶음에 더한 문제
    replace: [
      "clearance-4",
      "clearance-5",
      "clearance-6",
      "clearance-7",
      "clearance-8",
    ],
    pool: [
      "8/8/1n6/3r4/3NK3/3Q1R2/3q2rk/8",
      "5b1N/5R2/3q2Pk/8/K7/8/8/8",
      "8/6K1/1b6/q7/3r1N1r/6k1/3Q1R2/8",
      "5K2/8/1N6/8/2Q4b/k7/3q4/7r",
      "1KB5/8/8/8/8/r2nN2R/bnR5/k1b5",
      "7q/5Q2/3N2n1/1KB1b1k1/7r/8/8/8",
      "7k/5Rrp/3N4/6q1/8/5K2/8/8",
      "3Q4/6n1/5R1b/3K3k/5p2/6n1/8/r7",
      "8/K3B3/7r/6R1/8/8/1br5/2k5",
      "8/8/3K4/8/q7/2R5/1n1nN3/1k6",
      "8/8/8/5rr1/6NK/4pp1R/5N2/5bk1",
      "8/6R1/8/1P6/r5B1/8/7r/1K3n1k",
      "6bk/8/8/8/3R4/7K/1q1n4/6B1",
      "5k2/2N2n2/1B1bR3/6q1/8/p7/8/1K6",
      "5nbk/8/8/8/6RB/5K2/7q/8",
      "4rk2/3nN3/5pR1/3P1N2/5q2/3K4/8/8",
    ],
  },
  // 2026-12-14 실행 범위(묶음 없음의 근거 숫자, docs/26 6절): 끌어들이기는 판 169,960개에서 후보 0, 겹쳐 노리기는 판 43,752개에서
  // 후보 1. 끌어들이기는 주된 수순 기준을 정의대로 고친 뒤(`lineTells`) 같은 범위를 다시 돌려도 후보 0(기물 셈까지 3판, 셋 다 흑이
  // 잡지 않고 킹을 비켜도 같은 만큼 잃는 체크 내주기)
  decoy: { seeds: [1, 2, 3, 4, 5, 6], boards: 200_000 },
  // 2026-12-14 주된 수순 기준을 엑스레이 정의대로 고친 뒤(`tacticLine` `exempt`·`lineTells`, 고르기 도구 `gainProblems`) 씨앗 1(13만
  // 9천 번, 판 8,092개)·2(판 7,321개)·3(판 8,892개)·4(판 10,827개)를 22~23분 상한으로 돌려 찾은 기울지 않고 수순이 무너지지 않는
  // 후보 25개와, 씨앗 5(판 7,632개, 지키는 기물과 노린 기물 사이 빈칸으로 갈 백 기물을 반쯤 두는 판 만들기로 한 번 돌려 본 뒤
  // 되돌림)의 후보 7개, 모두 32개. 씨앗 2~5는 시간 상한에 멈췄거나 판 만들기가 달라 씨앗으로 다시 낼 수 없어 후보 판을 남긴다.
  // 지름길만 보면 모든 조합(`searchSet`)으로 다섯 문제까지 기준을 지키지만(25개 기준 3.00/5, 여섯은 없음), 32개 모두 틀린
  // 생각(흑 기물 너머 내 기물은 지킴으로 세지 않는다)이 정답에만 걸려 묶음 조건(`need`)을 지키는 묶음이 없다
  xray: {
    seeds: [],
    boards: 0,
    pool: [
      "1k4K1/8/5R2/Rnr2Q2/8/b3q3/8/8",
      "1n4R1/1rr3n1/1R6/B7/7P/8/8/1K4k1",
      "1n6/N7/8/2K1n3/2B1RQ2/2bq4/4b3/1k6",
      "2K5/8/R5b1/b3r1q1/8/6Q1/5B2/5k2",
      "2n2r2/1nR5/1r6/4k3/2B5/1R5K/8/8",
      "3K4/5B2/4R3/4r1r1/4bRp1/8/5bk1/8",
      "3R1b2/5r1r/2K5/5R2/4B3/8/8/3nk3",
      "3bQ3/8/2B1n1q1/3R3b/8/8/k4K2/8",
      "4K3/7k/b7/2n3B1/8/3nQ3/5q2/R5b1",
      "4b2R/7K/1r2r3/1k6/7n/4R3/3B4/8",
      "4b3/2bqQ3/k7/8/4R3/n1R5/2n2K2/8",
      "4k3/8/2Rb1rR1/2n5/7N/8/5r2/4K3",
      "4k3/R7/8/r6r/8/n7/R4Bn1/K7",
      "4nk2/8/4R3/R1r1b3/K3n3/8/8/8",
      "5r2/1R2nrR1/4N3/1K2p3/8/8/1n5k/8",
      "6b1/7k/5r2/6R1/8/K5n1/3B1q2/4Q3",
      "7R/4r2r/k5Nb/8/8/1n3K1R/8/8",
      "8/1R1rb3/3r4/N7/8/n7/k1n1R1K1/8",
      "8/1Rnr2Q1/5K2/8/8/1n1r4/8/2k5",
      "8/1n6/4r3/1K4k1/2B5/8/8/1Rn1rR2",
      "8/3b2R1/4q3/3k4/4n3/6bQ/8/3K2N1",
      "8/4Rb2/6k1/1R1rn3/1K6/8/8/8",
      "8/4n1R1/1r2q1b1/8/1k3B2/4Q3/8/4K3",
      "8/6R1/4r1r1/4BRb1/3K4/8/5n2/5k2",
      "8/6R1/6rr/6n1/6R1/6b1/1B6/K2k3n",
      "8/8/1bR5/6k1/1r6/3b4/2n5/1RK5",
      "8/8/3K4/6Q1/3n3B/k3q2p/3b4/2nR4",
      "8/K4k2/R2n4/8/3r4/8/1b3N2/n2R4",
      "8/R1rb3K/2r5/3R4/4P3/3nB3/2k5/8",
      "8/k2r4/8/p7/5R2/4K3/nR6/1b1q1Q2",
      "R1n5/8/8/8/2r5/1k6/8/n1rRK3",
      "bb6/8/2n1R1K1/8/2k1n3/8/r3r3/R3Q3",
    ],
  },
  battery: { seeds: [1, 2, 3, 4, 5, 6], boards: 200_000 },
};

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

describe("모양부터 짓는 판: 전술 문제 판 찾기", () => {
  it("한 전술의 후보를 모아 문제를 고른다", () => {
    const t = (process.env.SHAPED_TACTIC ?? "clearance") as Tactic;
    const used = USED[t];
    const make = SHAPED[t];
    if (!used || !make) throw new Error(`모양 판 만들기가 없는 전술: ${t}`);
    const seeds =
      process.env.SHAPED_SEEDS && process.env.SHAPED_SEEDS !== "none"
        ? process.env.SHAPED_SEEDS.split(",").map(Number)
        : used.seeds;
    const boards = Number(process.env.SHAPED_BOARDS ?? used.boards);
    const deadline =
      Date.now() + Number(process.env.SELECT_LIMIT_MIN ?? 20) * 60_000;
    const stats: Record<string, number> = {};
    const all: TacticCandidate[] = [];
    let made = 0;
    const counting = (rand: () => number) => {
      const pos = make(rand);
      if (pos) made++;
      return pos;
    };
    /** 후보 하나를 처음 판 값·묶음 소개 조건으로 거르고 찍는다 */
    const consider = (c: TacticCandidate) => {
      if (all.some((x) => x.fen === c.fen)) return;
      const value = startBalance(parseFen(c.fen));
      const pos = parseFen(c.fen);
      const move = legalMoves(pos).find(
        (m) => moveToSan(pos, m) === c.solution,
      );
      const gain = move ? materialGain(pos, move) : 0;
      // 길 비우기 묶음 소개는 비키는 기물이 체크한다고 말한다(`tactics-more-d.test.ts`)
      const told =
        t !== "clearance" ||
        (!!move && inCheck(applyMove(pos, move).board, "b"));
      const end = move ? lineEndBalance(pos, move, c.line) : null;
      const drift = lineDrifts(value, end);
      const ok = !tilted(value) && told && !drift;
      progress(
        `후보 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch}) 판 값 ${value} 수순 끝 ${end} 기물 이득 ${gain}${tilted(value) ? " 기운 판" : ""}${told ? "" : " 체크 아님"}${drift ? " 수순 무너짐" : ""}`,
      );
      if (ok) all.push(c);
    };
    // SELECT_FROM: 앞서 찍은 「후보 …」 줄(진행 파일)의 판을 지금 고르기 도구로 다시 걸러 함께 쓴다(판 만들기를 고치기 전에 찾은
    // 후보를 버리지 않으려고). 줄마다 `candidateOf`(깔끔한 판 기준 켬)를 다시 지나야 한다
    if (process.env.SELECT_FROM)
      for (const line of readFileSync(process.env.SELECT_FROM, "utf8").split(
        "\n",
      )) {
        const m = line.match(/후보 (\S+) (\S+ w - - 0 30) /);
        if (!m || m[1] !== t) continue;
        const again = candidateOf(t, parseFen(m[2] as string), undefined, {
          clean: true,
        });
        if (again) consider(again);
      }
    if (!process.env.SHAPED_SEEDS)
      for (const fen of used.pool ?? []) {
        const again = candidateOf(t, parseFen(`${fen} w - - 0 30`), undefined, {
          clean: true,
        });
        if (again) consider(again);
        else progress(`후보에서 빠짐 ${t} ${fen}`);
      }
    for (const [i, seed] of (process.env.SHAPED_SEEDS === "none"
      ? []
      : seeds
    ).entries()) {
      const last =
        !process.env.SHAPED_SEEDS && i === seeds.length - 1 && used.last;
      const found = findCandidates(
        t,
        seed,
        last || boards,
        stats,
        deadline,
        { clean: true },
        counting,
      );
      for (const c of found) consider(c);
      progress(`${t} 씨앗 ${seed}: 만든 판 ${made} 후보 ${all.length}`);
      if (Date.now() > deadline) {
        progress(`${t} 시간 상한에 멈춤`);
        break;
      }
    }
    for (const key of Object.keys(stats).sort())
      if (!key.includes("보기")) progress(`단계 ${key}: ${stats[key]}`);
    const set = CHESS_PUZZLE_SETS.find((s) => s.id === t);
    if (used.replace || used.add) {
      const replaced = used.replace ?? [];
      const avoid = CHESS_PUZZLE_SETS.flatMap((s) =>
        s.puzzles.flatMap((p) =>
          p.kind === "tactic" && !replaced.includes(p.id) ? [p.fen] : [],
        ),
      );
      const kept = (set?.puzzles ?? [])
        .filter((p) => !replaced.includes(p.id))
        .map((p) => asCandidate(t, p));
      const r = replaceSome(
        kept,
        all,
        replaced.length + (used.add ?? 0),
        avoid,
      );
      progress(
        `${t} 고름 ${r.cases.length}/${replaced.length + (used.add ?? 0)} 묶음 지름길 ${r.worst.hits.toFixed(2)}/${kept.length + r.cases.length} (${r.worst.name})`,
      );
      for (const c of r.cases)
        progress(
          `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
        );
      return;
    }
    // 묶음 판들 가운데 하나라도 틀린 생각이 정답 아닌 수에 걸려야 한다(술어가 정답만 골라 내지 않음, `tactics-ideas.test.ts`)
    const elsewhere = new Set(
      all.flatMap((c) => {
        const mistake = (TACTIC_MISTAKES as Partial<typeof TACTIC_MISTAKES>)[
          t as keyof typeof TACTIC_MISTAKES
        ];
        const pos = parseFen(c.fen);
        return mistake &&
          legalMoves(pos).some(
            (m) => moveToSan(pos, m) !== c.solution && mistake.blind(pos, m),
          )
          ? [c.fen]
          : [];
      }),
    );
    progress(`${t} 틀린 생각이 정답 아닌 수에도 걸리는 후보 ${elsewhere.size}`);
    const need = (cases: readonly TacticCandidate[]) =>
      cases.some((c) => elsewhere.has(c.fen));
    for (const n of [8, 7, 6, 5, 4]) {
      const r = selectSet(all, n);
      const ok = !!r?.ok && need(r.cases);
      progress(
        `${t} ${n}문제: ${r ? `${r.worst.hits.toFixed(2)} ${ok ? "기준 안" : "기준 넘음"} (${r.worst.name})` : "후보 모자람"}`,
      );
      if (r && ok) {
        for (const c of r.cases)
          progress(
            `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
          );
        return;
      }
    }
    // 하나씩 더하는 고르기가 못 찾으면 모든 조합으로 넷부터 늘려 가며 찾고, 기준을 지키는 가장 큰 묶음을 고른다(`searchSet`)
    let found: ReturnType<typeof searchSet> = null;
    for (let n = 4; n <= 8; n++) {
      const r = searchSet(all, n, need);
      progress(
        `${t} 모든 조합 ${n}문제: ${r ? `${r.worst.hits.toFixed(2)} 기준 안 (${r.worst.name})` : "기준을 지키는 묶음 없음"}`,
      );
      if (!r) break;
      found = r;
    }
    for (const c of found?.cases ?? [])
      progress(
        `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
      );
  });
});
