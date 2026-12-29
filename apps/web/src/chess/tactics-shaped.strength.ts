/*
 * 모양부터 짓는 판(shaped-boards.ts)으로 전술 문제 판을 찾고 고른다(docs/26 6절 「모양부터 짓는 판」). 판을 많이 읽어 단위 시험 밖에서
 * `SHAPED_TACTIC=clearance pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-shaped.strength.ts`
 * 로 한 전술씩 돈다.
 *
 * 후보는 고르기 도구(`candidateOf`)의 기준을 모두 지나고(깔끔한 판 기준 켬, 봐주는 흠 없음), 처음 판 값이 어느 쪽으로든 폰 셋을
 * 넘게 기울지 않은 판(`start-balance.ts`)이다. 기존 묶음은 바꿀 문제(`replace`)를 남는 문제와 함께 고르고(`replaceSome`), 묶음이
 * 없는 전술은 새 묶음을 고른다(`selectSet`으로 여덟부터 넷까지, 못 찾으면 바꿔 넣기 `climbSet`으로 여덟부터 넷까지(다시 시작
 * CLIMB_RESTARTS, 기본 200번), 그래도 못 찾으면 후보가 SEARCH_MAX(기본 40)개 이하일 때만 모든 조합 `searchSet`. 더 많으면 끝나지
 * 않아 건너뛰고 진행 기록에 남긴다). 기본은 2026-12-14·16에 돌린 범위(`USED`)다. 그대로 돌리면 사이에 끼우기·길 비우기·엑스레이는
 * 고른 판이 문제 판과 같고(엑스레이는 남긴 후보 `pool` 33개에서), 겹쳐 노리기는 문서에 적은 판 수·후보 수와 고르기 값을 다시
 * 낸다. 끌어들이기 묶음은 DEEP=1로 돌려야 나온다(docs/26 6절 「다른 체크가 있는 끌어들이기」). 기본인 체크가 아닌 끌어들이기는
 * 쓸 수 있는 후보가 없다. SHAPED_SEEDS·SHAPED_BOARDS로 범위를, SELECT_LIMIT_MIN(기본 20분)으로 시간 상한을, SEARCH_MAX로 모든 조합을 찾을 후보
 * 수 상한을 바꾼다. 진행은 SELECT_PROGRESS 파일에도 바로 적는다. 끌어들이기는 2026-12-16부터 체크가 아닌 끌어들이기 판 만들기로
 * 돌고(씨앗 하나에 10~15초라 110개면 20분 상한을 넘으니 SELECT_LIMIT_MIN=40으로), DECOY_CHECK=1이면 예전 판 만들기(체크로 내주기)와 그때 범위로 돈다.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { material } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  moveToSan,
  parseFen,
} from "@game/chess-engine";
import { describe, it } from "vitest";

import { ESCAPE_DECOY_POOL } from "./escape-decoy-pool-suite";
import { materialGain } from "./material-line";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { CHECK_DECOY, ESCAPE_DECOY, SHAPED } from "./shaped-boards";
import {
  lineDrifts,
  lineEndBalance,
  startBalance,
  tilted,
} from "./start-balance";
import { deepReader, pickDeep } from "./tactic-deep-suite";
import type { Tactic } from "./tactics";
import { STATIC_TACTICS, TACTIC_MISTAKES } from "./tactics-ideas-suite";
import {
  branchOf,
  candidateOf,
  climbSet,
  findCandidates,
  replaceSome,
  searchSet,
  selectSet,
  type TacticCandidate,
  variantBoard,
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

/** 한 전술을 돌린 범위와 할 일(`USED` 주석) */
interface Used {
  seeds: number[];
  boards: number;
  last?: number;
  replace?: string[];
  add?: number;
  /** 앞선 실행에서 찾은 후보 판(지금 고르기 도구로 다시 거른다) */
  pool?: readonly string[];
}

