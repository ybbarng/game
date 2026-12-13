// 시험 도우미(시험·bench에서만 불러 쓴다): 「금지에서 빠져나오기(흑)」 문제를 양쪽 모든 수 읽기(forced-win-suite.ts)로 증명한다.
// 판마다 몇 초~몇 분이 걸려 bench(escape.strength.ts)가 돌리고 결과를 escape-proof.json에 남긴다.
// 단위 시험(study-escape.test.ts)은 기록이 지금 문제·지금 소스로 만든 것이고 걸림이 없는지 본다.
//
// 증명하는 것(흑 차례 장면, 가르는 수 `within`(백 수, 마지막 다섯 포함), 흑이 이기는지 볼 수 `BLACK_WITHIN`):
// - 흑의 둘 수 있는 첫 수(판 전체, 엔진 금지 판정으로 금지 자리를 뺀다)를 하나도 빼지 않고 셋으로 가른다.
//   진다: 백이 흑의 모든 응수에도 `within`수 안에 다섯을 만든다.
//   이긴다: 흑이 백의 모든 응수에도 `BLACK_WITHIN`수(첫 수 포함) 안에 다섯을 만든다.
//   버틴다: 둘 다 아니다. 곧 백은 무엇을 두어도(조용한 수까지) `within`수 안에는 이기지 못한다. 그 뒤는 모른다.
// - 렌주에서 지지 않는 수(버틴다·이긴다)는 정답들(`answers`)뿐이다.
// - 백의 노림: 흑이 한 수 쉰다면(백이 바로 둔다면) 렌주에서는 백이 넷을 만들어 다음 수에 다섯을 만든다(`AIM_MOVES` 두 수).
//   흑에게 금지가 없는 자유 규칙에서는 흑이 쉬어도 백이 `FREE_WITHIN`(네)수 안에 못 이긴다. 그래서 백의 위협은 흑의 금지 때문에
//   생긴다. 흑이 쉴 때 백이 두 수로 이기는 첫 수(넷을 만들 자리, `whiteFirsts`)도 모두 남긴다.
// - 자유 규칙에서도 흑의 첫 수를 같은 셋으로(`FREE_WITHIN`수로) 갈라, 금지를 모르는 풀이(자유 규칙으로 생각하는 풀이)가 고를 수를
//   남긴다. 그 풀이가 고르는 수가 모두 정답이면(맞힐 확률 1) 걸림이다.
//   자유 규칙에는 백의 위협이 없어 버티는 수가 많으니, 버티는 수는 정답들과 그 밖의 하나를 찾을 때까지만 센다
//   (`complete`가 거짓). 이기는 수가 있으면 그 풀이는 이기는 수를 고르니 이기는 수는 모두 센다.
import { type Cell, pointAt, pointName, type Variant } from "@game/omok-engine";

import {
  ForcedWinLimit,
  forcedWin,
  forcedWinAfter,
  playable,
} from "./forced-win-suite";

/** 흑이 이기는지 보는 수(첫 수 포함). 4·3처럼 세 수로 끝나는 이기는 길까지 본다 */
export const BLACK_WITHIN = 3;

/**
 * 흑 첫 수 하나를 가를 때 볼 수 있는 판 수. 다섯 수 증명은 정답 하나에 판 수백만 개를 본다(2026-12-13 1번 문제 거짓 금지
 * 정답 넷이 95만~530만 개). 넘으면 틀린 답 대신 「상한을 넘었다」 걸림이 된다
 */
export const PROOF_LIMIT = 200_000_000;

/** 백의 노림: 넷을 만들고 다음 수에 다섯(백 수 둘) */
export const AIM_MOVES = 2;

/**
 * 자유 규칙(금지를 모르는 풀이) 쪽을 가르는 수. 렌주 쪽(`within`)과 따로 둔다: 자유 규칙에는 백의 위협이 없어 버티는 수가
 * 많고, 그 증명이 깊이마다 수백 배 무거워진다. 금지를 모르는 풀이가 무엇을 고르는지 세는 데는 네 수로 가른다
 */
