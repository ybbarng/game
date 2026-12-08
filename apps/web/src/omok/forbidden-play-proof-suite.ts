// 시험 도우미(시험·bench에서만 불러 쓴다): 「금지로 이기기(백)」·「금지에서 빠져나오기(흑)」 문제를 엔진으로 증명한다.
// 판마다 몇 초~몇십 초가 걸려 bench(forbidden-play.strength.ts)가 돌리고 결과를 forbidden-play-proof.json에 남긴다.
// 단위 시험(study-forbidden-play.test.ts)은 기록이 지금 문제·지금 소스로 만든 것이고 걸림이 없는지 본다.
//
// 실패는 연습 판정과 같은 함수로 센다: 상대(컴퓨터)의 모든 둘 수 있는 응수마다 내가 바른 수(`firstWins`의 첫 수)를 두고
// 그 수를 연습 판정 `judgeMove`에 물어, 「틀렸다」가 나오거나 정해진 수 안에 다섯으로 끝나지 않으면 실패 하나다.
// 실패가 0이면 연습에서 상대가 어떻게 받아도 바른 수순대로 두면 이긴다.
import {
  type Cell,
  legalMoves,
  other,
  pointName,
  type Stone,
  threatWinLength,
} from "@game/omok-engine";

import type { OmokPuzzle } from "./puzzles";
import {
  escapeThreatLine,
  firstWins,
  forbiddenPlayKills,
  judgeMove,
  mainLine,
  meOf,
  puzzleState,
  variantOf,
} from "./study";

type Attack = Extract<OmokPuzzle, { kind: "attack" }>;

const placed = (board: readonly Cell[], at: number, stone: Stone): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

export interface ForbiddenPlayProof {
  /** 문제 번호와 판(돌)과 정답. 하나라도 바뀌면 기록이 낡았다 */
  key: string;
  /** 정해진 수 안에 이기는 첫 수(정답 하나여야 한다) */
  firsts: string[];
  /** 한 수 적게 이기는 첫 수(없어야 한다) */
  faster: string[];
  /** 상대 응수마다 바른 수를 두며 본 판 수(내 차례 판) */
  nodes: number;
  /** 실패 수(연습 판정이 틀렸다고 했거나 정해진 수 안에 끝나지 않은 갈래) */
  failures: number;
  /** 흑에게 금지가 없는 규칙(자유)이면 백이 같은 수 안에 이기나(이기면 안 된다). 빠져나오기는 백의 노림을 본다 */
  winsWithoutForbidden: boolean;
  /** 해설이 짚는 금지 자리마다: 흑이 그 자리에 둘 수 있었다면 백의 공격이 막히나(막혀야 한다) */
  kills: {
    at: string;
    reason: string;
    /** 그 금지를 만든 백 수 */
    by: string;
    kind: string;
    blockedIfPlayable: boolean;
  }[];
  /** 빠져나오기: 흑이 쉬면 백이 이기는 가장 짧은 수(`escape`와 같아야 한다) */
  threat?: number | null;
  /**
   * 빠져나오기: 정답이 아닌 첫 수 가운데, 그 뒤 백이 넷과 셋 위협으로 `escape`+1수 안에 이기지 못하는 수(알림용, 걸림 아님).
   * 정답은 「이기는 첫 수」로 하나뿐이고, 이 수들은 정해진 수 안에 이기지 못해 연습에서 틀린 수다
   */
  safe?: string[];
  /** 걸림(위 조건 가운데 어긋난 것) */
  problems: string[];
}

export const proofKey = (p: Attack) =>
  `${p.id}|${p.black.join(",")}|${p.white.join(",")}|${p.solution}|${p.moves}`;

/** 내 차례 판에서 바른 수를 두고, 상대의 모든 응수에 대해 이어 본다 */
function walk(
  p: Attack,
  board: readonly Cell[],
  step: number,
  memo: Map<string, number>,
  count: { nodes: number },
): number {
  const key = `${board.join("")}${step}`;
  const known = memo.get(key);
  if (known !== undefined) return known;
  count.nodes++;
  const me = meOf(p);
  const left = p.moves - step;
  const move = firstWins(p, board, left)[0];
  let failures = 0;
  if (move === undefined || left <= 0) failures = 1;
  else {
    const verdict = judgeMove(p, board, move, step);
    if (verdict === "wrong") failures = 1;
    else if (verdict === "next") {
      const after = placed(board, move, me);
      const foe = other(me);
      for (const r of legalMoves(after, foe, variantOf(p)))
        failures += walk(p, placed(after, r, foe), step + 1, memo, count);
    }
  }
  memo.set(key, failures);
  return failures;
}