/**
 * 앞서 쓴 끌어들이기 판 만들기(체크로 내주기, `CHECK_DECOY`)의 범위: 헛체크를 늘 놓아 보고 놓였으면 흑이 잡을 수밖에 없는 체크로 둔
 * 2026-12-16 판 만들기로 판 8,461개·후보 104개, 「흑이 그 기물을 잡을 수밖에 없는 체크」 지름길이 모든 묶음을 n/n 맞혀 고르지 못한다
 * (docs/26 6절 「끌어들이기 묶음 고르기」)
 */
const CHECK_DECOY_USED: Used = { seeds: [101, 102, 103], boards: 200_000 };

/**
 * 비키면 메이트인 끌어들이기(2026-12-27)는 앞서 찾은 후보에서만 고른다. 그대로 돌리면 처음 고른 여덟이 나온다. 그 여덟은 깊은 읽기와
 * 「나이트가 아닌 기물로 하는 체크」 단서에 걸려 쓰지 않고, 지금 문제는 `DEEP_USED`에 있다. 새 후보까지 찾으려면 SHAPED_SEEDS로
 * 씨앗을 준다(그때는 `pool`을 쓰지 않는다)
 */
const ESCAPE_DECOY_USED: Used = {
  seeds: [],
  boards: 50_000,
  pool: ESCAPE_DECOY_POOL,
};

/**
 * 체크가 아닌 끌어들이기 판 만들기(`quietDecoyBoard`)의 범위(2026-12-16, docs/26 6절 「체크가 아닌 끌어들이기」): 씨앗 1~110 ×
 * 2천 번(돌린 범위와 결과는 그 절). `pool`은 판 만들기를 고치기 전 진단(씨앗
 * 1~60 × 2천 번)에서 찾은 후보 하나다(지금 판 만들기로는 씨앗으로 다시 낼 수 없어 판을 남긴다). 고르기 도구는 지나지만 처음 판이
 * 기운 판이라 빠진다
 */
const DECOY_USED: Used = {
  seeds: Array.from({ length: 110 }, (_, i) => i + 1),
  boards: 2_000,
  pool: ["6k1/5ppp/1K3ppP/1R3N2/8/3B4/5B2/7q"],
};

/**
 * 전술마다 쓴 씨앗·씨앗마다 판 수(판을 만들어 보는 횟수)와 할 일. `replace`는 바꿀 문제, `add`는 묶음에 더할 문제 수. 둘 다 없으면
 * 새 묶음을 고른다. 시간 상한에 멈춘 실행은 마지막 씨앗에서 만들어 본 횟수를 `last`에 적어, 그대로 돌리면 같은 판을 읽는다
 */
const USED: Partial<Record<Tactic, Used>> = {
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
    // clearance-4는 깔끔한 판을 못 찾았던 이름 붙은 예외, 나머지 넷은 4문제였던 묶음에 더한 문제(그때 5번은 깊은 읽기에 걸려
    // 2026-12-28 9번으로 바꿨다, 아래 `DEEP_USED`)
    replace: [
      "clearance-4",
      "clearance-9",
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
  // 체크가 아닌 끌어들이기(2026-12-16, docs/26 6절 「체크가 아닌 끌어들이기」). 씨앗마다 판을 2천 번 만든다
  decoy: DECOY_USED,
  // 씨앗 1~5로 찾은 후보 32개와 폰 칸을 늘 두는 판 만들기(2026-12-16)의 씨앗 31·32에서 찾은 후보 하나(맨 끝, 틀린 생각이 정답
  // 아닌 폰 수에도 걸림). 씨앗 2~5·31·32는 시간 상한에 멈췄거나 지금과 다른 판 만들기로 만들어 씨앗으로 다시 낼 수 없어 판을
  // 남긴다. 그대로 돌리면 하나씩 더하는 고르기가 개념 짝 조건을 지키는 후보로 시작해 엑스레이 묶음(xray-1~7)을 고른다(새 후보가
  // 맨 앞이든 맨 끝이든 같다)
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
      "3RR1n1/3n4/4q3/5Q1K/4Pr2/8/b2k1r2/8",
    ],
  },
  battery: { seeds: [1, 2, 3, 4, 5, 6], boards: 200_000 },
};