export const FREE_WITHIN = 4;

export interface EscapeScene {
  id: string;
  black: readonly string[];
  white: readonly string[];
  /** 정답들(흑 자리) */
  answers: readonly string[];
  /** 백의 위협 수(백 수, 마지막 다섯 포함) */
  within: number;
}

/** 한 규칙에서 흑 첫 수를 가른 결과 */
export interface MoveSplit {
  /** 이기는 수 모두 */
  wins: string[];
  /** 버티는 수(`complete`가 거짓이면 찾은 데까지) */
  holds: string[];
  /** 지는 수의 개수(`complete`가 거짓이면 센 데까지) */
  loses: number;
  /** 버티는 수와 지는 수를 끝까지 셌나 */
  complete: boolean;
}

export interface EscapeProof {
  /** 문제 번호·판·정답·위협 수. 하나라도 바뀌면 기록이 낡았다 */
  key: string;
  /** 흑이 둘 수 있는 첫 수의 개수 */
  legal: number;
  /** 흑이 한 수 쉬면 렌주에서 백이 두 수(넷, 다섯) 안에 이기나(이겨야 한다) */
  passWins: boolean;
  /** 흑이 한 수 쉬어도 자유 규칙에서는 백이 `within`수 안에 이기나(못 이겨야 한다) */
  passWinsFree: boolean;
  /** 흑이 한 수 쉴 때 백이 두 수로 이기는 첫 수(넷을 만들 자리) 모두(렌주) */
  whiteFirsts: string[];
  renju: MoveSplit;
  free: MoveSplit;
  /** 읽은 판 수 */
  nodes: number;
  /** 걸림(위 조건 가운데 어긋난 것) */
  problems: string[];
}

export const escapeKey = (s: EscapeScene) =>
  `${s.id}|${s.black.join(",")}|${s.white.join(",")}|${s.answers.join(",")}|${s.within}`;