/** 흑이 `at`에 둘 수 있다고 치고(금지를 무시하고) 두었을 때 백이 남은 수 안에 이기나 */
function whiteWinsWithBlack(
  board: readonly Cell[],
  at: number,
  left: number,
  p: Attack,
): boolean {
  return threatWinLength(placed(board, at, 1), 2, variantOf(p), left) !== null;
}

/** 빠져나오기: 정답이 아닌 흑 첫 수 가운데 백이 `escape`+1수 안에 위협으로 이기지 못하는 수 */
function safeOthers(p: Attack, start: readonly Cell[]): string[] {
  const variant = variantOf(p);
  const limit = (p.escape ?? 0) + 1;
  return legalMoves(start, 1, variant)
    .filter((m) => pointName(m) !== p.solution)
    .flatMap((m) => {
      try {
        return threatWinLength(placed(start, m, 1), 2, variant, limit) === null
          ? [pointName(m)]
          : [];
      } catch {
        // 읽기 상한을 넘으면 백이 이기는지 모른다고 적는다.
        return [`${pointName(m)}(모름)`];
      }
    });
}

/** 문제 하나를 증명한다(무겁다: bench에서만) */
export function proveForbiddenPlay(p: Attack): ForbiddenPlayProof {
  const start = [...puzzleState(p).board];
  const variant = variantOf(p);
  const problems: string[] = [];
  const firsts = firstWins(p, start, p.moves).map(pointName);
  const faster = firstWins(p, start, p.moves - 1).map(pointName);
  if (firsts.join() !== p.solution)
    problems.push(`이기는 첫 수가 정답 하나가 아니다: ${firsts.join(",")}`);
  if (faster.length > 0)
    problems.push(`더 빨리 이기는 첫 수가 있다: ${faster.join(",")}`);
  const count = { nodes: 0 };
  // 첫 수는 정답 자리여야 맞다(판정도 그렇게 거른다).
  const failures = walk(p, start, 0, new Map(), count);
  if (failures > 0) problems.push(`실패 ${failures}갈래`);

  // 백이 공격하는 수순(금지로 이기기는 바른 수순, 빠져나오기는 흑이 쉴 때 백의 노림)
  const attackLine = p.asWhite ? mainLine(p) : escapeThreatLine(p);
  const attackMoves = p.asWhite ? p.moves : (p.escape ?? 0);
  const threat = p.escape
    ? threatWinLength(start, 2, variant, p.escape + 1)
    : null;
  if (p.escape && threat !== p.escape)
    problems.push(`흑이 쉬면 백이 ${p.escape}수에 이기지 않는다: ${threat}`);
  const winsWithoutForbidden =
    threatWinLength(start, 2, "free", attackMoves) !== null;
  if (winsWithoutForbidden)
    problems.push("흑에게 금지가 없어도 백이 같은 수 안에 이긴다");

  const kills = forbiddenPlayKills(p).map((k) => {
    // 그 금지를 만든 백 수까지 둔 판에서, 흑이 금지 자리에 둔다고 치면 백이 남은 수 안에 이기나
    const upto = attackLine.indexOf(k.by);
    let board = start;
    attackLine.slice(0, upto + 1).forEach((at, i) => {
      board = placed(board, at, i % 2 === 0 ? 2 : 1);
    });
    const left = attackMoves - upto / 2 - 1;
    const blockedIfPlayable = !whiteWinsWithBlack(board, k.at, left, p);
    if (!blockedIfPlayable)
      problems.push(
        `${pointName(k.at)}에 흑이 둘 수 있어도 백이 이긴다(금지가 까닭이 아니다)`,
      );
    return {
      at: pointName(k.at),
      reason: k.reason,
      by: pointName(k.by),
      kind: k.via === undefined ? k.kind : `${k.kind} ${pointName(k.via)}`,
      blockedIfPlayable,
    };
  });
  if (kills.length === 0) problems.push("해설이 짚는 금지 자리가 없다");

  return {
    key: proofKey(p),
    firsts,
    faster,
    nodes: count.nodes,
    failures,
    winsWithoutForbidden,
    kills,
    ...(p.escape ? { threat, safe: safeOthers(p, start) } : {}),
    problems,
  };
}