/**
 * 깊은 읽기(`tactic-deep-suite.ts`)에 걸려 다시 고른 문제(2026-12-27, `DEEP=1`로 돌린다). 고른 후보마다 깊게 읽어 걸리면 빼고
 * 다시 고른다. 두 묶음의 남은 후보는 이득을 얻고도 비기거나 지거나(판을 지을 때 흑을 얻을 기물만큼 앞서게 했다) 지름길·정답 겹침
 * 기준에 걸려 쓸 것이 없었다. 그래서 그 후보들을 조금씩 바꾼 판(`variantBoard`) 가운데 처음 기물 차가 `floor` 이상인 판에서
 * 찾는다. 바꾼 문제는 새 번호를 받으므로(`puzzles.ts` `no`) `replace`에는 지금 번호를 적는다
 */
const DEEP_USED: Partial<
  Record<Tactic, Used & { replace: string[]; floor?: number }>
> = {
  clearance: {
    // 첫 판은 씨앗 1에서 24분 동안 만든 판 5,334개의 후보 54개 가운데, 지름길 기준과 정답 겹침 기준을 함께 지키는 정답(Rg3+)의
    // 판이다. 시간으로 멈춰 씨앗 대신 판을 남긴다. 나머지 셋은 위 `USED`의 판에 백 기물을 하나둘 더한 판에서 골랐다(docs/26 6절 「깊은 읽기」의 「해설대로 두면 손해라 고친 문제」)
    replace: ["clearance-9", "clearance-10", "clearance-11", "clearance-12"],
    seeds: [],
    boards: 0,
    pool: [
      "8/8/8/5rr1/P5NK/4p2R/5N2/5bk1",
      "5b1N/5R2/P2q2Pk/8/K7/8/8/8",
      "7q/N4Q2/3N2n1/1KB1b1k1/7r/8/8/8",
      "k7/prRN4/4N3/1q6/8/2K5/8/8",
    ],
  },
  // 묶음의 지름길을 기준 안으로 줄이려고 바꾼 넷(docs/26 6절 「과부하·중간 수 다시 고르기」). 과부하 모양으로 지은 판과 그 판에서
  // 기물을 옮기거나 더한 판을 시간으로 끊어 모았고, 후보마다 다른 일곱 판과 함께 지름길을 셌다. 씨앗으로 다시 낼 수 없어 판을 남긴다
  overload: {
    replace: ["overload-10", "overload-11", "overload-12", "overload-13"],
    seeds: [],
    boards: 0,
    pool: [
      "2rk4/1Qb5/1nPn4/8/8/2P4K/7B/8",
      "8/4R2K/2B5/Nb6/8/1r2Pn2/3n4/3k4",
      "8/Q6R/2K5/8/1P1q4/5n2/5k1r/8",
      "3K4/5b2/P5Pn/8/6n1/7B/8/3k4",
    ],
  },
  // 같은 까닭으로 바꾼 하나. 무작위 판에서 찾은 중간 수 판의 기물을 옮기고 백 폰(h6)을 더한 판이다
  intermezzo: {
    replace: ["intermezzo-11"],
    seeds: [],
    boards: 0,
    pool: ["n7/1Kp5/7P/6Br/7Q/5k1r/8/8"],
  },
  // 끌어들이기 모두(docs/26 6절 「다른 체크가 있는 끌어들이기」). `ESCAPE_DECOY_POOL`의 판을 바탕으로 기물을 더하고 판을 돌리거나
  // 밀어 시간으로 끊어 모았다. 씨앗으로 다시 낼 수 없어 판을 남긴다
  decoy: {
    replace: Array.from({ length: 7 }, (_, i) => `decoy-${i + 1}`),
    seeds: [],
    boards: 0,
    pool: [
      "3b4/4q3/Kn6/5B2/5P2/7N/R7/7k",
      "k7/p3q3/B4p2/1R2N3/2KP4/8/6n1/8",
      "8/8/3Pq3/6KN/8/6R1/7k/7n",
      "1k6/p4q2/2R5/Kp6/2N5/3P4/8/8",
      "k7/8/NP1q4/7p/7p/8/B3K3/8",
      "5k2/6p1/p3R3/5K2/2q1N3/5P2/8/8",
      "3N2kn/3K1R2/1P2p3/2q5/8/8/8/8",
    ],
  },
  xray: { replace: ["xray-8"], seeds: [1], boards: 2_000_000, floor: -230 },
  // 기물을 얻고도 지던 문제를 바꾼 판. 지금 문제를 돌리고 밀고 기물을 더한 판을 시간으로 끊어 모아 골랐다
  undermining: {
    replace: ["undermining-9"],
    seeds: [],
    boards: 0,
    pool: ["4RK2/8/6R1/2P5/2n1r3/6nk/8/8"],
  },
  // 첫 판은 씨앗 11~13의 후보가 깊은 읽기에 모두 걸려, 씨앗 14~33을 60분 상한으로 돌려 골랐다(31에서 멈춤, 후보 73개). 나머지 둘은
  // 모양부터 짓는 판과 지금 문제를 돌리고 밀고 기물을 더한 판을 시간으로 끊어 모아 골랐다(docs/26 6절 「기물을 얻고도 지는 판
  // 바꾸기」). 씨앗으로 다시 낼 수 없어 판을 남긴다
  interference: {
    replace: ["interference-9", "interference-10", "interference-11"],
    seeds: [],
    boards: 0,
    pool: [
      "n4R2/7k/P7/8/4q3/1R6/5K2/8",
      "2n4R/4k3/2P5/8/6q1/8/3R4/4K3",
      "1n4R1/3k4/1P6/6P1/4pq2/8/8/2RK4",
    ],
  },
};
const DEEP = process.env.DEEP === "1";
const readDeep = deepReader(progress);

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
    // DECOY_CHECK=1: 앞서 쓴 끌어들이기 판 만들기(체크로 내주기)와 그때 범위로 docs/26의 숫자를 다시 낸다
    const checkDecoy = t === "decoy" && process.env.DECOY_CHECK === "1";
    // DECOY_ESCAPE=1: 비키면 메이트인 끌어들이기 판 만들기
    const escapeDecoy = t === "decoy" && process.env.DECOY_ESCAPE === "1";
    const base = checkDecoy
      ? CHECK_DECOY_USED
      : escapeDecoy
        ? ESCAPE_DECOY_USED
        : USED[t];
    const deep = DEEP ? DEEP_USED[t] : undefined;
    const used: Used | undefined = deep ?? base;
    // 바꿀 바탕 판: 앞서 찾은 후보 가운데 지금 다른 문제로 쓰는 판은 뺀다(거의 같은 문제가 둘이 되지 않게)
    const shipped = CHESS_PUZZLE_SETS.flatMap((s) =>
      s.puzzles.flatMap((p) =>
        p.kind === "tactic" && !deep?.replace.includes(p.id) ? [p.fen] : [],
      ),
    );
    const bases = (USED[t]?.pool ?? [])
      .map((f) => `${f} w - - 0 30`)
      .filter((f) => !shipped.includes(f))
      .map((f) => parseFen(f));
    const variant = (rand: () => number, least: number) => {
      const pos = variantBoard(rand, bases);
      return pos && material(pos.board, "w") >= least ? pos : null;
    };
    const floor = deep?.floor;
    const make =
      floor !== undefined
        ? (rand: () => number) => variant(rand, floor)
        : checkDecoy
          ? CHECK_DECOY
          : escapeDecoy
            ? ESCAPE_DECOY
            : SHAPED[t];
    const seeds =
      process.env.SHAPED_SEEDS && process.env.SHAPED_SEEDS !== "none"
        ? process.env.SHAPED_SEEDS.split(",").map(Number)
        : (used?.seeds ?? []);
    // 남긴 판만 다시 보는 전술(씨앗 없음, 중간 수)은 판 만들기가 없어도 된다
    if (!used || (!make && seeds.length > 0))
      throw new Error(`모양 판 만들기가 없는 전술: ${t}`);
    const boards = Number(process.env.SHAPED_BOARDS ?? used.boards);
    const deadline =
      Date.now() + Number(process.env.SELECT_LIMIT_MIN ?? 20) * 60_000;
    const stats: Record<string, number> = {};
    const all: TacticCandidate[] = [];
    let made = 0;
    const counting = (rand: () => number) => {
      const pos = make?.(rand) ?? null;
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
      const pick = (left: readonly TacticCandidate[]) =>
        replaceSome(kept, left, replaced.length + (used.add ?? 0), avoid);
      const r = (DEEP ? pickDeep(all, pick, readDeep) : null) ?? pick(all);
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
    const staticTactic = STATIC_TACTICS.find((s) => s === t);
    const mistake = staticTactic ? TACTIC_MISTAKES[staticTactic] : undefined;
    const elsewhere = new Set(
      all.flatMap((c) => {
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
    const needText = (cases: readonly TacticCandidate[]) =>
      need(cases) ? "개념 짝 조건 지킴" : "개념 짝 조건 못 지킴";
    // 첫 문제는 개념 짝 조건을 지키는 후보에서 고른다(그런 후보가 드물면 후보 차례에 따라 조건을 못 지키는 묶음을 고르던 것을 막음,
    // 2026-12-16 엑스레이). 지킬 후보가 없으면 조건 없이 고른다(값만 찍고 묶음은 고르지 않는다)
    const start =
      elsewhere.size > 0
        ? (c: TacticCandidate) => elsewhere.has(c.fen)
        : undefined;
    for (const n of [8, 7, 6, 5, 4]) {
      const r = selectSet(all, n, start);
      progress(
        `${t} ${n}문제: ${r ? `지름길 ${r.worst.hits.toFixed(2)} ${r.ok ? "기준 안" : "기준 넘음"} (${r.worst.name}) · ${needText(r.cases)}` : "후보 모자람"}`,
      );
      if (r?.ok && need(r.cases)) {
        for (const c of r.cases)
          progress(
            `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
          );
        return;
      }
    }
    // 개념 짝 조건을 지킬 후보가 하나도 없으면 어떤 묶음도 고를 수 없다(모든 조합을 찾지 않는다, 후보가 많으면 오래 걸린다)
    if (elsewhere.size === 0) {
      progress(`${t} 개념 짝 조건을 지킬 후보가 없어 묶음을 고를 수 없음`);
      return;
    }
    // 바꿔 넣기로 찾는다(`climbSet`, 여덟부터 넷까지 처음 찾은 가장 큰 묶음). 하나씩 더하는 고르기는 첫 판을 가리지 못한다(2026-12-16)
    for (const n of [8, 7, 6, 5, 4]) {
      const r = climbSet(
        all,
        n,
        need,
        Number(process.env.CLIMB_RESTARTS ?? 200),
      );
      progress(
        `${t} 바꿔 넣기 ${n}문제(지름길·개념 짝): ${r ? `${r.worst.hits.toFixed(2)} ${r.ok ? "기준 안" : "기준 넘음"} (${r.worst.name})` : "못 찾음"}`,
      );
      if (r?.ok) {
        for (const c of r.cases)
          progress(
            `  고름 ${t} ${c.fen} ${c.solution} ${c.line.join(" ")} (${c.branch})`,
          );
        return;
      }
    }
    // 모든 조합은 후보가 많으면 끝나지 않는다(끌어들이기 후보 173개 가운데 58개로도 넷을 15분 안에 다 찾지 못함, 2026-12-14).
    // 후보가 SEARCH_MAX(기본 40)를 넘으면 찾지 않는다
    const searchMax = Number(process.env.SEARCH_MAX ?? 40);
    if (all.length > searchMax) {
      progress(
        `${t} 후보 ${all.length}개가 ${searchMax}개를 넘어 모든 조합은 찾지 않음`,
      );
      return;
    }
    // 하나씩 더하는 고르기가 못 찾으면 모든 조합으로 넷부터 늘려 가며 찾고, 두 조건을 지키는 가장 큰 묶음을 고른다(`searchSet`)
    let found: ReturnType<typeof searchSet> = null;
    for (let n = 4; n <= 8; n++) {
      const r = searchSet(all, n, need);
      progress(
        `${t} 모든 조합 ${n}문제(지름길·개념 짝): ${r ? `${r.worst.hits.toFixed(2)} 기준 안 (${r.worst.name})` : "두 조건을 함께 지키는 묶음 없음"}`,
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