const placed = (board: readonly Cell[], at: number, stone: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

export type Verdict = "win" | "hold" | "lose";

/** 흑 첫 수 `r` 하나를 가른다. 읽은 판 수를 `count`에 더한다 */
export function verdictOf(
  board: readonly Cell[],
  r: number,
  variant: Variant,
  within: number,
  count: { nodes: number },
  limit = PROOF_LIMIT,
): Verdict {
  const lose = forcedWin(placed(board, r, 1), 2, variant, within, limit);
  count.nodes += lose.nodes;
  if (lose.wins) return "lose";
  const win = forcedWinAfter(board, 1, variant, r, BLACK_WITHIN, limit);
  count.nodes += win.nodes;
  return win.wins ? "win" : "hold";
}

/** 흑 첫 수를 모두 가른다. `enough`면 버티는 수가 그만큼 모이면 남은 수는 이기는지만 본다 */
function split(
  board: readonly Cell[],
  variant: Variant,
  within: number,
  first: readonly number[],
  count: { nodes: number },
  enough?: number,
): MoveSplit {
  const moves = playable(board, 1, variant);
  // 정답을 먼저 본다(자유 규칙에서 버티는 수를 정답과 하나 더만 찾을 때)
  const rank = (at: number) => (first.includes(at) ? 0 : 1);
  moves.sort((p, q) => rank(p) - rank(q) || p - q);
  const wins: string[] = [];
  const holds: string[] = [];
  let loses = 0;
  let complete = true;
  for (const r of moves) {
    if (enough !== undefined && holds.length >= enough) {
      complete = false;
      const win = forcedWinAfter(board, 1, variant, r, BLACK_WITHIN);
      count.nodes += win.nodes;
      if (win.wins) wins.push(pointName(r));
      continue;
    }
    const v = verdictOf(board, r, variant, within, count);
    if (v === "win") wins.push(pointName(r));
    else if (v === "hold") holds.push(pointName(r));
    else loses++;
  }
  return { wins, holds, loses, complete };
}

/** 렌주에서 흑 첫 수를 모두 가른다(고르기 도구가 쓴다) */
export function splitBlackMoves(
  board: readonly Cell[],
  variant: Variant,
  within: number,
): MoveSplit {
  return split(board, variant, within, [], { nodes: 0 });
}

/** 흑이 한 수 쉴 때 백이 `within`수 안에 이기는 첫 수 모두(렌주) */
export function whiteFirstMoves(
  board: readonly Cell[],
  within: number,
  count = { nodes: 0 },
): number[] {
  return playable(board, 2, "renju").filter((m) => {
    const r = forcedWinAfter(board, 2, "renju", m, within);
    count.nodes += r.nodes;
    return r.wins;
  });
}

const sortedNames = (names: readonly string[]) =>
  names
    .map(pointAt)
    .sort((p, q) => p - q)
    .map(pointName);

/** 문제 하나를 증명한다(무겁다: bench에서만) */
export function proveEscape(
  scene: EscapeScene,
  board: readonly Cell[],
): EscapeProof {
  const problems: string[] = [];
  const count = { nodes: 0 };
  const answers = scene.answers.map(pointAt);
  const legal = playable(board, 1, "renju").length;
  try {
    const pass = forcedWin(board, 2, "renju", AIM_MOVES);
    const passFree = forcedWin(board, 2, "free", FREE_WITHIN);
    count.nodes += pass.nodes + passFree.nodes;
    const whiteFirsts = whiteFirstMoves(board, AIM_MOVES, count).map(pointName);
    const renju = split(board, "renju", scene.within, answers, count);
    const free = split(
      board,
      "free",
      FREE_WITHIN,
      answers,
      count,
      answers.length + 1,
    );
    if (!pass.wins) problems.push("흑이 쉬어도 백이 두 수 안에 이기지 못한다");
    if (passFree.wins)
      problems.push("흑에게 금지가 없어도 백이 네 수 안에 이긴다");
    const safe = sortedNames([...renju.wins, ...renju.holds]);
    if (safe.join() !== sortedNames(scene.answers).join())
      problems.push(
        `렌주에서 지지 않는 수가 정답들과 다르다: ${safe.join(",")}`,
      );
    if (renju.loses !== legal - answers.length)
      problems.push(
        `진다고 증명한 수가 모자란다: ${renju.loses}/${legal - answers.length}`,
      );
    // 금지를 모르는 풀이(자유 규칙): 이기는 수가 있으면 그 가운데, 없으면 버티는 수 가운데 아무거나 고른다.
    // 맞힐 확률이 1이면(고르는 수가 모두 정답이면) 금지를 몰라도 풀린다. 단위 시험 `freeChance`와 같은 셈이다
    const freeBest = free.wins.length > 0 ? free.wins : free.holds;
    const freeHits = freeBest.filter((n) => scene.answers.includes(n)).length;
    if (freeBest.length > 0 && freeHits === freeBest.length)
      problems.push("흑에게 금지가 없는 규칙에서도 정답만 고른다");
    return {
      key: escapeKey(scene),
      legal,
      passWins: pass.wins,
      passWinsFree: passFree.wins,
      whiteFirsts,
      renju,
      free,
      nodes: count.nodes,
      problems,
    };
  } catch (e) {
    if (!(e instanceof ForcedWinLimit)) throw e;
    return {
      key: escapeKey(scene),
      legal,
      passWins: false,
      passWinsFree: false,
      whiteFirsts: [],
      renju: { wins: [], holds: [], loses: 0, complete: false },
      free: { wins: [], holds: [], loses: 0, complete: false },
      nodes: count.nodes,
      problems: ["읽기가 상한을 넘었다"],
    };
  }
}
