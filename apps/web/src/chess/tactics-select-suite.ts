// 문제 고르기 도구(bench `tactics-select.strength.ts`가 부른다. 화면·단위 시험은 쓰지 않는다): 전술 더하기 정적 전술 여섯의 판을
// 씨앗을 정한 무작위 판에서 찾고, 묶음마다 문제를 고른다(docs/26 6절 「전술 더하기 둘째 묶음」).
//
// 후보 판은 단위 시험(`tactics-more-c.test.ts`·`-d.test.ts`·`tactics-ideas.test.ts`)이 보는 조건을 모두 지난다.
// - 판: 규칙에 맞고(`setupProblems`), 기물 수는 승급 없이 처음 판에서 나올 수 있는 만큼, 비숍 둘은 서로 다른 색 칸, 처음부터
//   공짜로 노려진 흑 기물이 없다(`hangingAtStart`)
// - 정답: 그 전술 판정에만 걸리고(다른 전술 판정 열셋과 열린 길 없음), 해설에 쓴 사실이 판과 맞는다(`explainFacts`)
// - 개념 짝: 정답은 제 전술의 틀린 생각에 걸리고 다른 다섯 전술의 틀린 생각에는 걸리지 않는다(`tactics-ideas-suite.ts`)
// - 엔진: 세 수 앞과 잡기 끝까지 읽어 정답이 처음 판보다 폰 둘 이상 낫고, 메이트가 아니며, 다른 모든 수는 정답보다 폰 둘 이상 못하다.
//   기물 값만 센 탐색(`materialGain`)으로도 흑이 어떻게 받든 정답이 기물을 폰 둘 이상 얻는다(자리 값으로 기준을 채우지 않는다)
// 묶음 고르기는 수 겉모습 지름길(빼기 두 번까지) 가운데 가장 많이 맞히는 것의 기대값이 가장 작은 판들을 고른다. 거울 판(좌우를
// 뒤집은 판)과 기물 놓임이 같은 판은 한 묶음에 함께 넣지 않는다.
import { evaluate, MATE } from "@game/chess-ai";
import {
  type Cell,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  setupProblems,
  toFen,
} from "@game/chess-engine";

import {
  atMost,
  explainFacts,
  hangingAtStart,
  MATERIAL_MATE,
  materialGain,
  scoreAfter,
} from "./tactic-gain";
import { openedLines, shapesOf, tacticsOf } from "./tactics";
import {
  moveProblem,
  STATIC_TACTICS,
  type StaticTactic,
  TACTIC_MISTAKES,
  worstMoveShortcut,
} from "./tactics-ideas-suite";

/** 씨앗을 정한 난수(mulberry32) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 처음 판에서 나올 수 있는 기물 수(승급 없이) */
const START: Record<Exclude<Kind, "K">, number> = {
  Q: 1,
  R: 2,
  B: 2,
  N: 2,
  P: 8,
};
const KINDS = ["Q", "R", "R", "B", "B", "N", "N", "P", "P", "P"] as const;

/**
 * 전술마다 판에 꼭 놓는 기물(편마다, 그 밖의 기물은 무작위로 더한다). 무작위 판만으로는 끌어들이기·엑스레이·길 비우기·겹쳐
 * 노리기가 판 수십만에 하나 꼴이라 모양에 드는 기물을 먼저 놓는다
 */
export const KITS: Record<
  StaticTactic,
  { w: readonly Exclude<Kind, "K">[]; b: readonly Exclude<Kind, "K">[] }
> = {
  decoy: { w: ["N", "R"], b: ["Q", "R"] },
  xray: { w: ["R", "Q"], b: ["R", "N"] },
  trapped: { w: [], b: [] },
  clearance: { w: ["Q", "R", "N"], b: ["R", "Q"] },
  battery: { w: ["Q", "R", "B"], b: ["N", "B"] },
  desperado: { w: [], b: [] },
};

/** 무작위 판 하나(백 차례). `kit`의 기물을 먼저 놓는다. 규칙에 맞지 않거나 흑이 체크면 null */
export function randomBoard(
  rand: () => number,
  kit: (typeof KITS)[StaticTactic] = { w: [], b: [] },
): Position | null {
  const board: Cell[] = Array(64).fill("");
  const free = () => {
    for (;;) {
      const at = Math.floor(rand() * 64);
      if (board[at] === "") return at;
    }
  };
  board[free()] = "wK";
  board[free()] = "bK";
  for (const side of ["w", "b"] as const) {
    const forced = kit[side];
    const count =
      forced.length + 1 + Math.floor(rand() * (forced.length > 0 ? 3 : 5));
    const used: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      const kind = (forced[i] ??
        KINDS[Math.floor(rand() * KINDS.length)]) as Exclude<Kind, "K">;
      if ((used[kind] ?? 0) >= START[kind]) continue;
      let at = free();
      if (kind === "P")
        for (let tries = 0; at < 8 || at >= 56; tries++) {
          if (tries > 20) break;
          at = free();
        }
      if (kind === "P" && (at < 8 || at >= 56)) continue;
      board[at] = `${side}${kind}` as Cell;
      used[kind] = (used[kind] ?? 0) + 1;
    }
    const bishops = board.flatMap((c, i) =>
      c === `${side}B` ? [((i & 7) + (i >> 3)) % 2] : [],
    );
    if (bishops.length === 2 && bishops[0] === bishops[1]) return null;
  }
  const fen = `${toFen({ board, turn: "w", castling: "", ep: null, halfmove: 0, fullmove: 30 } as Position).split(" ")[0]} w - - 0 30`;
  const pos = parseFen(fen);
  // 문제는 어느 편도 체크가 아닌 판에서 시작한다(study.test.ts). 백이 체크면 체크를 푸는 수만 남아 전술 문제가 아니다
  if (
    setupProblems(pos).length > 0 ||
    inCheck(pos.board, "b") ||
    inCheck(pos.board, "w")
  )
    return null;
  return pos;
}

/** 판을 좌우로 뒤집은 판의 FEN 앞부분(같은 판을 두 번 세지 않으려고) */
export function mirrorKey(fen: string): string {
  return (fen.split(" ")[0] as string)
    .split("/")
    .map((row) => {
      const cells = row.replace(/\d/g, (d) => ".".repeat(Number(d)));
      return [...cells].reverse().join("");
    })
    .join("/");
}

/** 판의 FEN 앞부분을 칸 글자로 편 것 */
export const plainKey = (fen: string) =>
  (fen.split(" ")[0] as string).replace(/\d/g, (d) => ".".repeat(Number(d)));

/**
 * 정답 수 열쇠(체크 표시를 뺀 기보와, 좌우를 뒤집은 기보). 기물 놓임이 조금 달라도 같은 수로 같은 기물을 같은 자리에서 잡는
 * 판(예: 킹이 b7로 가 a8 나이트를 가두는 판 둘)은 사실상 같은 문제라 한 묶음에 함께 넣지 않는다
 */
export function answerKeys(solution: string): string[] {
  const plain = solution.replace(/[+#]/g, "");
  const flipped = plain.replace(/[a-h]/g, (f) =>
    String.fromCharCode(201 - f.charCodeAt(0)),
  );
  return [`수 ${plain}`, `수 ${flipped}`];
}

export interface TacticCandidate {
  tactic: StaticTactic;
  fen: string;
  solution: string;
}

/** 이 판에서 그 전술 문제가 되는 수(정답 하나). 조건은 머리 주석 */
export function candidateOf(
  tactic: StaticTactic,
  pos: Position,
  stats?: Record<string, number>,
): TacticCandidate | null {
  const stage = (name: string) => {
    if (stats)
      stats[`${tactic} ${name}`] = (stats[`${tactic} ${name}`] ?? 0) + 1;
  };
  if (inCheck(pos.board, "w") || inCheck(pos.board, "b")) return null;
  const moves = legalMoves(pos);
  const shaped = moves.filter((m) => shapesOf(tactic, pos, m).length > 0);
  if (shaped.length === 0) return null;
  stage("1 모양");
  if (shaped.length !== 1) return null;
  const move = shaped[0] as Move;
  const found = [...new Set(tacticsOf(pos, move).map((s) => s.tactic))];
  if (found.length !== 1 || found[0] !== tactic) return null;
  if (openedLines(pos, move).length > 0) return null;
  stage("2 한 전술");
  if (stats && (stats[`${tactic} 2 한 전술`] ?? 0) <= 12)
    stats[`${tactic} 2 보기 ${toFen(pos)} ${moveToSan(pos, move)}`] = 1;
  if (!TACTIC_MISTAKES[tactic].blind(pos, move)) return null;
  stage("3 제 틀린 생각");
  for (const other of STATIC_TACTICS)
    if (other !== tactic && TACTIC_MISTAKES[other].blind(pos, move)) {
      stage(`4x ${other}에 걸림`);
      return null;
    }
  stage("4 다른 틀린 생각");
  if (hangingAtStart(pos).length > 0) return null;
  if (explainFacts(pos, move, tactic).length > 0) return null;
  stage("5 공짜 기물·해설");
  const best = scoreAfter(pos, move);
  if (Math.abs(best) >= MATE / 2) return null;
  if (best - evaluate(pos.board, "w") < 200) return null;
  stage("6 폰 둘 얻음");
  for (const m of moves)
    if (m !== move && !atMost(pos, m, best - 200)) return null;
  stage("7 하나뿐");
  // 자리 값이 아니라 기물로 얻는다: 기물 값만 센 탐색에서도 흑이 어떻게 받든 폰 둘 이상이고, 메이트로 끝나지 않는다
  const gain = materialGain(pos, move);
  if (gain < 200 || gain >= MATERIAL_MATE / 2) return null;
  stage("8 기물로 얻음");
  return { tactic, fen: toFen(pos), solution: moveToSan(pos, move) };
}

/** 씨앗에서 판 `boards`개를 만들어 전술마다 후보를 모은다 */
export function findCandidates(
  tactic: StaticTactic,
  seed: number,
  boards: number,
  stats?: Record<string, number>,
): TacticCandidate[] {
  const rand = seeded(seed);
  const out: TacticCandidate[] = [];
  for (let i = 0; i < boards; i++) {
    const pos = randomBoard(rand, KITS[tactic]);
    if (!pos) continue;
    const c = candidateOf(tactic, pos, stats);
    if (c) out.push(c);
  }
  return out;
}

/** 후보 하나의 지름길 문제 */
const problemOf = (c: TacticCandidate) => {
  const pos = parseFen(c.fen);
  const move = legalMoves(pos).find(
    (m) => moveToSan(pos, m) === c.solution,
  ) as Move;
  return moveProblem(pos, move);
};

/**
 * 후보에서 `n`문제를 고른다: 거울 판·같은 놓임·같은 정답 수(`answerKeys`)를 빼고, 지름길 가운데 가장 많이 맞히는 것의 기대값이 가장 작아지게 하나씩 더한다.
 * 기준(n × 2/3 미만)을 지키는지는 `ok`. 후보가 모자라면 null
 */
export function selectSet(
  cands: readonly TacticCandidate[],
  n: number,
): {
  cases: TacticCandidate[];
  worst: { name: string; hits: number };
  ok: boolean;
} | null {
  const problems = new Map(cands.map((c) => [c.fen, problemOf(c)]));
  const chosen: TacticCandidate[] = [];
  const keys = new Set<string>();
  while (chosen.length < n) {
    let pick: TacticCandidate | null = null;
    let pickWorst = Number.POSITIVE_INFINITY;
    for (const c of cands) {
      if (
        keys.has(plainKey(c.fen)) ||
        keys.has(mirrorKey(c.fen)) ||
        answerKeys(c.solution).some((k) => keys.has(k))
      )
        continue;
      const worst = worstMoveShortcut(
        [...chosen, c].map(
          (x) => problems.get(x.fen) as ReturnType<typeof problemOf>,
        ),
      ).hits;
      if (worst < pickWorst) {
        pickWorst = worst;
        pick = c;
      }
    }
    if (!pick) return null;
    chosen.push(pick);
    keys.add(plainKey(pick.fen));
    keys.add(mirrorKey(pick.fen));
    for (const k of answerKeys(pick.solution)) keys.add(k);
  }
  const worst = worstMoveShortcut(
    chosen.map((x) => problems.get(x.fen) as ReturnType<typeof problemOf>),
  );
  return { cases: chosen, worst, ok: worst.hits < (n * 2) / 3 };
}
